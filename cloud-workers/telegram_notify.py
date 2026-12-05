"""Telegram Bot notification helper for Mahi's 24/7 Cloud Workers.

Uses pure Python stdlib (`urllib.request`) so it works in zero-dependency GitHub Actions
runners (`daily-behavior-lab.yml` & `metrics-and-publish.yml`).
Automatically resolves `TELEGRAM_BOT_TOKEN` & `TELEGRAM_CHAT_ID` from:
  1. Environment variables (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`), OR
  2. Supabase private `public.system_settings` table (when connected via the Virtual Office UI!).
"""

from __future__ import annotations

import html
import json
import os
import re
import urllib.error
import urllib.request
from typing import Optional

PLACEHOLDER_PATTERNS = (
    "your-",
    "changeme",
    "placeholder",
    "<",
)

_CACHED_DB_CREDS: Optional[tuple[str, str]] = None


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


def _resolve_credentials_from_supabase() -> tuple[str, str]:
    global _CACHED_DB_CREDS
    if _CACHED_DB_CREDS is not None:
        return _CACHED_DB_CREDS

    sb_url = (
        os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL") or ""
    ).strip().rstrip("/")
    sb_key = (os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip()
    if not (_is_configured(sb_url) and _is_configured(sb_key)):
        _CACHED_DB_CREDS = ("", "")
        return _CACHED_DB_CREDS

    try:
        url = (
            f"{sb_url}/rest/v1/system_settings"
            "?key=in.(TELEGRAM_BOT_TOKEN,TELEGRAM_CHAT_ID)&select=key,value"
        )
        req = urllib.request.Request(
            url,
            headers={
                "apikey": sb_key,
                "Authorization": f"Bearer {sb_key}",
                "Accept": "application/json",
            },
        )
        with urllib.request.urlopen(req, timeout=10) as resp:
            rows = json.loads(resp.read().decode("utf-8"))
        kv = {str(r.get("key")): str(r.get("value") or "").strip() for r in rows if isinstance(r, dict)}
        _CACHED_DB_CREDS = (
            kv.get("TELEGRAM_BOT_TOKEN", ""),
            kv.get("TELEGRAM_CHAT_ID", ""),
        )
        return _CACHED_DB_CREDS
    except Exception:
        _CACHED_DB_CREDS = ("", "")
        return _CACHED_DB_CREDS


def resolve_telegram_credentials() -> tuple[str, str]:
    bot_token = os.getenv("TELEGRAM_BOT_TOKEN", "").strip()
    chat_id = os.getenv("TELEGRAM_CHAT_ID", "").strip()
    if _is_configured(bot_token) and _is_configured(chat_id):
        return bot_token, chat_id

    db_token, db_chat = _resolve_credentials_from_supabase()
    return (
        bot_token if _is_configured(bot_token) else db_token,
        chat_id if _is_configured(chat_id) else db_chat,
    )


def _post_json(url: str, payload: dict[str, object]) -> tuple[int, str]:
    data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, resp.read().decode("utf-8", errors="replace")
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        return exc.code, body


def is_telegram_notifications_enabled() -> bool:
    raw = os.getenv("TELEGRAM_NOTIFICATIONS_ENABLED", "").strip().lower()
    return raw in {"1", "true", "yes", "on"}


def send_telegram(
    message: str,
    *,
    parse_mode: Optional[str] = "HTML",
    disable_web_page_preview: bool = True,
    dry_run: bool = False,
) -> bool:
    """Send a notification message to Mahi's Telegram chat via Bot API."""
    if not message or not message.strip():
        return False

    if not is_telegram_notifications_enabled():
        print("[Telegram] Notifikasi otomatis dimatikan (TELEGRAM_NOTIFICATIONS_ENABLED != true).")
        return False

    bot_token, chat_id = resolve_telegram_credentials()

    if dry_run:
        preview = _strip_html_tags(message).strip().replace("\n", " | ")
        print(f"[Telegram][DRY-RUN] Would send alert ({len(message)} chars): {preview[:180]}")
        return True

    if not (_is_configured(bot_token) and _is_configured(chat_id)):
        print("[Telegram] Belum tersambung: sambungkan Bot Token di menu Telegram Virtual Office.")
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
        status, body = _post_json(endpoint, payload)
        if status == 200:
            print("[Telegram] Laporan terkirim ke HP Mahi.")
            return True

        if status == 400 and parse_mode:
            fallback_payload: dict[str, object] = {
                "chat_id": chat_id,
                "text": _strip_html_tags(trimmed_msg)[:4096],
                "disable_web_page_preview": disable_web_page_preview,
            }
            r_status, r_body = _post_json(endpoint, fallback_payload)
            if r_status == 200:
                print("[Telegram] Laporan terkirim (plain-text fallback).")
                return True
            print(f"[Telegram] Gagal kirim setelah fallback (HTTP {r_status}): {r_body[:200]}")
            return False

        print(f"[Telegram] Gagal kirim (HTTP {status}): {body[:200]}")
        return False
    except Exception as exc:
        print(f"[Telegram] Network error saat kirim pesan: {exc}")
        return False
