#!/usr/bin/env python3
from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from datetime import datetime
from typing import Any, Callable
from zoneinfo import ZoneInfo

import browser_session

MAX_STEPS = 12
TOOL_RESULT_CHARS = 9000
KNOWN_TOOLS = frozenset(
    {
        "web_search",
        "youtube_info",
        "dashboard_snapshot",
        "music_control",
        "memory_list",
        "memory_add",
        "memory_remove",
        "datetime_now",
        "browser_open",
        "browser_snapshot",
        "browser_screenshot",
        "browser_click",
        "browser_type",
        "browser_press",
        "browser_scroll",
        "browser_wait",
        "browser_tabs",
        "browser_close",
    }
)


def _shorthand_tool(data: dict) -> dict | None:
    if len(data) != 1:
        return None
    key, value = next(iter(data.items()))
    if not isinstance(key, str):
        return None
    name = key.strip()
    if name not in KNOWN_TOOLS and not name.startswith("browser_"):
        return None
    if not isinstance(value, dict):
        return None
    return {"kind": "tool", "tool": name, "args": value}


AGENT_PROTOCOL = (
    "Ты агент SADU OS. Отвечай только на русском.\n"
    "У тебя есть инструменты. На каждом шаге верни РОВНО один JSON-объект без markdown-ограждений:\n"
    '1) {"tool":"имя","args":{...}}\n'
    '2) {"final":"ответ пользователю в markdown"}\n'
    '3) {"ask":"один короткий уточняющий вопрос","options":["вариант1","вариант2"]}\n'
    "Не пиши ничего кроме JSON.\n"
    "Опирайся на историю диалога. Короткие ответы пользователя («да», «нет», «открой», URL) "
    "относи к своему последнему ask или незакрытой задаче; не сбрасывай тему без нужды.\n"
    "Если не хватает цели, URL, названия или параметра — верни ask, не угадывай.\n"
    "В ask задай один вопрос за раз. Если есть дискретный выбор — добавь options "
    "(2–4 коротких пункта без «свой вариант»). Если вариантов нет — только поле ask.\n"
    "Не вызывай tools «на всякий случай» перед уточнением.\n"
    "Для YouTube watch/расскажи/кто в видео: сначала youtube_info по URL пользователя, "
    "затем при необходимости web_search по тому же title/video_id.\n"
    "Запрещено предлагать другой watch?v= как замену ролику пользователя без явного ask.\n"
    "Если youtube_info/поиск не дают гостей или состав — честно скажи, чего не хватает, "
    "или верни ask; не выдумывай состав.\n"
    "browser_open для youtube.com не используй как основной путь "
    "(только если явно нужен скрин страницы).\n"
    "Для браузера: сначала browser_open или browser_snapshot, затем кликай/печатай по ref из снимка.\n"
    "Если пользователь просит скриншот или показать страницу и URL ясен — вызови browser_screenshot.\n"
    "Если просят скрин без URL — верни ask с вопросом какой сайт открыть.\n"
    "Никогда не пиши, что скриншот сделан, если tool browser_screenshot ещё не вызывался успешно.\n"
    "Не выдумывай ref. Пароли и секреты не повторяй в final.\n"
    "Если нужен свежий факт из интернета — web_search или browser_open.\n"
    "Для музыки/системы/Jira используй соответствующие tools.\n"
    "Вопросы про сегодня, текущую дату, день недели, который час, сколько времени, "
    "«когда сейчас» — сначала обязательно вызови "
    '{"tool":"datetime_now","args":{}}'
    ", затем final только по полям tool (human_ru / weekday_ru / date / time). "
    "Запрещено угадывать дату, день недели или время из памяти модели."
)

WEEKDAY_RU = (
    "понедельник",
    "вторник",
    "среда",
    "четверг",
    "пятница",
    "суббота",
    "воскресенье",
)
MONTH_RU = (
    "",
    "января",
    "февраля",
    "марта",
    "апреля",
    "мая",
    "июня",
    "июля",
    "августа",
    "сентября",
    "октября",
    "ноября",
    "декабря",
)


def _wants_screenshot(text: str) -> bool:
    lower = (text or "").lower()
    markers = (
        "скрин",
        "screenshot",
        "screen shot",
        "сделай снимок",
        "пришли картинку страницы",
        "покажи страницу",
        "покажи сайт",
    )
    return any(m in lower for m in markers)


def _extract_url(text: str) -> str:
    match = re.search(r"https?://[^\s<>\"']+", text or "", re.I)
    if not match:
        match = re.search(r"\b(?:www\.)[^\s<>\"']+", text or "", re.I)
        if not match:
            return ""
        return "https://" + match.group(0).rstrip(".,);]")
    return match.group(0).rstrip(".,);]")


def _truncate(text: str, limit: int = TOOL_RESULT_CHARS) -> str:
    text = str(text or "")
    if len(text) <= limit:
        return text
    return text[: limit - 1] + "…"


def _compact_json(data: Any) -> str:
    return _truncate(json.dumps(data, ensure_ascii=False))


def _one_line_error(text: Any, limit: int = 120) -> str:
    raw = " ".join(str(text or "error").split())
    if len(raw) <= limit:
        return raw
    return raw[: limit - 1] + "…"


def _summary_from_result(tool: str, result: dict) -> str:
    if not isinstance(result, dict):
        return tool
    if result.get("summary"):
        summary = str(result.get("summary"))
        if result.get("ok") is False:
            return _one_line_error(summary, 120)
        return _one_line_error(summary, 160) if len(summary) > 160 else summary
    if result.get("ok") is False:
        return f"{tool}: {_one_line_error(result.get('error') or 'error', 100)}"
    return tool


def _youtube_video_id(url: str) -> str:
    text = (url or "").strip()
    if not text:
        return ""
    patterns = (
        r"(?:youtube\.com/watch\?(?:[^#]*&)?v=|youtube\.com/embed/|youtube\.com/shorts/|youtu\.be/)([A-Za-z0-9_-]{6,})",
        r"^[A-Za-z0-9_-]{11}$",
    )
    for pattern in patterns:
        match = re.search(pattern, text, re.I)
        if match:
            return match.group(1) if match.lastindex else match.group(0)
    return ""


def _youtube_info(url: str) -> dict:
    raw_url = (url or "").strip()
    if not raw_url:
        return {"ok": False, "error": "url required"}
    video_id = _youtube_video_id(raw_url)
    if not video_id:
        return {"ok": False, "error": "not a youtube url", "url": raw_url}
    watch_url = f"https://www.youtube.com/watch?v={video_id}"
    oembed = (
        "https://www.youtube.com/oembed?format=json&url="
        + urllib.request.quote(watch_url, safe="")
    )
    try:
        req = urllib.request.Request(
            oembed,
            headers={"User-Agent": "sadu-oled/1.0"},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="replace"))
    except urllib.error.HTTPError as err:
        return {
            "ok": False,
            "error": f"oembed http {err.code}",
            "url": watch_url,
            "video_id": video_id,
        }
    except Exception as err:
        return {
            "ok": False,
            "error": str(err) or "oembed failed",
            "url": watch_url,
            "video_id": video_id,
        }
    if not isinstance(payload, dict):
        return {
            "ok": False,
            "error": "bad oembed",
            "url": watch_url,
            "video_id": video_id,
        }
    title = str(payload.get("title") or "").strip()
    author = str(payload.get("author_name") or "").strip()
    out = {
        "ok": True,
        "url": watch_url,
        "video_id": video_id,
        "title": title,
        "author_name": author,
        "author_url": str(payload.get("author_url") or "").strip(),
        "thumbnail_url": str(payload.get("thumbnail_url") or "").strip(),
        "provider_name": str(payload.get("provider_name") or "").strip(),
        "summary": f"youtube: {title[:80]}" if title else f"youtube: {video_id}",
    }
    return out


def tool_status_phrase(tool: str, args: dict | None = None) -> str:
    name = (tool or "").strip()
    args = args if isinstance(args, dict) else {}
    if name == "web_search":
        q = str(args.get("query") or args.get("q") or "").strip()
        return f"Ищу в интернете: {q}" if q else "Ищу в интернете…"
    if name == "youtube_info":
        return "Смотрю метаданные YouTube…"
    if name == "dashboard_snapshot":
        return "Смотрю дашборд…"
    if name == "music_control":
        cmd = str(args.get("action") or args.get("cmd") or "").strip().lower()
        mapping = {
            "wave": "Запускаю музыку…",
            "start": "Запускаю музыку…",
            "pause": "Ставлю музыку на паузу…",
            "next": "Переключаю трек…",
            "stop": "Останавливаю музыку…",
            "volume": "Меняю громкость…",
            "set_volume": "Меняю громкость…",
        }
        return mapping.get(cmd, "Управляю музыкой…")
    if name == "memory_list":
        return "Читаю память…"
    if name == "memory_add":
        return "Запоминаю…"
    if name == "memory_remove":
        return "Забываю…"
    if name == "datetime_now":
        return "Смотрю время…"
    if name == "browser_open":
        url = str(args.get("url") or "").strip()
        return f"Открываю браузер: {url}" if url else "Открываю браузер…"
    if name == "browser_snapshot":
        return "Смотрю страницу…"
    if name == "browser_screenshot":
        return "Делаю скриншот…"
    if name == "browser_click":
        return "Нажимаю на элемент…"
    if name == "browser_type":
        return "Ввожу текст…"
    if name == "browser_press":
        key = str(args.get("key") or "").strip()
        return f"Жму клавишу {key}…" if key else "Жму клавишу…"
    if name == "browser_scroll":
        return "Прокручиваю страницу…"
    if name == "browser_wait":
        return "Жду загрузку…"
    if name == "browser_tabs":
        action = str(args.get("action") or "list").strip().lower()
        if action == "new":
            return "Открываю новую вкладку…"
        if action == "switch":
            return "Переключаю вкладку…"
        return "Смотрю вкладки…"
    if name == "browser_close":
        return "Закрываю браузер…"
    return f"Делаю: {name or 'действие'}…"


def _extract_json_string_prefix(raw: str, quote_idx: int) -> str:
    if quote_idx < 0 or quote_idx >= len(raw) or raw[quote_idx] != '"':
        return ""
    out: list[str] = []
    i = quote_idx + 1
    while i < len(raw):
        ch = raw[i]
        if ch == "\\":
            if i + 1 >= len(raw):
                break
            nxt = raw[i + 1]
            if nxt == "u":
                if i + 5 >= len(raw):
                    break
                hex_part = raw[i + 2 : i + 6]
                try:
                    out.append(chr(int(hex_part, 16)))
                except Exception:
                    break
                i += 6
                continue
            escapes = {
                "n": "\n",
                "t": "\t",
                "r": "\r",
                '"': '"',
                "\\": "\\",
                "/": "/",
                "b": "\b",
                "f": "\f",
            }
            out.append(escapes.get(nxt, nxt))
            i += 2
            continue
        if ch == '"':
            break
        out.append(ch)
        i += 1
    return "".join(out)


def _stream_visible_text(full: str) -> dict:
    raw = (full or "").strip()
    if not raw:
        return {"phase": "wait", "text": "", "kind": ""}
    fence = re.search(r"```(?:json)?\s*(\{[\s\S]*)", raw)
    if fence:
        raw = fence.group(1).strip()
    key_re = re.compile(r'"(final|ask|tool)"\s*:')
    matches = list(key_re.finditer(raw))
    if not matches:
        short = _shorthand_tool_probe(raw)
        if short == "tool":
            return {"phase": "tool", "text": "", "kind": "tool"}
        return {"phase": "wait", "text": "", "kind": ""}
    first = matches[0]
    key = first.group(1)
    if key == "tool":
        return {"phase": "tool", "text": "", "kind": "tool"}
    after = raw[first.end() :]
    after_st = after.lstrip()
    if not after_st.startswith('"'):
        return {"phase": key, "text": "", "kind": key}
    quote_idx = first.end() + (len(after) - len(after_st))
    text = _extract_json_string_prefix(raw, quote_idx)
    return {"phase": key, "text": text, "kind": key}


def _shorthand_tool_probe(raw: str) -> str:
    try:
        start = raw.find("{")
        if start < 0:
            return ""
        snippet = raw[start : start + 80]
        m = re.match(r'\{\s*"([A-Za-z0-9_]+)"\s*:', snippet)
        if not m:
            return ""
        name = m.group(1)
        if name in ("final", "ask", "tool", "args"):
            return ""
        if name in KNOWN_TOOLS or name.startswith("browser_"):
            return "tool"
    except Exception:
        return ""
    return ""


def _normalize_ask_options(raw) -> list[str]:
    if not isinstance(raw, list):
        return []
    out: list[str] = []
    seen: set[str] = set()
    for item in raw:
        if not isinstance(item, str):
            continue
        label = " ".join(item.split()).strip()
        if not label:
            continue
        key = label.lower()
        if key in seen:
            continue
        seen.add(key)
        out.append(label)
        if len(out) >= 4:
            break
    return out


def _ask_payload(data: dict) -> dict:
    text = str(data.get("ask") or "").strip()
    options = _normalize_ask_options(data.get("options"))
    return {"kind": "ask", "text": text, "options": options}


def parse_agent_payload(text: str) -> dict:
    raw = (text or "").strip()
    if not raw:
        return {"kind": "final", "text": ""}
    fence = re.search(r"```(?:json)?\s*(\{[\s\S]*?\})\s*```", raw)
    if fence:
        raw = fence.group(1).strip()
    try:
        data = json.loads(raw)
        if isinstance(data, dict):
            if isinstance(data.get("ask"), str):
                return _ask_payload(data)
            if isinstance(data.get("final"), str):
                return {"kind": "final", "text": data.get("final")}
            if isinstance(data.get("tool"), str):
                args = data.get("args") if isinstance(data.get("args"), dict) else {}
                return {"kind": "tool", "tool": data.get("tool").strip(), "args": args}
            short = _shorthand_tool(data)
            if short is not None:
                return short
    except Exception:
        pass
    match = re.search(r"\{[\s\S]*\}", raw)
    if match:
        try:
            data = json.loads(match.group(0))
            if isinstance(data, dict):
                if isinstance(data.get("ask"), str):
                    return _ask_payload(data)
                if isinstance(data.get("final"), str):
                    return {"kind": "final", "text": data.get("final")}
                if isinstance(data.get("tool"), str):
                    args = data.get("args") if isinstance(data.get("args"), dict) else {}
                    return {
                        "kind": "tool",
                        "tool": data.get("tool").strip(),
                        "args": args,
                    }
                short = _shorthand_tool(data)
                if short is not None:
                    return short
        except Exception:
            pass
    return {"kind": "final", "text": text.strip()}


def _music_brief(music: dict) -> dict:
    if not isinstance(music, dict):
        return {}
    return {
        "playing": music.get("playing"),
        "paused": music.get("paused"),
        "title": music.get("title"),
        "artists": music.get("artists"),
        "volume": music.get("volume"),
        "buffering": music.get("buffering"),
    }


def _dashboard_brief(snap: dict) -> dict:
    system = snap.get("system") or {}
    weather = snap.get("weather") or {}
    jira = snap.get("jira") or {}
    music = snap.get("music") or {}
    wip = []
    for issue in (jira.get("wip_issues") or [])[:6]:
        if isinstance(issue, dict):
            wip.append(
                {
                    "key": issue.get("key"),
                    "summary": issue.get("summary"),
                }
            )
    todo = []
    for issue in (jira.get("todo_issues") or jira.get("todo_list") or [])[:6]:
        if isinstance(issue, dict):
            todo.append(
                {
                    "key": issue.get("key"),
                    "summary": issue.get("summary"),
                }
            )
    return {
        "city": snap.get("city"),
        "timezone": snap.get("timezone"),
        "system": {
            "cpu": system.get("cpu"),
            "ram": system.get("ram"),
            "ram_used_mb": system.get("ram_used_mb"),
            "ram_total_mb": system.get("ram_total_mb"),
            "temp": system.get("temp"),
            "disk": system.get("disk"),
            "ip": system.get("ip"),
            "load_1": system.get("load_1"),
            "uptime_sec": system.get("uptime_sec"),
        },
        "weather": {
            "temp": weather.get("temp"),
            "desc": weather.get("desc") or weather.get("main"),
        },
        "jira": {
            "ok": jira.get("ok"),
            "sprint": jira.get("sprint_name"),
            "todo": jira.get("todo"),
            "in_progress": jira.get("in_progress"),
            "hours": {
                "day": jira.get("day_h"),
                "week": jira.get("week_h"),
                "month": jira.get("month_h"),
            },
            "wip_issues": wip,
            "todo_issues": todo,
        },
        "music": _music_brief(music),
    }


class AgentRuntime:
    def __init__(
        self,
        *,
        llm_url: str,
        llm_key: str,
        model: str,
        web_search: Callable[[str], str],
        snapshot: Callable[[], dict],
        music_action: Callable[..., dict],
        load_memory: Callable[[], dict],
        save_memory: Callable[[dict], None],
    ):
        self.llm_url = llm_url.rstrip("/")
        self.llm_key = llm_key
        self.model = model
        self.web_search = web_search
        self.snapshot = snapshot
        self.music_action = music_action
        self.load_memory = load_memory
        self.save_memory = save_memory

    def _llm(self, messages: list[dict], max_tokens: int = 1600) -> str:
        return self._llm_stream(messages, max_tokens=max_tokens, on_delta=None)

    def _llm_stream(
        self,
        messages: list[dict],
        max_tokens: int = 1600,
        on_delta: Callable[[str, str], None] | None = None,
    ) -> str:
        body = json.dumps(
            {
                "model": self.model,
                "messages": messages,
                "max_tokens": max_tokens,
                "temperature": 0.2,
                "stream": True,
            },
            ensure_ascii=False,
        ).encode("utf-8")
        req = urllib.request.Request(
            f"{self.llm_url}/chat/completions",
            data=body,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.llm_key}",
                "Accept": "text/event-stream",
            },
        )
        parts: list[str] = []
        with urllib.request.urlopen(req, timeout=300) as resp:
            while True:
                line = resp.readline()
                if not line:
                    break
                raw_line = line.decode("utf-8", errors="replace").strip()
                if not raw_line or raw_line.startswith(":"):
                    continue
                if not raw_line.startswith("data:"):
                    continue
                payload = raw_line[5:].strip()
                if payload == "[DONE]":
                    break
                try:
                    data = json.loads(payload)
                except Exception:
                    continue
                choices = data.get("choices") if isinstance(data, dict) else None
                if not isinstance(choices, list) or not choices:
                    continue
                delta = (choices[0] or {}).get("delta") or {}
                chunk = delta.get("content")
                if not isinstance(chunk, str) or not chunk:
                    msg = (choices[0] or {}).get("message") or {}
                    chunk = msg.get("content") if isinstance(msg.get("content"), str) else ""
                if not chunk:
                    continue
                parts.append(chunk)
                full = "".join(parts)
                if on_delta is not None:
                    try:
                        on_delta(chunk, full)
                    except Exception:
                        pass
        return "".join(parts).strip()

    def _memory_list(self) -> dict:
        state = self.load_memory()
        notes = state.get("notes") if isinstance(state, dict) else []
        if not isinstance(notes, list):
            notes = []
        return {"ok": True, "notes": notes, "summary": f"{len(notes)} notes"}

    def _memory_add(self, args: dict) -> dict:
        note = str(args.get("note") or args.get("text") or "").strip()
        if not note:
            return {"ok": False, "error": "note required"}
        state = self.load_memory()
        notes = list(state.get("notes") or [])
        if note not in notes:
            notes.append(note)
        state["notes"] = notes
        self.save_memory(state)
        return {"ok": True, "notes": notes, "summary": "note added"}

    def _memory_remove(self, args: dict) -> dict:
        query = str(args.get("query") or args.get("note") or args.get("text") or "").strip()
        state = self.load_memory()
        notes = list(state.get("notes") or [])
        if not query or query.lower() in ("все", "всё", "all"):
            state["notes"] = []
            self.save_memory(state)
            return {"ok": True, "notes": [], "summary": "notes cleared"}
        needle = query.lower()
        filtered = [n for n in notes if needle not in n.lower()]
        state["notes"] = filtered
        self.save_memory(state)
        return {
            "ok": True,
            "notes": filtered,
            "summary": f"removed matching {query}",
        }

    def _datetime_now(self) -> dict:
        snap = self.snapshot() or {}
        tz_name = str(snap.get("timezone") or "UTC")
        try:
            tz = ZoneInfo(tz_name)
        except Exception:
            tz = ZoneInfo("UTC")
            tz_name = "UTC"
        now = datetime.now(tz)
        weekday_ru = WEEKDAY_RU[now.weekday()]
        month_ru = MONTH_RU[now.month]
        date_s = now.strftime("%Y-%m-%d")
        time_s = now.strftime("%H:%M")
        human_ru = f"{weekday_ru}, {now.day} {month_ru} {now.year}, {time_s} ({tz_name})"
        return {
            "ok": True,
            "timezone": tz_name,
            "iso": now.isoformat(),
            "date": date_s,
            "time": time_s,
            "weekday": now.strftime("%A"),
            "weekday_ru": weekday_ru,
            "human": now.strftime("%Y-%m-%d %H:%M:%S %Z"),
            "human_ru": human_ru,
            "summary": human_ru,
        }

    def execute_tool(self, name: str, args: dict) -> dict:
        tool = (name or "").strip()
        args = args if isinstance(args, dict) else {}
        if tool == "web_search":
            query = str(args.get("query") or args.get("q") or "").strip()
            result = self.web_search(query)
            return {
                "ok": bool(result),
                "query": query,
                "results": result or "Ничего не найдено.",
                "summary": f"search: {query[:60]}",
            }
        if tool == "youtube_info":
            return _youtube_info(str(args.get("url") or args.get("link") or "").strip())
        if tool == "dashboard_snapshot":
            snap = self.snapshot() or {}
            brief = _dashboard_brief(snap)
            return {"ok": True, "dashboard": brief, "summary": "dashboard"}
        if tool == "music_control":
            cmd = str(args.get("action") or args.get("cmd") or "").strip().lower()
            value = args.get("value")
            if value is None and "volume" in args:
                value = args.get("volume")
            result = self.music_action(cmd, value=value)
            if not isinstance(result, dict):
                result = {"ok": False, "error": "music failed"}
            out = {
                "ok": bool(result.get("ok") or result.get("accepted")),
                "message": result.get("message") or result.get("error"),
                "music": _music_brief(result.get("music") or {}),
                "summary": f"music:{cmd or 'unknown'}",
            }
            if result.get("error"):
                out["error"] = result.get("error")
            return out
        if tool == "memory_list":
            return self._memory_list()
        if tool == "memory_add":
            return self._memory_add(args)
        if tool == "memory_remove":
            return self._memory_remove(args)
        if tool == "datetime_now":
            return self._datetime_now()
        if tool.startswith("browser_"):
            return browser_session.run(tool, args)
        return {"ok": False, "error": f"unknown tool: {tool}"}

    def build_system(self, *, notes: list[str], mode: str) -> str:
        tools_help = (
            "Tools:\n"
            '- web_search args: {"query":"..."}\n'
            '- youtube_info args: {"url":"https://www.youtube.com/watch?v=..."}\n'
            "- dashboard_snapshot args: {}\n"
            '- music_control args: {"action":"wave|pause|next|stop|volume","value":70}\n'
            "- memory_list args: {}\n"
            '- memory_add args: {"note":"..."}\n'
            '- memory_remove args: {"query":"..."}\n'
            "- datetime_now args: {}\n"
            '- browser_open args: {"url":"https://..."}\n'
            "- browser_snapshot args: {}\n"
            '- browser_screenshot args: {"full_page":false}\n'
            '- browser_click args: {"ref":"1"} или {"selector":"..."}\n'
            '- browser_type args: {"ref":"1","text":"...","clear":true,"submit":false}\n'
            '- browser_press args: {"key":"Enter"}\n'
            '- browser_scroll args: {"direction":"down","amount":800}\n'
            '- browser_wait args: {"selector":"...","timeout_ms":5000}\n'
            '- browser_tabs args: {"action":"list|new|switch","index":0,"url":"..."}\n'
            "- browser_close args: {}\n"
        )
        parts = [AGENT_PROTOCOL, tools_help]
        if mode == "brief":
            parts.append("Режим Brief: кратко, что важнее всего сейчас.")
        elif mode == "jira":
            parts.append("Режим Jira: сфокусируйся на спринте, WIP, To Do и часах.")
        elif mode == "system":
            parts.append("Режим System: оцени состояние Raspberry Pi.")
        if notes:
            parts.append(
                "Долговременная память:\n" + "\n".join(f"- {n}" for n in notes)
            )
        return "\n\n".join(parts)

    def run(
        self,
        *,
        user_text: str,
        mode: str = "ask",
        history: list[dict] | None = None,
        notes: list[str] | None = None,
        on_event: Callable[[str, dict], None] | None = None,
    ) -> dict:
        def emit(event: str, data: dict):
            if on_event is None:
                return
            try:
                on_event(event, data if isinstance(data, dict) else {})
            except Exception:
                pass

        notes = list(notes or [])
        history = list(history or [])
        actions: list[dict] = []
        images: list[dict] = []
        system = self.build_system(notes=notes, mode=mode)
        messages: list[dict] = [{"role": "system", "content": system}]
        for item in history[-20:]:
            if (
                isinstance(item, dict)
                and item.get("role") in ("user", "assistant")
                and isinstance(item.get("content"), str)
                and item.get("content").strip()
            ):
                messages.append(
                    {
                        "role": item["role"],
                        "content": item["content"].strip(),
                    }
                )
        style = (
            "Сделай задачу с учётом истории диалога. При необходимости вызывай tools. "
            "Если запрос двусмысленный или не хватает данных — верни ask. "
            "Короткие ответы относи к предыдущему уточнению. "
            "Финальный ответ — понятный markdown на русском."
        )
        messages.append(
            {
                "role": "user",
                "content": f"{user_text.strip()}\n\n{style}",
            }
        )

        final_text = ""
        reply_kind = "final"
        ask_options: list[str] = []
        try:
            for step in range(MAX_STEPS):
                emit(
                    "status",
                    {
                        "text": "Думаю..."
                        if step == 0
                        else "Планирую следующий шаг..."
                    },
                )
                last_visible = ""

                def on_delta(_chunk: str, full: str):
                    nonlocal last_visible
                    info = _stream_visible_text(full)
                    phase = info.get("phase") or "wait"
                    if phase not in ("final", "ask"):
                        return
                    text = str(info.get("text") or "")
                    if text == last_visible:
                        return
                    last_visible = text
                    emit(
                        "delta",
                        {
                            "text": text,
                            "kind": "ask" if phase == "ask" else "final",
                        },
                    )

                raw = self._llm_stream(
                    messages, max_tokens=1600, on_delta=on_delta
                )
                if not raw:
                    return {
                        "ok": False,
                        "error": "empty reply",
                        "actions": actions,
                    }
                parsed = parse_agent_payload(raw)
                if parsed.get("kind") == "tool":
                    tool = parsed.get("tool") or ""
                    args = parsed.get("args") or {}
                    emit(
                        "status",
                        {"text": tool_status_phrase(tool, args)},
                    )
                    messages.append({"role": "assistant", "content": raw})
                    result = self.execute_tool(tool, args)
                    summary = _summary_from_result(tool, result)
                    action = {
                        "tool": tool,
                        "ok": bool(result.get("ok", True)),
                        "summary": summary,
                    }
                    if (
                        tool == "browser_screenshot"
                        and isinstance(result.get("url"), str)
                        and result.get("url").strip()
                    ):
                        action["url"] = result.get("url").strip()
                    actions.append(action)
                    emit("action", action)
                    if (
                        tool == "browser_screenshot"
                        and result.get("ok")
                        and isinstance(result.get("url"), str)
                        and result.get("url").strip()
                    ):
                        image = {
                            "url": result.get("url").strip(),
                            "summary": summary,
                        }
                        images.append(image)
                        emit("image", image)
                    if tool == "memory_add" and result.get("ok"):
                        notes = list(result.get("notes") or notes)
                    if tool == "memory_remove" and result.get("ok"):
                        notes = list(result.get("notes") or [])
                    tool_payload = dict(result)
                    if tool == "browser_screenshot" and "path" in tool_payload:
                        tool_payload = {
                            k: v for k, v in tool_payload.items() if k != "path"
                        }
                    messages.append(
                        {
                            "role": "user",
                            "content": (
                                "Результат tool "
                                f"{tool}:\n{_compact_json(tool_payload)}\n"
                                "Продолжай: следующий tool JSON, ask JSON или final JSON."
                            ),
                        }
                    )
                    continue
                final_text = str(parsed.get("text") or "").strip()
                reply_kind = "ask" if parsed.get("kind") == "ask" else "final"
                ask_options = (
                    list(parsed.get("options") or [])
                    if reply_kind == "ask"
                    else []
                )
                emit(
                    "status",
                    {
                        "text": "Уточняю…"
                        if reply_kind == "ask"
                        else "Готовлю ответ..."
                    },
                )
                break
            else:
                final_text = final_text or "Достигнут лимит шагов агента. Попробуй уточнить задачу."
                reply_kind = "final"
                ask_options = []
        except urllib.error.HTTPError as err:
            detail = err.read().decode("utf-8", errors="replace")[:300]
            return {
                "ok": False,
                "error": f"llm http {err.code}",
                "detail": detail,
                "actions": actions,
                "images": images,
            }
        except Exception as err:
            return {
                "ok": False,
                "error": str(err) or "agent failed",
                "actions": actions,
                "images": images,
            }

        if reply_kind != "ask" and not images and _wants_screenshot(user_text):
            emit("status", {"text": "Делаю скриншот…"})
            url = _extract_url(user_text)
            if url:
                opened = False
                for item in actions:
                    if (
                        isinstance(item, dict)
                        and item.get("tool") == "browser_open"
                        and item.get("ok")
                    ):
                        opened = True
                        break
                if not opened:
                    open_result = self.execute_tool("browser_open", {"url": url})
                    open_summary = _summary_from_result("browser_open", open_result)
                    open_action = {
                        "tool": "browser_open",
                        "ok": bool(open_result.get("ok", True)),
                        "summary": open_summary,
                    }
                    actions.append(open_action)
                    emit("action", open_action)
            shot_result = self.execute_tool("browser_screenshot", {"full_page": False})
            shot_summary = _summary_from_result("browser_screenshot", shot_result)
            shot_action = {
                "tool": "browser_screenshot",
                "ok": bool(shot_result.get("ok", True)),
                "summary": shot_summary,
            }
            if isinstance(shot_result.get("url"), str) and shot_result.get("url").strip():
                shot_action["url"] = shot_result.get("url").strip()
            actions.append(shot_action)
            emit("action", shot_action)
            if (
                shot_result.get("ok")
                and isinstance(shot_result.get("url"), str)
                and shot_result.get("url").strip()
            ):
                image = {
                    "url": shot_result.get("url").strip(),
                    "summary": shot_summary,
                }
                images.append(image)
                emit("image", image)
            elif not final_text:
                final_text = "Не удалось сделать скриншот."
            elif shot_result.get("ok") is False:
                err = shot_result.get("error") or "ошибка screenshot"
                final_text = f"{final_text}\n\nСкриншот не удалось сохранить: {err}"

        if not final_text:
            return {
                "ok": False,
                "error": "empty reply",
                "actions": actions,
                "images": images,
            }
        out = {
            "ok": True,
            "reply": final_text,
            "kind": reply_kind,
            "actions": actions,
            "images": images,
            "notes": notes,
        }
        if reply_kind == "ask":
            out["options"] = ask_options
        return out
