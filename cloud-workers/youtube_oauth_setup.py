#!/usr/bin/env python3
"""Hubungkan akun YouTube ke worker cloud lewat OAuth2 loopback (tanpa dependency baru).

Persiapan sekali di Google Cloud Console:
  1. Buka https://console.cloud.google.com/ dan pilih/buat project.
  2. APIs & Services > Library > aktifkan "YouTube Data API v3".
  3. APIs & Services > OAuth consent screen:
       - User type External (atau Internal kalau pakai Google Workspace).
       - Isi nama aplikasi + email, lalu tambahkan akun Google Mahi sebagai Test user.
  4. APIs & Services > Credentials > Create credentials > OAuth client ID:
       - Application type: "Desktop app".
       - Salin Client ID dan Client secret.
  5. Isi ke .env.local:
       YOUTUBE_CLIENT_ID=...
       YOUTUBE_CLIENT_SECRET=...
     (atau lewat argumen --client-id / --client-secret)
  6. Jalankan:
       python cloud-workers/youtube_oauth_setup.py

Script membuka browser, menangkap authorization code di
http://127.0.0.1:8765/oauth2callback, menukarnya menjadi refresh token, lalu
menulis YOUTUBE_REFRESH_TOKEN + YOUTUBE_CHANNEL_ID ke .env.local tanpa menghapus
baris lain. Token tidak pernah dicetak penuh.

Catatan penting:
  - Scope yang diminta: youtube.upload + youtube.readonly.
  - Kalau OAuth consent screen masih mode "Testing", refresh token Google bisa
    kedaluwarsa setelah 7 hari. Publish app ke "In production" kalau sudah siap
    supaya token tahan lama (untuk aplikasi pribadi biasanya cukup tetap Testing
    dan jalankan ulang script ini kalau token mati).
  - Jangan commit .env.local. Untuk GitHub Actions, simpan nilai yang sama di
    Settings > Secrets and variables > Actions.
"""

from __future__ import annotations

import argparse
import hmac
import html
import json
import os
import pathlib
import re
import secrets
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from typing import Any

AUTH_URI = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URI = "https://oauth2.googleapis.com/token"
CHANNELS_URL = "https://www.googleapis.com/youtube/v3/channels"
SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]
CALLBACK_PATH = "/oauth2callback"
DEFAULT_PORT = 8765
DEFAULT_TIMEOUT = 300
USER_AGENT = "virtual-office-medsos-youtube-oauth/1.0"
PROJECT_ROOT = pathlib.Path(__file__).resolve().parent.parent


class SetupError(RuntimeError):
    """Kesalahan setup yang aman ditampilkan ke user."""


# ---------------------------------------------------------------------------
# ENV FILE HELPERS
# ---------------------------------------------------------------------------


def parse_env_file(path: pathlib.Path) -> dict[str, str]:
    values: dict[str, str] = {}
    try:
        text = path.read_text(encoding="utf-8-sig")
    except OSError:
        return values
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[len("export ") :].lstrip()
        key, _, val = line.partition("=")
        key = key.strip()
        if not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key):
            continue
        values[key] = val.strip().strip('"').strip("'")
    return values


def _is_real_value(value: Any) -> bool:
    cleaned = str(value or "").strip()
    if not cleaned:
        return False
    lowered = cleaned.lower()
    if lowered.startswith(("your-", "your_")):
        return False
    if lowered in {"changeme", "change-me", "todo", "placeholder", "none", "null"}:
        return False
    if "placeholder" in lowered:
        return False
    if lowered.startswith("<") and lowered.endswith(">"):
        return False
    return True


def _find_setting(name: str, explicit: str | None, env_path: pathlib.Path) -> str:
    """Prioritas: argumen CLI > environment OS > env file pilihan > .env project."""
    if explicit and _is_real_value(explicit):
        return explicit.strip()
    env_value = os.environ.get(name)
    if _is_real_value(env_value):
        return str(env_value).strip()
    seen: set[pathlib.Path] = set()
    for candidate in (env_path, PROJECT_ROOT / ".env.local", PROJECT_ROOT / ".env"):
        candidate = candidate.expanduser()
        try:
            resolved = candidate.resolve()
        except OSError:
            resolved = candidate
        if resolved in seen:
            continue
        seen.add(resolved)
        value = parse_env_file(candidate).get(name)
        if _is_real_value(value):
            return str(value).strip()
    return ""


def _atomic_write(path: pathlib.Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path: pathlib.Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            "w",
            dir=str(path.parent),
            prefix=f"{path.name}.",
            suffix=".tmp",
            delete=False,
            encoding="utf-8",
            newline="",
        ) as tmp:
            tmp_path = pathlib.Path(tmp.name)
            tmp.write(content)
        os.replace(tmp_path, path)
        tmp_path = None
    finally:
        if tmp_path is not None:
            try:
                tmp_path.unlink(missing_ok=True)
            except OSError:
                pass


def upsert_env_file(path: pathlib.Path, updates: dict[str, str]) -> list[str]:
    """Update/append KEY=value tanpa menghapus baris atau komentar lain."""
    raw = b""
    if path.exists():
        raw = path.read_bytes()
    newline = "\r\n" if b"\r\n" in raw else "\n"
    text = raw.decode("utf-8-sig") if raw else ""
    lines = text.splitlines()

    pattern = re.compile(r"^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=")
    output: list[str] = []
    seen: set[str] = set()
    written: list[str] = []

    for line in lines:
        match = pattern.match(line)
        if match and match.group(1) in updates:
            key = match.group(1)
            if key in seen:
                continue  # buang duplikat, pertahankan satu nilai terbaru
            output.append(f"{key}={updates[key]}")
            seen.add(key)
            written.append(key)
        else:
            output.append(line)

    for key, value in updates.items():
        if key not in seen:
            output.append(f"{key}={value}")
            written.append(key)

    content = newline.join(output)
    if content:
        content += newline
    _atomic_write(path, content)
    return written


def _mask(value: str) -> str:
    if len(value) <= 8:
        return "*" * len(value)
    return f"{value[:6]}...{value[-4:]}"


# ---------------------------------------------------------------------------
# OAUTH2 LOOPBACK
# ---------------------------------------------------------------------------


def build_auth_url(client_id: str, redirect_uri: str, state: str) -> str:
    query = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "response_type": "code",
            "scope": " ".join(SCOPES),
            "access_type": "offline",
            "prompt": "consent",
            "include_granted_scopes": "true",
            "state": state,
        }
    )
    return f"{AUTH_URI}?{query}"


def _decode_google_error(raw: bytes) -> str:
    text = raw.decode("utf-8", "replace").strip()
    if not text:
        return ""
    try:
        payload = json.loads(text)
    except ValueError:
        return text[:400]
    if isinstance(payload, dict):
        err = payload.get("error")
        if isinstance(err, dict):
            message = err.get("message")
            if message:
                return str(message)
        if isinstance(err, str) and err:
            description = payload.get("error_description")
            return f"{err}: {description}" if description else err
        description = payload.get("error_description") or payload.get("message")
        if description:
            return str(description)
    return text[:400]


def _request_json(
    request: urllib.request.Request, *, timeout: float, context: str
) -> dict[str, Any]:
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read()
    except urllib.error.HTTPError as exc:
        body = b""
        try:
            body = exc.read()
        except Exception:  # noqa: BLE001
            pass
        finally:
            try:
                exc.close()
            except Exception:  # noqa: BLE001
                pass
        detail = _decode_google_error(body) or str(exc.reason)
        raise SetupError(f"{context} gagal (HTTP {exc.code}): {detail}") from None
    except urllib.error.URLError as exc:
        raise SetupError(
            f"{context} gagal: koneksi ke Google bermasalah ({exc.reason})"
        ) from None
    except TimeoutError:
        raise SetupError(f"{context} gagal: waktu habis.") from None

    if not raw:
        raise SetupError(f"{context} gagal: respons Google kosong.")
    try:
        payload = json.loads(raw.decode("utf-8"))
    except ValueError:
        raise SetupError(f"{context} gagal: respons Google bukan JSON.") from None
    if not isinstance(payload, dict):
        raise SetupError(f"{context} gagal: format respons Google tidak dikenal.")
    return payload


def exchange_code_for_token(
    code: str,
    client_id: str,
    client_secret: str,
    redirect_uri: str,
) -> dict[str, Any]:
    payload = urllib.parse.urlencode(
        {
            "code": code,
            "client_id": client_id,
            "client_secret": client_secret,
            "redirect_uri": redirect_uri,
            "grant_type": "authorization_code",
        }
    ).encode("utf-8")
    request = urllib.request.Request(
        TOKEN_URI,
        data=payload,
        method="POST",
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
            "User-Agent": USER_AGENT,
        },
    )
    return _request_json(request, timeout=30.0, context="Tukar authorization code")


def fetch_my_channel(access_token: str) -> dict[str, str]:
    query = urllib.parse.urlencode({"part": "snippet", "mine": "true"})
    request = urllib.request.Request(
        f"{CHANNELS_URL}?{query}",
        method="GET",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/json",
            "User-Agent": USER_AGENT,
        },
    )
    data = _request_json(request, timeout=30.0, context="Ambil channel YouTube")
    items = data.get("items")
    if not isinstance(items, list) or not items:
        raise SetupError(
            "Akun Google ini tidak memiliki channel YouTube. "
            "Buat channel dulu di youtube.com, lalu jalankan ulang setup."
        )
    item = items[0] if isinstance(items[0], dict) else {}
    channel_id = str(item.get("id") or "").strip()
    snippet = item.get("snippet") if isinstance(item.get("snippet"), dict) else {}
    title = str((snippet or {}).get("title") or "").strip()
    if not channel_id:
        raise SetupError("Respons channels.list tidak berisi channel id.")
    return {"id": channel_id, "title": title}


def wait_for_callback(
    port: int,
    state: str,
    timeout: float,
) -> tuple[str, str]:
    """Jalankan server loopback sampai satu callback /oauth2callback masuk."""
    result: dict[str, str] = {"code": "", "error": ""}

    class CallbackHandler(BaseHTTPRequestHandler):
        server_version = "YouTubeOAuthSetup/1.0"

        def log_message(self, fmt: str, *args: Any) -> None:  # noqa: A003
            # Jangan log query string: berisi authorization code.
            return

        def _send_page(self, status: int, heading: str, message: str) -> None:
            body = f"""<!doctype html>
<html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(heading)}</title>
<style>
body{{font-family:system-ui,Segoe UI,Arial,sans-serif;background:#0f172a;color:#e2e8f0;
display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}}
.card{{background:#1e293b;border:1px solid #334155;border-radius:16px;padding:32px 36px;
max-width:560px;box-shadow:0 20px 50px rgba(0,0,0,.35)}}
h1{{font-size:22px;margin:0 0 12px}}p{{line-height:1.6;margin:0;color:#cbd5e1}}
</style></head><body><div class="card">
<h1>{html.escape(heading)}</h1><p>{html.escape(message)}</p>
</div></body></html>"""
            encoded = body.encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(encoded)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(encoded)

        def do_GET(self) -> None:  # noqa: N802
            parsed = urllib.parse.urlsplit(self.path)
            if parsed.path != CALLBACK_PATH:
                self._send_page(404, "404", "Halaman tidak ditemukan.")
                return
            if result["code"] or result["error"]:
                self._send_page(
                    200,
                    "Callback sudah diterima",
                    "Proses sebelumnya sudah selesai. Silakan kembali ke terminal.",
                )
                return

            params = urllib.parse.parse_qs(parsed.query, keep_blank_values=True)
            got_state = (params.get("state") or [""])[0]
            if not hmac.compare_digest(got_state, state):
                result["error"] = (
                    "State OAuth tidak cocok. Kemungkinan URL callback sudah kedaluwarsa "
                    "atau bukan berasal dari script ini. Jalankan ulang setup."
                )
                self._send_page(400, "State tidak cocok", result["error"])
                return

            error = (params.get("error") or [""])[0]
            if error:
                description = (params.get("error_description") or [""])[0]
                result["error"] = f"{error}: {description}" if description else error
                self._send_page(400, "Izin ditolak", result["error"])
                return

            code = (params.get("code") or [""])[0].strip()
            if not code:
                result["error"] = "Callback Google tidak berisi authorization code."
                self._send_page(400, "Code tidak ditemukan", result["error"])
                return

            result["code"] = code
            self._send_page(
                200,
                "Authorization code diterima",
                "Tutup tab ini dan kembali ke terminal. Script akan menukar code "
                "menjadi refresh token dan menyimpannya ke .env.local.",
            )

    try:
        server = HTTPServer(("127.0.0.1", port), CallbackHandler)
    except OSError as exc:
        raise SetupError(
            f"Tidak bisa membuka port {port} di 127.0.0.1 ({exc}). "
            "Tutup aplikasi lain yang memakai port itu atau jalankan dengan --port lain."
        ) from None

    deadline = time.monotonic() + max(1.0, timeout)
    try:
        while not result["code"] and not result["error"]:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                break
            server.timeout = min(1.0, remaining)
            server.handle_request()
    finally:
        server.server_close()

    if not result["code"] and not result["error"]:
        result["error"] = (
            f"Waktu menunggu callback habis ({timeout:.0f} detik). Jalankan ulang setup."
        )
    return result["code"], result["error"]


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def _print_cloud_instructions() -> None:
    print("")
    print("Persiapan OAuth Client (sekali saja):")
    print("  1. Buka https://console.cloud.google.com/")
    print("  2. APIs & Services > Library > aktifkan 'YouTube Data API v3'.")
    print("  3. OAuth consent screen: External, tambahkan akun Google kamu sebagai Test user.")
    print("  4. Credentials > Create credentials > OAuth client ID > Desktop app.")
    print("  5. Isi YOUTUBE_CLIENT_ID dan YOUTUBE_CLIENT_SECRET di .env.local,")
    print("     atau jalankan script ini dengan --client-id dan --client-secret.")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Hubungkan akun YouTube ke worker (OAuth2 loopback)."
    )
    parser.add_argument("--client-id", help="OAuth Client ID tipe Desktop app.")
    parser.add_argument("--client-secret", help="OAuth Client secret tipe Desktop app.")
    parser.add_argument(
        "--port",
        type=int,
        default=DEFAULT_PORT,
        help=f"Port loopback callback (default {DEFAULT_PORT}).",
    )
    parser.add_argument(
        "--env-file",
        type=pathlib.Path,
        default=PROJECT_ROOT / ".env.local",
        help="File env yang diperbarui (default: .env.local di root project).",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=DEFAULT_TIMEOUT,
        help=f"Detik menunggu callback (default {DEFAULT_TIMEOUT}).",
    )
    parser.add_argument(
        "--no-browser",
        action="store_true",
        help="Jangan coba membuka browser otomatis; cetak URL saja.",
    )
    args = parser.parse_args(argv)

    env_path = args.env_file.expanduser()
    if not env_path.is_absolute():
        env_path = pathlib.Path.cwd() / env_path
    env_path = env_path.resolve()

    client_id = _find_setting("YOUTUBE_CLIENT_ID", args.client_id, env_path)
    client_secret = _find_setting("YOUTUBE_CLIENT_SECRET", args.client_secret, env_path)

    print("=" * 64)
    print(" Hubungkan Akun YouTube ke Worker Cloud")
    print("=" * 64)
    if not client_id or not client_secret:
        missing = []
        if not client_id:
            missing.append("YOUTUBE_CLIENT_ID")
        if not client_secret:
            missing.append("YOUTUBE_CLIENT_SECRET")
        print(f"[Setup] GAGAL: {', '.join(missing)} belum diisi.")
        _print_cloud_instructions()
        return 1

    redirect_uri = f"http://127.0.0.1:{args.port}{CALLBACK_PATH}"
    state = secrets.token_urlsafe(24)
    auth_url = build_auth_url(client_id, redirect_uri, state)

    print(f"[1/4] OAuth Client : {_mask(client_id)}")
    print(f"[2/4] Buka URL berikut di browser dan setujui akses:")
    print("")
    print(auth_url)
    print("")
    print(f"[3/4] Menunggu callback di {redirect_uri} ...")
    print("      (Ctrl+C untuk membatalkan)")
    if not args.no_browser:
        try:
            opened = webbrowser.open(auth_url)
        except Exception:  # noqa: BLE001
            opened = False
        if not opened:
            print("      Browser tidak terbuka otomatis; salin URL di atas ke browser.")

    try:
        code, error = wait_for_callback(args.port, state, args.timeout)
    except SetupError as exc:
        print(f"[Setup] GAGAL: {exc}")
        return 1
    if error:
        print(f"[Setup] GAGAL: {error}")
        return 1
    if not code:
        print("[Setup] GAGAL: authorization code tidak diterima.")
        return 1

    print("[4/4] Menukar code menjadi refresh token ...")
    try:
        token_data = exchange_code_for_token(
            code, client_id, client_secret, redirect_uri
        )
    except SetupError as exc:
        print(f"[Setup] GAGAL: {exc}")
        return 1

    refresh_token = str(token_data.get("refresh_token") or "").strip()
    access_token = str(token_data.get("access_token") or "").strip()
    if not refresh_token:
        print(
            "[Setup] GAGAL: Google tidak mengembalikan refresh_token. "
            "Cabut akses aplikasi di https://myaccount.google.com/permissions "
            "lalu jalankan ulang setup ini."
        )
        return 1

    channel: dict[str, str] | None = None
    if access_token:
        try:
            channel = fetch_my_channel(access_token)
            account = (
                f"{channel['title']} ({channel['id']})"
                if channel["title"]
                else channel["id"]
            )
            print(f"[Setup] Channel     : {account}")
        except SetupError as exc:
            print(f"[Setup] Peringatan  : channel tidak bisa dicek ({exc})")
            print("[Setup]              Refresh token tetap disimpan; isi YOUTUBE_CHANNEL_ID manual.")
    else:
        print("[Setup] Peringatan  : access_token tidak ada; YOUTUBE_CHANNEL_ID dilewati.")

    updates: dict[str, str] = {"YOUTUBE_REFRESH_TOKEN": refresh_token}
    if channel:
        updates["YOUTUBE_CHANNEL_ID"] = channel["id"]

    # Simpan client id/secret yang benar-benar dipakai lewat argumen supaya
    # publisher lokal memakai OAuth client yang sama dengan refresh token ini.
    if args.client_id:
        updates["YOUTUBE_CLIENT_ID"] = client_id
    if args.client_secret:
        updates["YOUTUBE_CLIENT_SECRET"] = client_secret

    try:
        written = upsert_env_file(env_path, updates)
    except OSError as exc:
        print(f"[Setup] GAGAL menulis {env_path}: {exc}")
        return 1

    print(f"[Setup] File        : {env_path}")
    print(f"[Setup] Keys        : {', '.join(written)}")
    print(f"[Setup] Refresh     : {_mask(refresh_token)} (tidak dicetak penuh)")
    print("")
    print("[Setup] BERHASIL. Verifikasi dengan:")
    print("        python cloud-workers/youtube_publisher.py --check")
    print("")
    print("Untuk GitHub Actions, tambahkan secrets berikut di repo:")
    print("  YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN")
    if channel:
        print("  YOUTUBE_CHANNEL_ID (opsional, untuk validasi channel)")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("\n[Setup] Dibatalkan.")
        raise SystemExit(130)
    except Exception as exc:  # noqa: BLE001 - jangan traceback mentah
        print(f"[Setup] Error tak terduga: {exc}")
        raise SystemExit(1)
