"""Telegram Bot notification helper for Mahi's 24/7 Cloud Publisher & Metrics Engine.

Uses pure `httpx` against Telegram Bot API with HTML/Markdown-safe fallback and
graceful no-op when `TELEGRAM_BOT_TOKEN` or `TELEGRAM_CHAT_ID` are not configured yet.
"""

from __future__ import annotations

import html
import os
import re
from typing import Optional

import httpx

PLACEHOLDER_PATTERNS = (
    "your-",
    "changeme",
    "placeholder",
    "<",
)


def _is_configured(value: Optional[str]) -> bool:
    if not value:
        return False
    cleaned = value.strip()
    if not cleaned:
        return False
    lowered = cleaned.lower()
    return not any(pat in lowered for pat in PLACEHOLDER_PATTERNS)


def escape_html(text: str) -> str:
    """Escape dynamic strings safely for Telegram `parse_mode='HTML'`."""
    return html.escape(str(text or ""), quote=False)


def _strip_html_tags(text: str) -> str:
    """Fallback plain-text sanitizer if Telegram rejects entity formatting."""
    without_tags = re.sub(r"</?[a-zA-Z][^>]*>", "", text)
    return html.unescape(without_tags)


def send_telegram(
    message: str,
    *,
    parse_mode: Optional[str] = "HTML",
    disable_web_page_preview: bool = True,
    dry_run: bool = False,
) -> bool:
    """Send a notification message to Mahi's Telegram chat via Bot API.

    - Gracefully returns `False` (no exception) if `TELEGRAM_BOT_TOKEN` or
      `TELEGRAM_CHAT_ID` are missing or still set to example placeholders.
    - Automatically retries as plain text if Telegram returns HTTP 400 due to
      unescaped Markdown/HTML characters so alerts are never lost.
    """
    if not message or not message.strip():
        return False

    bot_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()

    if dry_run:
        preview = _strip_html_tags(message).strip().replace("\n", " | ")
        print(f"[Telegram][DRY-RUN] Would send alert ({len(message)} chars): {preview[:180]}")
        return True

    if not (_is_configured(bot_token) and _is_configured(chat_id)):
        print("[Telegram] No-op: TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID belum diisi.")
        return False

    endpoint = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    trimmed_msg = message.strip()[:4096]

    payload: dict[str, object] = {
        "chat_id": chat_id,
        "text": trimmed_msg,
        "disable_web_page_preview": disable_web_page_preview,
    }
    if parse_mode:
        payload["parse_mode"] = parse_mode

    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(endpoint, json=payload)
            if resp.status_code == 200:
                print("[Telegram] Notifikasi terkirim ke HP Mahi.")
                return True

            # Entity parse fallback: retry once as plain text without parse_mode
            if resp.status_code == 400 and parse_mode:
                fallback_payload = {
                    "chat_id": chat_id,
                    "text": _strip_html_tags(trimmed_msg)[:4096],
                    "disable_web_page_preview": disable_web_page_preview,
                }
                retry_resp = client.post(endpoint, json=fallback_payload)
                if retry_resp.status_code == 200:
                    print("[Telegram] Notifikasi terkirim (plain-text fallback).")
                    return True
                print(
                    f"[Telegram] Gagal kirim setelah fallback (HTTP {retry_resp.status_code}): "
                    f"{retry_resp.text[:200]}"
                )
                return False

            print(f"[Telegram] Gagal kirim (HTTP {resp.status_code}): {resp.text[:200]}")
            return False
    except httpx.HTTPError as exc:
        print(f"[Telegram] Network error saat kirim pesan: {exc}")
        return False
