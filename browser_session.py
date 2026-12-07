#!/usr/bin/env python3
from __future__ import annotations

import os
import queue
import threading
import time
from pathlib import Path
from typing import Any

PROFILE_DIR = Path(os.getenv("SADU_BROWSER_PROFILE") or "/root/oled/browser-profile")
SHOTS_DIR = Path(os.getenv("SADU_BROWSER_SHOTS") or "/root/oled/static/shots")
IDLE_SEC = int(os.getenv("SADU_BROWSER_IDLE_SEC") or "240")
NAV_TIMEOUT_MS = int(os.getenv("SADU_BROWSER_TIMEOUT_MS") or "45000")
MAX_SNAPSHOT_CHARS = 12000
MAX_SHOTS = 20


def _cleanup_shots():
    try:
        SHOTS_DIR.mkdir(parents=True, exist_ok=True)
        files = sorted(
            [p for p in SHOTS_DIR.iterdir() if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg", ".png")],
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        for old in files[MAX_SHOTS:]:
            try:
                old.unlink()
            except Exception:
                pass
    except Exception:
        pass

_CMD_Q: queue.Queue = queue.Queue()
_WORKER_STARTED = False
_WORKER_LOCK = threading.Lock()


def _chromium_path() -> str | None:
    for candidate in (
        os.getenv("SADU_CHROMIUM_PATH") or "",
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/usr/lib/chromium/chromium",
    ):
        if candidate and Path(candidate).is_file():
            return candidate
    return None


class _BrowserWorker:
    def __init__(self):
        self.playwright = None
        self.context = None
        self.pages: list = []
        self.active_idx = 0
        self.ref_map: dict[str, Any] = {}
        self.last_used = 0.0

    def touch(self):
        self.last_used = time.time()

    def launch(self):
        from playwright.sync_api import sync_playwright

        PROFILE_DIR.mkdir(parents=True, exist_ok=True)
        exe = _chromium_path()
        if not exe:
            raise RuntimeError("chromium not found")
        if self.playwright is None:
            self.playwright = sync_playwright().start()
        launch_args = [
            "--disable-dev-shm-usage",
            "--no-sandbox",
            "--disable-gpu",
            "--disable-extensions",
            "--disable-background-networking",
            "--mute-audio",
            "--js-flags=--max-old-space-size=256",
        ]
        self.context = self.playwright.chromium.launch_persistent_context(
            user_data_dir=str(PROFILE_DIR),
            executable_path=exe,
            headless=True,
            args=launch_args,
            viewport={"width": 1280, "height": 800},
            locale="ru-RU",
            ignore_https_errors=True,
        )
        self.context.set_default_timeout(NAV_TIMEOUT_MS)
        self.pages = list(self.context.pages) or [self.context.new_page()]
        self.active_idx = 0
        self.ref_map = {}
        self.touch()

    def ensure(self):
        if self.context is None:
            self.launch()
        self.touch()
        return self.page()

    def page(self):
        if not self.pages:
            if self.context is None:
                raise RuntimeError("browser not started")
            self.pages.append(self.context.new_page())
            self.active_idx = 0
        if self.active_idx < 0 or self.active_idx >= len(self.pages):
            self.active_idx = 0
        return self.pages[self.active_idx]

    def locator_for(self, args: dict):
        page = self.page()
        ref = str(args.get("ref") or "").strip()
        selector = str(args.get("selector") or "").strip()
        if ref:
            target = self.ref_map.get(ref)
            if target is None:
                raise RuntimeError(f"unknown ref: {ref}")
            return target
        if selector:
            return page.locator(selector).first
        raise RuntimeError("ref or selector required")

    def role_name(self, role: str, name: str) -> str:
        role = (role or "element").strip() or "element"
        name = " ".join((name or "").split())
        if len(name) > 80:
            name = name[:77] + "..."
        return f"{role}: {name}" if name else role

    def build_snapshot(self, page) -> dict:
        self.ref_map = {}
        lines = []
        counter = 1

        def add(role: str, name: str, locator) -> str:
            nonlocal counter
            ref = str(counter)
            counter += 1
            self.ref_map[ref] = locator
            lines.append(f"[{ref}] {self.role_name(role, name)}")
            return ref

        try:
            title = page.title() or ""
        except Exception:
            title = ""
        url = page.url or ""
        lines.append(f"URL: {url}")
        lines.append(f"Title: {title}")
        lines.append("Elements:")

        queries = [
            ("link", "a[href]"),
            ("button", "button, [role='button'], input[type='button'], input[type='submit']"),
            (
                "textbox",
                "input:not([type='hidden']):not([type='button']):not([type='submit']):not([type='checkbox']):not([type='radio']), textarea, [contenteditable='true']",
            ),
            ("checkbox", "input[type='checkbox']"),
            ("radio", "input[type='radio']"),
            ("combobox", "select"),
            ("heading", "h1, h2, h3"),
        ]
        seen = set()
        for role, selector in queries:
            try:
                loc = page.locator(selector)
                count = min(loc.count(), 40)
            except Exception:
                continue
            for i in range(count):
                item = loc.nth(i)
                try:
                    if not item.is_visible():
                        continue
                    key = item.evaluate(
                        """el => {
                            const r = el.getBoundingClientRect();
                            return el.tagName + '|' + (el.id||'') + '|' + Math.round(r.top) + '|' + Math.round(r.left) + '|' + (el.innerText||el.value||'').slice(0,40);
                        }"""
                    )
                    if key in seen:
                        continue
                    seen.add(key)
                    name = item.evaluate(
                        """el => {
                            const t = (el.getAttribute('aria-label')
                                || el.getAttribute('placeholder')
                                || el.getAttribute('name')
                                || el.getAttribute('alt')
                                || el.innerText
                                || el.value
                                || '').trim();
                            return t.slice(0, 120);
                        }"""
                    )
                except Exception:
                    continue
                add(role, str(name or ""), item)
                if len(lines) > 180:
                    break
            if len(lines) > 180:
                break

        try:
            body_text = page.inner_text("body")
        except Exception:
            body_text = ""
        body_text = " ".join((body_text or "").split())
        if len(body_text) > 3500:
            body_text = body_text[:3500] + "…"
        text = "\n".join(lines)
        if len(text) > MAX_SNAPSHOT_CHARS:
            text = text[: MAX_SNAPSHOT_CHARS - 1] + "…"
        return {
            "ok": True,
            "url": url,
            "title": title,
            "snapshot": text,
            "text": body_text,
        }

    def open_url(self, url: str) -> dict:
        page = self.ensure()
        target = (url or "").strip()
        if not target:
            return {"ok": False, "error": "url required"}
        if not target.startswith(("http://", "https://")):
            target = "https://" + target
        page.goto(target, wait_until="domcontentloaded")
        try:
            page.wait_for_load_state("networkidle", timeout=8000)
        except Exception:
            pass
        snap = self.build_snapshot(page)
        snap["summary"] = f"opened {snap.get('url')}"
        return snap

    def snapshot(self) -> dict:
        page = self.ensure()
        snap = self.build_snapshot(page)
        snap["summary"] = f"snapshot {snap.get('url')}"
        return snap

    def click(self, args: dict) -> dict:
        self.ensure()
        loc = self.locator_for(args)
        loc.click()
        time.sleep(0.4)
        snap = self.build_snapshot(self.page())
        snap["summary"] = f"clicked {args.get('ref') or args.get('selector')}"
        return snap

    def type_text(self, args: dict) -> dict:
        self.ensure()
        loc = self.locator_for(args)
        text = args.get("text")
        if text is None:
            text = args.get("value")
        text = "" if text is None else str(text)
        clear = bool(args.get("clear", True))
        submit = bool(args.get("submit", False))
        if clear:
            loc.fill(text)
        else:
            loc.type(text)
        if submit:
            loc.press("Enter")
        time.sleep(0.3)
        snap = self.build_snapshot(self.page())
        snap["summary"] = f"typed into {args.get('ref') or args.get('selector')}"
        return snap

    def press(self, args: dict) -> dict:
        page = self.ensure()
        key = str(args.get("key") or "").strip()
        if not key:
            return {"ok": False, "error": "key required"}
        ref = str(args.get("ref") or "").strip()
        selector = str(args.get("selector") or "").strip()
        if ref or selector:
            self.locator_for(args).press(key)
        else:
            page.keyboard.press(key)
        time.sleep(0.3)
        snap = self.build_snapshot(page)
        snap["summary"] = f"pressed {key}"
        return snap

    def scroll(self, args: dict) -> dict:
        page = self.ensure()
        direction = str(args.get("direction") or "down").strip().lower()
        amount = int(args.get("amount") or 800)
        ref = str(args.get("ref") or "").strip()
        selector = str(args.get("selector") or "").strip()
        if ref or selector:
            self.locator_for(args).scroll_into_view_if_needed()
        elif direction in ("up", "top"):
            page.mouse.wheel(0, -abs(amount))
        else:
            page.mouse.wheel(0, abs(amount))
        time.sleep(0.2)
        snap = self.build_snapshot(page)
        snap["summary"] = f"scrolled {direction}"
        return snap

    def wait(self, args: dict) -> dict:
        page = self.ensure()
        selector = str(args.get("selector") or "").strip()
        url_part = str(args.get("url") or "").strip()
        timeout_ms = int(args.get("timeout_ms") or args.get("timeout") or 5000)
        if selector:
            page.wait_for_selector(selector, timeout=timeout_ms)
        elif url_part:
            page.wait_for_url(f"**{url_part}**", timeout=timeout_ms)
        else:
            page.wait_for_timeout(min(max(timeout_ms, 100), 15000))
        snap = self.build_snapshot(page)
        snap["summary"] = "waited"
        return snap

    def tabs(self, args: dict) -> dict:
        self.ensure()
        action = str(args.get("action") or "list").strip().lower()
        if action == "new":
            page = self.context.new_page()
            self.pages.append(page)
            self.active_idx = len(self.pages) - 1
            url = str(args.get("url") or "").strip()
            if url:
                return self.open_url(url)
            snap = self.build_snapshot(page)
            snap["summary"] = "new tab"
            return snap
        if action == "switch":
            idx = int(args.get("index") or 0)
            if idx < 0 or idx >= len(self.pages):
                return {"ok": False, "error": "bad tab index"}
            self.active_idx = idx
            snap = self.build_snapshot(self.page())
            snap["summary"] = f"switched to tab {idx}"
            return snap
        items = []
        for i, page in enumerate(self.pages):
            try:
                items.append(
                    {
                        "index": i,
                        "url": page.url,
                        "title": page.title(),
                        "active": i == self.active_idx,
                    }
                )
            except Exception:
                items.append(
                    {
                        "index": i,
                        "url": "",
                        "title": "",
                        "active": i == self.active_idx,
                    }
                )
        return {"ok": True, "tabs": items, "summary": f"{len(items)} tabs"}

    def screenshot(self, args: dict) -> dict:
        page = self.ensure()
        full_page = bool(args.get("full_page", False))
        SHOTS_DIR.mkdir(parents=True, exist_ok=True)
        name = f"{int(time.time() * 1000)}.jpg"
        path = SHOTS_DIR / name
        page.screenshot(
            path=str(path),
            type="jpeg",
            quality=72,
            full_page=full_page,
        )
        _cleanup_shots()
        url = f"/shots/{name}"
        return {
            "ok": True,
            "url": url,
            "path": str(path),
            "full_page": full_page,
            "page_url": page.url,
            "summary": f"screenshot {url}",
        }

    def close(self) -> dict:
        try:
            if self.context is not None:
                self.context.close()
        except Exception:
            pass
        self.context = None
        self.pages = []
        self.active_idx = 0
        self.ref_map = {}
        try:
            if self.playwright is not None:
                self.playwright.stop()
        except Exception:
            pass
        self.playwright = None
        return {"ok": True, "summary": "browser closed"}

    def handle(self, tool: str, args: dict) -> dict:
        name = (tool or "").strip().lower()
        args = args if isinstance(args, dict) else {}
        if name == "browser_open":
            return self.open_url(str(args.get("url") or ""))
        if name == "browser_snapshot":
            return self.snapshot()
        if name == "browser_screenshot":
            return self.screenshot(args)
        if name == "browser_click":
            return self.click(args)
        if name == "browser_type":
            return self.type_text(args)
        if name == "browser_press":
            return self.press(args)
        if name == "browser_scroll":
            return self.scroll(args)
        if name == "browser_wait":
            return self.wait(args)
        if name == "browser_tabs":
            return self.tabs(args)
        if name == "browser_close":
            return self.close()
        return {"ok": False, "error": f"unknown browser tool: {name}"}


def _worker_main():
    worker = _BrowserWorker()
    while True:
        try:
            item = _CMD_Q.get(timeout=5)
        except queue.Empty:
            if worker.context is not None and time.time() - worker.last_used >= IDLE_SEC:
                try:
                    worker.close()
                except Exception:
                    pass
            continue
        if not item:
            continue
        tool, args, reply_q = item
        try:
            result = worker.handle(tool, args)
        except Exception as err:
            result = {"ok": False, "error": str(err) or "browser error"}
        reply_q.put(result)


def _ensure_worker():
    global _WORKER_STARTED
    with _WORKER_LOCK:
        if _WORKER_STARTED:
            return
        t = threading.Thread(target=_worker_main, name="browser-worker", daemon=True)
        t.start()
        _WORKER_STARTED = True


def run(tool: str, args: dict | None = None) -> dict:
    _ensure_worker()
    reply_q: queue.Queue = queue.Queue()
    _CMD_Q.put((tool, args if isinstance(args, dict) else {}, reply_q))
    try:
        return reply_q.get(timeout=120)
    except queue.Empty:
        return {"ok": False, "error": "browser timeout"}
