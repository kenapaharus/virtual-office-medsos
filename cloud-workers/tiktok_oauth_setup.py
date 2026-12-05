#!/usr/bin/env python3
"""Setup OAuth v2 TikTok untuk Content Posting API (sekali jalan, lokal).

Langkah di https://developers.tiktok.com:
1. Login dengan akun TikTok, buka **Manage apps -> Connect an app**.
2. Tambahkan produk **Login Kit** dan **Content Posting API**, aktifkan scope
   ``user.info.basic``, ``video.upload``, ``video.publish``.
3. Daftarkan redirect URI persis: ``http://127.0.0.1:8766/callback``
   (harus sama karakter-per-karakter dengan yang dipakai script ini).
4. Isi ``TIKTOK_CLIENT_KEY`` dan ``TIKTOK_CLIENT_SECRET`` di ``.env.local``
   (atau environment), lalu jalankan:

   ``python cloud-workers/tiktok_oauth_setup.py``

Browser akan terbuka; setelah authorize, script menangkap ``code`` di server
loopback 127.0.0.1:8766, menukarnya ke
``https://open.tiktokapis.com/v2/oauth/token/``, lalu menyimpan
``TIKTOK_ACCESS_TOKEN``, ``TIKTOK_REFRESH_TOKEN``, dan ``TIKTOK_OPEN_ID`` ke
``.env.local`` tanpa menghapus baris lain. Token lengkap tidak pernah
dicetak ke terminal.

PENTING:
- Direct public posting (``DIRECT_PUBLIC`` dengan ``PUBLIC_TO_EVERYONE``)
  hanya berfungsi setelah app lolos audit/review TikTok. Sebelum audit,
  gunakan ``TIKTOK_POST_MODE=INBOX_DRAFT`` atau ``TIKTOK_PRIVACY_LEVEL=SELF_ONLY``.
- Access token TikTok berumur pendek (umumnya 24 jam). Simpan refresh token;
  jalankan ulang script ini atau refresh sesuai dokumentasi TikTok bila token
  kedaluwarsa.
- Jangan commit ``.env.local``. Untuk GitHub Actions, salin nilainya ke
  repository Secrets.
"""

from __future__ import annotations

import argparse
import getpass
import hmac
import html
import http.server
import json
import os
import pathlib
import secrets
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from typing import Any, Optional

CLIENT_KEY_ENV = "TIKTOK_CLIENT_KEY"
CLIENT_SECRET_ENV = "TIKTOK_CLIENT_SECRET"
AUTHORIZE_URL = "https://www.tiktok.com/v2/auth/authorize/"
TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/"
USER_INFO_URL = "https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name"
SCOPES = "user.info.basic,video.upload,video.publish"

CALLBACK_HOST = "127.0.0.1"
CALLBACK_PORT = 8766
CALLBACK_PATH = "/callback"
REDIRECT_URI = f"http://{CALLBACK_HOST}:{CALLBACK_PORT}{CALLBACK_PATH}"

PROJECT_ROOT = pathlib.Path(__file__).resolve().parent.parent
ENV_PATH = PROJECT_ROOT / ".env.local"
USER_AGENT = "virtual-office-medsos-tiktok-oauth/1.0"


def read_env_file(path: pathlib.Path) -> dict[str, str]:
    """Baca pasangan KEY=VALUE dari file env tanpa mengubah file."""
    values: dict[str, str] = {}
    if not path.is_file():
        return values
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except (OSError, UnicodeError):
        return values
    for raw_line in lines:
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        key, _, value = line.partition("=")
        key = key.strip()
        if not key:
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        values[key] = value
    return values


def upsert_env_values(path: pathlib.Path, values: dict[str, str]) -> None:
    """Tulis/ubah KEY di file env, pertahankan semua baris lain.

    Baris komentar, variabel lain, dan urutan file dipertahankan. File ditulis
    lewat file sementara lalu ``os.replace`` agar tidak korup bila gagal.
    """
    path = pathlib.Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = path.read_text(encoding="utf-8") if path.is_file() else ""
    newline = "\r\n" if "\r\n" in raw else "\n"
    lines = raw.splitlines()

    seen: set[str] = set()
    output: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in line:
            output.append(line)
            continue
        candidate = line
        prefix = ""
        if candidate.lstrip().startswith("export "):
            prefix = "export "
            candidate = candidate.lstrip()[7:].lstrip()
        key = candidate.partition("=")[0].strip()
        if key in values:
            output.append(f"{prefix}{key}={values[key]}")
            seen.add(key)
        else:
            output.append(line)

    missing = [key for key in values if key not in seen]
    if missing:
        if output and output[-1].strip():
            output.append("")
        output.append("# === TIKTOK OAUTH (ditulis otomatis oleh tiktok_oauth_setup.py) ===")
        for key in missing:
            output.append(f"{key}={values[key]}")

    text = newline.join(output)
    if not text.endswith(newline):
        text += newline

    temp_path = path.with_name(path.name + ".tmp")
    with open(temp_path, "w", encoding="utf-8", newline="") as file_handle:
        file_handle.write(text)
    os.replace(temp_path, path)
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def build_authorize_url(client_key: str, state: str) -> str:
    """Bangun URL authorize OAuth v2 dengan scope dan redirect URI yang benar."""
    params = {
        "client_key": client_key,
        "response_type": "code",
        "scope": SCOPES,
        "redirect_uri": REDIRECT_URI,
        "state": state,
    }
    query = urllib.parse.urlencode(
        params, safe=",", quote_via=urllib.parse.quote
    )
    return f"{AUTHORIZE_URL}?{query}"


def _redact(text: Any, *secrets: str) -> str:
    result = str(text)
    for secret in secrets:
        if secret:
            result = result.replace(secret, "***")
    return result


def _request(
    method: str,
    url: str,
    *,
    headers: dict[str, str],
    data: Optional[bytes],
    timeout: float,
) -> tuple[int, bytes, str]:
    request = urllib.request.Request(
        url, data=data, headers=headers, method=method
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return int(getattr(response, "status", 200)), response.read(), ""
    except urllib.error.HTTPError as exc:
        try:
            body = exc.read()
        except Exception:
            body = b""
        return int(exc.code), body, ""
    except Exception as exc:
        return 0, b"", f"{type(exc).__name__}: {exc}"


def exchange_code(
    code: str, client_key: str, client_secret: str
) -> tuple[Optional[dict[str, Any]], str]:
    """Tukar authorization code menjadi access/refresh token."""
    form = urllib.parse.urlencode(
        {
            "client_key": client_key,
            "client_secret": client_secret,
            "code": code,
            "grant_type": "authorization_code",
            "redirect_uri": REDIRECT_URI,
        }
    ).encode("utf-8")
    status, raw, network_error = _request(
        "POST",
        TOKEN_URL,
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
            "User-Agent": USER_AGENT,
        },
        data=form,
        timeout=30.0,
    )
    if network_error:
        return None, _redact(f"network error: {network_error}", client_secret, code)

    text = raw.decode("utf-8", errors="replace") if raw else ""
    try:
        payload: Any = json.loads(text) if text.strip() else {}
    except ValueError:
        payload = None
    if not isinstance(payload, dict):
        snippet = _redact(text[:300], client_secret, code).strip()
        return None, f"HTTP {status}: respons token bukan JSON: {snippet}"

    error_code = str(payload.get("error") or "").strip()
    error_description = str(payload.get("error_description") or "").strip()
    log_id = str(payload.get("log_id") or "").strip()
    if status >= 400 or error_code:
        base = f"TikTok OAuth error {error_code or status}"
        if error_description:
            base += f": {error_description}"
        if log_id:
            base += f" (log_id={log_id})"
        return None, _redact(base, client_secret, code)

    access_token = str(payload.get("access_token") or "").strip()
    if not access_token:
        return None, "respons token TikTok tidak berisi access_token."
    return payload, ""


def verify_account(access_token: str) -> tuple[str, str]:
    """Ambil display_name/open_id untuk konfirmasi akun. Tidak mencetak token."""
    status, raw, network_error = _request(
        "GET",
        USER_INFO_URL,
        headers={
            "Authorization": f"Bearer {access_token}",
            "Accept": "application/json",
            "User-Agent": USER_AGENT,
        },
        data=None,
        timeout=20.0,
    )
    if network_error:
        return "", _redact(f"network error: {network_error}", access_token)
    text = raw.decode("utf-8", errors="replace") if raw else ""
    try:
        payload: Any = json.loads(text) if text.strip() else {}
    except ValueError:
        payload = None
    if not isinstance(payload, dict):
        return "", f"HTTP {status}: respons user/info bukan JSON."
    error_obj = payload.get("error")
    if not isinstance(error_obj, dict):
        error_obj = {}
    error_code = str(error_obj.get("code") or "").strip()
    if status >= 400 or (error_code and error_code.lower() != "ok"):
        message = str(error_obj.get("message") or "").strip()
        base = f"TikTok API error {error_code or status}"
        if message:
            base += f": {message}"
        return "", _redact(base, access_token)
    data = payload.get("data") or {}
    user = data.get("user") if isinstance(data, dict) else None
    if not isinstance(user, dict):
        user = data if isinstance(data, dict) else {}
    account = str(user.get("display_name") or user.get("open_id") or "").strip()
    return account, ""


class _OAuthServer(http.server.HTTPServer):
    allow_reuse_address = True

    def __init__(
        self,
        server_address: tuple[str, int],
        handler_class: type[http.server.BaseHTTPRequestHandler],
        expected_state: str,
    ) -> None:
        super().__init__(server_address, handler_class)
        self.expected_state = expected_state
        self.callback: Optional[dict[str, str]] = None


class _OAuthCallbackHandler(http.server.BaseHTTPRequestHandler):
    server: _OAuthServer

    def do_GET(self) -> None:  # noqa: N802 (nama method HTTP)
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != CALLBACK_PATH:
            self._respond(404, "Halaman tidak ditemukan.")
            return

        query = urllib.parse.parse_qs(parsed.query, keep_blank_values=True)

        def first(name: str) -> str:
            return (query.get(name) or [""])[0]

        error = first("error")
        if error:
            description = first("error_description") or "OAuth ditolak pengguna."
            self.server.callback = {
                "error": f"{error}: {description}",
            }
            self._respond(
                400,
                "Otorisasi TikTok gagal. Silakan kembali ke terminal.",
            )
            return

        code = first("code")
        state = first("state")
        if not code:
            self._respond(400, "Callback tidak berisi authorization code.")
            return
        try:
            state_matches = hmac.compare_digest(
                state, self.server.expected_state
            )
        except TypeError:
            state_matches = False
        if not state_matches:
            # Jangan hentikan flow karena request asing; tunggu callback valid.
            self._respond(400, "State OAuth tidak cocok. Permintaan diabaikan.")
            return

        self.server.callback = {"code": code}
        self._respond(
            200,
            "Otorisasi TikTok berhasil. Tutup tab ini dan kembali ke terminal.",
        )

    def _respond(self, status: int, message: str) -> None:
        body = (
            "<!doctype html><html lang=\"id\"><head><meta charset=\"utf-8\">"
            "<title>TikTok OAuth</title></head><body style=\"font-family:sans-serif;"
            "max-width:42rem;margin:4rem auto;padding:0 1rem\">"
            f"<h1>TikTok OAuth</h1><p>{html.escape(message)}</p>"
            "</body></html>"
        ).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        """Matikan log HTTP default agar terminal tetap bersih."""
        return


def wait_for_callback(
    server: _OAuthServer, timeout_seconds: float
) -> Optional[dict[str, str]]:
    deadline = time.monotonic() + max(0.0, timeout_seconds)
    server.timeout = 1.0
    while server.callback is None and time.monotonic() < deadline:
        server.handle_request()
    return server.callback


def _resolve_client_credentials(
    env_values: dict[str, str],
) -> tuple[str, str, str]:
    client_key = (
        os.getenv(CLIENT_KEY_ENV, "").strip()
        or str(env_values.get(CLIENT_KEY_ENV, "")).strip()
    )
    client_secret = (
        os.getenv(CLIENT_SECRET_ENV, "").strip()
        or str(env_values.get(CLIENT_SECRET_ENV, "")).strip()
    )
    error = ""

    if not client_key:
        if sys.stdin.isatty():
            try:
                client_key = input(f"{CLIENT_KEY_ENV}: ").strip()
            except (EOFError, KeyboardInterrupt):
                client_key = ""
        if not client_key:
            error = f"{CLIENT_KEY_ENV} belum diisi."
    if not client_secret:
        if sys.stdin.isatty():
            try:
                client_secret = getpass.getpass(f"{CLIENT_SECRET_ENV}: ").strip()
            except (EOFError, KeyboardInterrupt):
                client_secret = ""
        if not client_secret and not error:
            error = f"{CLIENT_SECRET_ENV} belum diisi."
    return client_key, client_secret, error


def _configure_stdio() -> None:
    """Cegah UnicodeEncodeError saat nama akun berisi non-ASCII di Windows."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


def parse_args(argv: Optional[list[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Setup OAuth v2 TikTok Content Posting API (local loopback)."
    )
    parser.add_argument(
        "--no-browser",
        action="store_true",
        help="Jangan buka browser otomatis; URL tetap dicetak.",
    )
    parser.add_argument(
        "--timeout",
        type=float,
        default=300.0,
        help="Detik menunggu callback (default: 300).",
    )
    parser.add_argument(
        "--env-file",
        default=str(ENV_PATH),
        help="Path file env tujuan (default: .env.local di root proyek).",
    )
    return parser.parse_args(argv)


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    _configure_stdio()
    env_path = pathlib.Path(args.env_file).expanduser()

    env_values = read_env_file(env_path)
    client_key, client_secret, credential_error = _resolve_client_credentials(
        env_values
    )
    if credential_error or not client_key or not client_secret:
        print(f"[TikTok OAuth] GAGAL - {credential_error or 'kredensial kosong.'}")
        print(
            f"[TikTok OAuth] Isi {CLIENT_KEY_ENV} dan {CLIENT_SECRET_ENV} di "
            f"{env_path} (jangan commit file ini)."
        )
        return 1

    state = secrets.token_urlsafe(32)
    authorize_url = build_authorize_url(client_key, state)

    print("=== TIKTOK OAUTH V2 SETUP ===")
    print(f"Redirect URI : {REDIRECT_URI}")
    print(f"Scope        : {SCOPES}")
    print(f"Env target   : {env_path}")
    print(
        "Pastikan redirect URI di developers.tiktok.com sama persis, lalu "
        "authorize dengan akun TikTok yang ingin dipakai."
    )

    try:
        server = _OAuthServer(
            (CALLBACK_HOST, CALLBACK_PORT), _OAuthCallbackHandler, state
        )
    except OSError as exc:
        print(
            f"[TikTok OAuth] GAGAL bind {CALLBACK_HOST}:{CALLBACK_PORT} - {exc}. "
            "Tutup proses lain yang memakai port 8766 lalu coba lagi."
        )
        return 1

    try:
        if not args.no_browser:
            try:
                webbrowser.open(authorize_url)
            except Exception:
                pass
        print("Buka URL ini bila browser tidak terbuka otomatis:")
        print(authorize_url)
        print(f"Menunggu callback di {REDIRECT_URI} ...")
        callback = wait_for_callback(server, args.timeout)
    finally:
        server.server_close()

    if callback is None:
        print(
            f"[TikTok OAuth] GAGAL - tidak ada callback dalam "
            f"{args.timeout:.0f} detik. Jalankan ulang script."
        )
        return 1
    if callback.get("error"):
        print(f"[TikTok OAuth] GAGAL - {callback['error']}")
        return 1

    code = str(callback.get("code") or "").strip()
    if not code:
        print("[TikTok OAuth] GAGAL - callback tidak berisi code.")
        return 1

    print("[TikTok OAuth] Code diterima. Menukar ke token endpoint ...")
    token_payload, token_error = exchange_code(code, client_key, client_secret)
    if token_error or token_payload is None:
        print(f"[TikTok OAuth] GAGAL tukar code: {token_error}")
        return 1

    access_token = str(token_payload.get("access_token") or "").strip()
    refresh_token = str(token_payload.get("refresh_token") or "").strip()
    open_id = str(token_payload.get("open_id") or "").strip()
    expires_in = token_payload.get("expires_in")

    account, verify_error = verify_account(access_token)
    if account:
        print(f"[TikTok OAuth] Akun terverifikasi: {account}")
    else:
        print(
            "[TikTok OAuth] Token didapat, tetapi verifikasi user/info gagal: "
            f"{verify_error}"
        )

    values = {"TIKTOK_ACCESS_TOKEN": access_token}
    if refresh_token:
        values["TIKTOK_REFRESH_TOKEN"] = refresh_token
    if open_id:
        values["TIKTOK_OPEN_ID"] = open_id
    try:
        upsert_env_values(env_path, values)
    except (OSError, UnicodeError) as exc:
        print(f"[TikTok OAuth] GAGAL menulis {env_path}: {exc}")
        return 1

    print(f"[TikTok OAuth] Token tersimpan di {env_path} (baris lain tidak dihapus).")
    if not refresh_token:
        print(
            "[TikTok OAuth] Peringatan: respons tidak berisi refresh_token; "
            "nilai lama di file env tidak diubah."
        )
    if expires_in:
        try:
            print(f"[TikTok OAuth] Access token berlaku ~{int(expires_in)} detik.")
        except (TypeError, ValueError):
            pass
    print("[TikTok OAuth] Token lengkap tidak dicetak ke terminal.")
    print(
        "[TikTok OAuth] Untuk GitHub Actions, salin TIKTOK_ACCESS_TOKEN, "
        "TIKTOK_REFRESH_TOKEN, TIKTOK_OPEN_ID, TIKTOK_CLIENT_KEY, dan "
        "TIKTOK_CLIENT_SECRET ke repository Secrets."
    )
    print("[TikTok OAuth] Uji: python cloud-workers/tiktok_publisher.py --check")
    print(
        "[TikTok OAuth] Catatan: DIRECT_PUBLIC/PUBLIC_TO_EVERYONE butuh audit app. "
        "Sebelum audit gunakan TIKTOK_POST_MODE=INBOX_DRAFT atau "
        "TIKTOK_PRIVACY_LEVEL=SELF_ONLY."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
