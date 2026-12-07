#!/usr/bin/env python3
"""Phone web dashboard — replacement for SSD1306 OLED monitor."""
from __future__ import annotations

import json
import os
import threading
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from dotenv import load_dotenv

from agent_runtime import AgentRuntime
from monitor_data import MonitorData
from music_bridge import music_bridge

load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))

WEB_HOST = os.getenv("WEB_HOST", "0.0.0.0")
WEB_PORT = int(os.getenv("WEB_PORT", "8080"))
STATIC_DIR = Path(__file__).resolve().parent / "static"
SADU_LLM_URL = (os.getenv("SADU_LLM_URL") or "").rstrip("/")
SADU_LLM_KEY = os.getenv("SADU_LLM_KEY") or ""
SERPER_API_KEY = os.getenv("SERPER_API_KEY") or ""
CHAT_MODEL = os.getenv("SADU_LLM_MODEL", "qwen3.5-coder")

CHAT_PROMPTS = {
    "brief": "Кратко скажи, что сейчас важнее всего по контексту дашборда.",
    "jira": "Кратко суммируй мой фокус в Jira по контексту: спринт, WIP, To Do и часы.",
    "system": "Кратко оцени состояние системы по контексту дашборда.",
}

MEMORY_PATH = Path(os.getenv("SADU_MEMORY_PATH") or "/root/oled/memory.json")
MEMORY_MAX_MESSAGES = 20
MEMORY_LOCK = threading.Lock()

monitor = MonitorData()
agent: AgentRuntime | None = None


def _serper_search(query: str) -> str:
    if not SERPER_API_KEY or not query.strip():
        return ""
    req_body = json.dumps({"q": query.strip(), "num": 5}, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        "https://google.serper.dev/search",
        data=req_body,
        method="POST",
        headers={
            "Content-Type": "application/json",
            "X-API-KEY": SERPER_API_KEY,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception:
        return "Поиск недоступен."
    organic = data.get("organic") if isinstance(data, dict) else None
    if not isinstance(organic, list) or not organic:
        answer = ""
        if isinstance(data, dict):
            ab = data.get("answerBox") or {}
            if isinstance(ab, dict):
                answer = str(ab.get("answer") or ab.get("snippet") or "").strip()
        return answer or "Ничего не найдено."
    lines = []
    for i, item in enumerate(organic[:5], 1):
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()
        link = str(item.get("link") or "").strip()
        snippet = str(item.get("snippet") or "").strip()
        lines.append(f"{i}. {title}\n{snippet}\n{link}".strip())
    return "\n\n".join(lines) if lines else "Ничего не найдено."


def _empty_memory():
    return {"messages": [], "notes": []}


def _load_memory():
    with MEMORY_LOCK:
        try:
            raw = MEMORY_PATH.read_text(encoding="utf-8")
            data = json.loads(raw)
        except Exception:
            return _empty_memory()
        if not isinstance(data, dict):
            return _empty_memory()
        messages = data.get("messages")
        notes = data.get("notes")
        if not isinstance(messages, list):
            messages = []
        if not isinstance(notes, list):
            notes = []
        clean_messages = []
        for item in messages:
            if (
                isinstance(item, dict)
                and item.get("role") in ("user", "assistant")
                and isinstance(item.get("content"), str)
                and item.get("content").strip()
            ):
                clean_messages.append(
                    {
                        "role": item["role"],
                        "content": item["content"].strip(),
                    }
                )
        clean_notes = []
        for note in notes:
            if isinstance(note, str) and note.strip():
                clean_notes.append(note.strip())
        return {
            "messages": clean_messages[-MEMORY_MAX_MESSAGES:],
            "notes": clean_notes,
        }


def _save_memory(state: dict):
    messages = state.get("messages") if isinstance(state, dict) else []
    notes = state.get("notes") if isinstance(state, dict) else []
    if not isinstance(messages, list):
        messages = []
    if not isinstance(notes, list):
        notes = []
    payload = {
        "messages": messages[-MEMORY_MAX_MESSAGES:],
        "notes": [n.strip() for n in notes if isinstance(n, str) and n.strip()],
    }
    with MEMORY_LOCK:
        MEMORY_PATH.parent.mkdir(parents=True, exist_ok=True)
        tmp = MEMORY_PATH.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
        tmp.replace(MEMORY_PATH)


def _clear_chat_messages():
    state = _load_memory()
    state["messages"] = []
    _save_memory(state)
    return state


def _apply_memory_commands(user_text: str, notes: list):
    text = (user_text or "").strip()
    lower = text.lower()
    updated = list(notes)
    changed = False

    if lower in ("забудь всё", "забудь все", "очисти память", "забыть всё", "забыть все"):
        if updated:
            updated = []
            changed = True
        return updated, changed

    forget_prefixes = ("забудь про ", "забудь ", "удали из памяти ", "забыть про ", "забыть ")
    for prefix in forget_prefixes:
        if lower.startswith(prefix):
            needle = text[len(prefix):].strip(" .:;—-")
            if needle:
                needle_l = needle.lower()
                filtered = [n for n in updated if needle_l not in n.lower()]
                if len(filtered) != len(updated):
                    updated = filtered
                    changed = True
            return updated, changed

    remember_prefixes = ("запомни:", "запомни ", "запомни,")
    for prefix in remember_prefixes:
        if lower.startswith(prefix):
            fact = text[len(prefix):].strip(" .:;—-")
            if fact and fact not in updated:
                updated.append(fact)
                changed = True
            return updated, changed

    return updated, changed


def _extract_memory_lines(reply: str):
    lines = []
    kept = []
    for line in str(reply or "").splitlines():
        stripped = line.strip()
        if stripped.upper().startswith("MEMORY:"):
            fact = stripped[7:].strip()
            if fact:
                lines.append(fact)
            continue
        kept.append(line)
    cleaned = "\n".join(kept).strip()
    return cleaned, lines

MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".json": "application/json; charset=utf-8",
    ".mp4": "video/mp4",
}


class Handler(BaseHTTPRequestHandler):
    server_version = "PhoneMonitor/1.0"

    def log_message(self, fmt, *args):
        return

    def _send(self, code: int, body: bytes, content_type: str):
        self.send_response(code)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        if path in ("/", "/index.html"):
            return self._serve_file(STATIC_DIR / "index.html")
        if path == "/api/status":
            payload = json.dumps(monitor.snapshot(), ensure_ascii=False).encode("utf-8")
            return self._send(200, payload, "application/json; charset=utf-8")
        if path == "/api/chat/history":
            memory = _load_memory()
            messages = []
            for item in memory.get("messages") or []:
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
            payload = json.dumps(
                {"ok": True, "messages": messages},
                ensure_ascii=False,
            ).encode("utf-8")
            return self._send(200, payload, "application/json; charset=utf-8")
        if path == "/api/scroll/ack":
            monitor.clear_scroll()
            return self._send(200, b'{"ok":true}', "application/json; charset=utf-8")
        if path == "/api/music/events":
            return self._music_sse()
        if path == "/api/music/lyrics":
            qs = parse_qs(urlparse(self.path).query)
            track_id = (qs.get("track_id") or [""])[0]
            payload = json.dumps(
                music_bridge.get_lyrics(track_id),
                ensure_ascii=False,
            ).encode("utf-8")
            return self._send(200, payload, "application/json; charset=utf-8")
        if path.startswith("/api/music/cover/"):
            track_id = path[len("/api/music/cover/") :].strip("/")
            result = music_bridge.get_cover_bytes(track_id)
            if not result:
                return self._send(404, b"Not found", "text/plain; charset=utf-8")
            body, ctype = result
            self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "public, max-age=86400")
            self.end_headers()
            self.wfile.write(body)
            return

        if path.startswith("/static/"):
            rel = path[len("/static/") :]
        elif path.startswith("/") and (STATIC_DIR / path.lstrip("/")).is_file():
            rel = path.lstrip("/")
        else:
            return self._send(404, b"Not found", "text/plain; charset=utf-8")

        target = (STATIC_DIR / rel).resolve()
        if not str(target).startswith(str(STATIC_DIR.resolve())) or not target.is_file():
            return self._send(404, b"Not found", "text/plain; charset=utf-8")
        return self._serve_file(target)

    def do_POST(self):
        path = urlparse(self.path).path
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length > 0 else b"{}"
        try:
            body = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            return self._send(400, b'{"ok":false,"error":"bad json"}', "application/json; charset=utf-8")
        if path == "/api/chat":
            return self._chat(body if isinstance(body, dict) else {})
        if path == "/api/chat/clear":
            _clear_chat_messages()
            payload = json.dumps(
                {"ok": True},
                ensure_ascii=False,
            ).encode("utf-8")
            return self._send(200, payload, "application/json; charset=utf-8")
        if path == "/api/office":
            action = str((body or {}).get("action") or "") if isinstance(body, dict) else ""
            app_id = (body or {}).get("id") if isinstance(body, dict) else None
            legacy_markups = None
            content = None
            if isinstance(body, dict) and "legacy_markups" in body:
                legacy_markups = bool(body.get("legacy_markups"))
            elif isinstance(body, dict) and "markups" in body:
                legacy_markups = bool(body.get("markups"))
            if isinstance(body, dict) and "content" in body:
                content = body.get("content")
                if content is not None and not isinstance(content, str):
                    content = str(content)
            result = monitor.office_action(
                action,
                str(app_id) if app_id is not None else None,
                legacy_markups=legacy_markups,
                content=content,
            )
            payload = json.dumps(result, ensure_ascii=False).encode("utf-8")
            code = 200 if result.get("ok") else 400
            return self._send(code, payload, "application/json; charset=utf-8")
        if path != "/api/music":
            return self._send(404, b"Not found", "text/plain; charset=utf-8")
        action = body.get("action") if isinstance(body, dict) else None
        value = None
        if isinstance(body, dict):
            if "value" in body:
                value = body.get("value")
            elif "volume" in body:
                value = body.get("volume")
        result = music_bridge.action(str(action or ""), value=value)
        payload = json.dumps(result, ensure_ascii=False).encode("utf-8")
        code = 200 if (result.get("ok") or result.get("accepted")) else 400
        return self._send(code, payload, "application/json; charset=utf-8")

    def _dashboard_context(self) -> str:
        try:
            snap = monitor.snapshot() or {}
        except Exception:
            return "Контекст дашборда недоступен."
        system = snap.get("system") or {}
        jira = snap.get("jira") or {}
        weather = snap.get("weather") or {}
        lines = [
            f"City: {snap.get('city') or '—'}",
            f"CPU: {system.get('cpu', '—')}%",
            f"RAM: {system.get('ram_used_mb', '—')}/{system.get('ram_total_mb', '—')} MB ({system.get('ram', '—')}%)",
            f"Temp: {system.get('temp', '—')}C",
            f"Fan: {system.get('fan', '—')}%",
            f"IP: {system.get('ip') or '—'}",
            f"Weather: {weather.get('temp', '—')}C {weather.get('desc') or weather.get('main') or ''}".strip(),
            f"Jira sprint: {jira.get('sprint_name') or '—'}",
            f"Jira todo: {jira.get('todo', '—')} | WIP: {jira.get('in_progress', '—')}",
            f"Jira hours day/week/month: {jira.get('day_h', '—')}/{jira.get('week_h', '—')}/{jira.get('month_h', '—')}",
        ]
        wip = jira.get("wip_issues") or []
        if isinstance(wip, list) and wip:
            tops = []
            for issue in wip[:4]:
                if isinstance(issue, dict):
                    tops.append(f"{issue.get('key') or '—'}: {issue.get('summary') or '—'}")
            if tops:
                lines.append("WIP issues: " + " | ".join(tops))
        return "\n".join(lines)

    def _web_search(self, query: str) -> str:
        return _serper_search(query)

    def _sse_begin(self):
        import socket

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache, no-store")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()
        try:
            self.connection.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)
        except Exception:
            pass
        try:
            self.wfile.flush()
        except Exception:
            pass

    def _sse_send_raw(self, chunk: bytes):
        try:
            self.connection.sendall(chunk)
            return
        except Exception:
            pass
        self.wfile.write(chunk)
        self.wfile.flush()

    def _sse_event(self, event: str, data: dict):
        payload = json.dumps(data if isinstance(data, dict) else {}, ensure_ascii=False)
        chunk = f"event: {event}\ndata: {payload}\n\n".encode("utf-8")
        self._sse_send_raw(chunk)

    def _chat(self, body: dict):
        if not SADU_LLM_URL or not SADU_LLM_KEY or agent is None:
            payload = json.dumps(
                {"ok": False, "error": "llm not configured"},
                ensure_ascii=False,
            ).encode("utf-8")
            return self._send(503, payload, "application/json; charset=utf-8")
        mode = str(body.get("mode") or "ask").strip().lower()
        if mode not in ("ask", "brief", "jira", "system"):
            mode = "ask"
        memory = _load_memory()
        if mode == "ask":
            if isinstance(body.get("text"), str) and body.get("text").strip():
                user_text = body.get("text").strip()
            else:
                user_text = ""
                messages = body.get("messages")
                if isinstance(messages, list):
                    for item in reversed(messages[-20:]):
                        if (
                            isinstance(item, dict)
                            and item.get("role") == "user"
                            and isinstance(item.get("content"), str)
                            and item.get("content").strip()
                        ):
                            user_text = item.get("content").strip()
                            break
            if not user_text:
                payload = json.dumps(
                    {"ok": False, "error": "text required"},
                    ensure_ascii=False,
                ).encode("utf-8")
                return self._send(400, payload, "application/json; charset=utf-8")
            notes, notes_changed = _apply_memory_commands(
                user_text, memory.get("notes") or []
            )
            memory["notes"] = notes
            if notes_changed:
                _save_memory(memory)
            history = list(memory.get("messages") or [])
        else:
            user_text = CHAT_PROMPTS[mode]
            history = []

        self._sse_begin()
        try:
            self._sse_event("status", {"text": "Думаю..."})

            def on_event(event: str, data: dict):
                self._sse_event(event, data)

            result = agent.run(
                user_text=user_text,
                mode=mode,
                history=history,
                notes=list(memory.get("notes") or []),
                on_event=on_event,
            )
            if not result.get("ok"):
                self._sse_event(
                    "error",
                    {
                        "ok": False,
                        "error": result.get("error") or "agent failed",
                        "detail": result.get("detail"),
                        "actions": result.get("actions") or [],
                    },
                )
                return
            reply_text = str(result.get("reply") or "").strip()
            reply_text, memory_facts = _extract_memory_lines(reply_text)
            notes = list(result.get("notes") or memory.get("notes") or [])
            for fact in memory_facts:
                if fact not in notes:
                    notes.append(fact)
            if not reply_text:
                self._sse_event(
                    "error",
                    {"ok": False, "error": "empty reply", "actions": result.get("actions") or []},
                )
                return
            reply_kind = str(result.get("kind") or "final").strip().lower()
            if reply_kind not in ("ask", "final"):
                reply_kind = "final"
            done_payload = {
                "ok": True,
                "reply": reply_text,
                "kind": reply_kind,
                "mode": mode,
                "actions": result.get("actions") or [],
                "images": result.get("images") or [],
            }
            if reply_kind == "ask":
                options = result.get("options") if isinstance(result.get("options"), list) else []
                clean_opts = []
                for item in options:
                    if isinstance(item, str) and item.strip():
                        clean_opts.append(item.strip())
                    if len(clean_opts) >= 4:
                        break
                done_payload["options"] = clean_opts
            self._sse_event("done", done_payload)

            def _persist():
                try:
                    state = _load_memory()
                    if mode == "ask":
                        hist = list(state.get("messages") or [])
                        hist.append({"role": "user", "content": user_text})
                        hist.append({"role": "assistant", "content": reply_text})
                        state["messages"] = hist[-MEMORY_MAX_MESSAGES:]
                        state["notes"] = notes
                        _save_memory(state)
                    elif notes != list(state.get("notes") or []):
                        state["notes"] = notes
                        _save_memory(state)
                except Exception:
                    pass

            threading.Thread(
                target=_persist, name="chat-memory-save", daemon=True
            ).start()
        except Exception as err:
            try:
                self._sse_event(
                    "error",
                    {"ok": False, "error": str(err) or "agent failed"},
                )
            except Exception:
                pass

    def _music_sse(self):
        import json
        import time

        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.send_header("X-Accel-Buffering", "no")
        self.end_headers()
        q = music_bridge.subscribe()
        try:
            while True:
                try:
                    payload = q.get(timeout=15.0)
                except Exception:
                    payload = None
                if payload is None:
                    # keepalive comment
                    self.wfile.write(b": keepalive\n\n")
                    self.wfile.flush()
                    continue
                body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
                self.wfile.write(b"data: " + body + b"\n\n")
                self.wfile.flush()
        except Exception:
            pass
        finally:
            music_bridge.unsubscribe(q)


    def _serve_file(self, path: Path):
        if not path.is_file():
            return self._send(404, b"Not found", "text/plain; charset=utf-8")
        body = path.read_bytes()
        ctype = MIME.get(path.suffix.lower(), "application/octet-stream")
        return self._send(200, body, ctype)


def _warmup():
    try:
        monitor.update_weather_cache()
        monitor.update_jira_cache()
        music_bridge.snapshot(force=True)
    except Exception:
        pass


def main():
    global agent
    monitor.start()
    agent = AgentRuntime(
        llm_url=SADU_LLM_URL,
        llm_key=SADU_LLM_KEY,
        model=CHAT_MODEL,
        web_search=_serper_search,
        snapshot=monitor.snapshot,
        music_action=lambda cmd, value=None: music_bridge.action(cmd, value=value),
        load_memory=_load_memory,
        save_memory=_save_memory,
    )
    httpd = ThreadingHTTPServer((WEB_HOST, WEB_PORT), Handler)
    print(f"Phone monitor http://{WEB_HOST}:{WEB_PORT}/", flush=True)
    threading.Thread(target=_warmup, name="monitor-warmup", daemon=True).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        httpd.server_close()


if __name__ == "__main__":
    main()
