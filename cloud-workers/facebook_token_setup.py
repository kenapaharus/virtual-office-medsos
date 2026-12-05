#!/usr/bin/env python3
"""Exchange a short-lived Facebook user token for a long-lived Page token.

One-time setup (Meta for Developers)
------------------------------------
1. Create an app at https://developers.facebook.com/apps/ (type ``Business``).
   Copy the **App ID** and **App Secret** from *App settings > Basic*.
2. Add the **Facebook Login** product to the app. The OAuth flow must ask for
   these user permissions:
   - ``pages_show_list``
   - ``pages_read_engagement``
   - ``pages_manage_posts``
   - ``read_insights``
3. The Facebook Page must be able to publish Reels (Page is published, Reels
   are available for the Page, and the user is a Page Admin with content/posting
   permission). While the app is in Development mode only App Admins/Testers can
   grant permissions; add the Page owner as a Tester, or request Advanced Access
   through App Review before going live.
4. Generate a **short-lived USER token** in the Graph API Explorer with those
   scopes. Do not use a Page token here: this script needs a user token to call
   ``/me/accounts``.

Usage
-----
Preferred (keeps the token out of shell history)::

    $env:FB_APP_ID = "1234567890"
    $env:FB_APP_SECRET = "..."
    $env:FB_USER_ACCESS_TOKEN = "EAAB..."
    python facebook_token_setup.py

Or pass arguments explicitly::

    python facebook_token_setup.py --app-id ... --app-secret ... \
        --user-token EAAB... --page-id 1234567890

The script:
1. Exchanges the short-lived user token via
   ``GET /oauth/access_token?grant_type=fb_exchange_token`` (long-lived user
   token, normally ~60 days).
2. Reads ``GET /me/accounts`` and selects the Page (matching ``FB_PAGE_ID`` or
   ``--page-id`` when supplied; a single Page is selected automatically).
3. Writes ``FB_PAGE_ID`` and ``FB_PAGE_ACCESS_TOKEN`` to ``.env.local`` while
   preserving every other line. Page tokens derived from a long-lived user
   token are long-lived until the user revokes access, changes their password,
   or loses the Page role.

Security: ``.env.local`` is gitignored. This script never prints a full token,
only a masked preview. Never commit the file or paste tokens into chat. For
GitHub Actions, copy the two values into repository Secrets named
``FB_PAGE_ID`` and ``FB_PAGE_ACCESS_TOKEN``.
"""

from __future__ import annotations

import argparse
import os
import pathlib
import re
import sys
import tempfile
import urllib.parse
from collections.abc import Mapping, Sequence
from typing import Any, Optional

import httpx

GRAPH_VERSION = "v21.0"
GRAPH_BASE = f"https://graph.facebook.com/{GRAPH_VERSION}"
DEFAULT_ENV_FILE = pathlib.Path(__file__).resolve().parent.parent / ".env.local"
DEFAULT_TIMEOUT_SECONDS = 30.0

REQUIRED_PERMISSIONS = (
    "pages_show_list",
    "pages_read_engagement",
    "pages_manage_posts",
    "read_insights",
)

PLACEHOLDER_TOKENS = (
    "your-project",
    "your-service-role",
    "your-anon",
    "your-",
    "your_",
    "changeme",
    "placeholder",
    "<",
)

_ENV_KEY_RE = re.compile(r"^(\s*(?:export\s+)?)([A-Za-z_][A-Za-z0-9_]*)\s*=")
_ENV_KEY_VALID_RE = re.compile(r"^[A-Z_][A-Z0-9_]*$")

_DOTENV_LOADED = False


class TokenSetupError(RuntimeError):
    """Expected configuration, Meta API, or env-file failure."""


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------


def load_dotenv_fallback() -> None:
    """Load ``.env.local`` / ``.env`` for local runs; process env always wins."""
    global _DOTENV_LOADED
    if _DOTENV_LOADED:
        return
    _DOTENV_LOADED = True

    project_root = pathlib.Path(__file__).resolve().parent.parent
    for filename in (".env.local", ".env"):
        env_path = project_root / filename
        if not env_path.is_file():
            continue
        try:
            raw_lines = env_path.read_text(encoding="utf-8").splitlines()
        except OSError:
            continue

        for raw_line in raw_lines:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            if line.startswith("export "):
                line = line[len("export ") :].lstrip()
            key, _, value = line.partition("=")
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value


def _is_usable(value: str) -> bool:
    cleaned = str(value or "").strip()
    if not cleaned:
        return False
    lowered = cleaned.lower()
    return not any(token in lowered for token in PLACEHOLDER_TOKENS)


def _mask(value: str) -> str:
    """Mask a secret for terminal output. The full value is never returned."""
    cleaned = str(value or "")
    if not cleaned:
        return "(kosong)"
    if len(cleaned) <= 10:
        return "*" * len(cleaned)
    return f"{cleaned[:4]}…{cleaned[-4:]} (len={len(cleaned)})"


def _sanitize(text: object, secrets: Sequence[str]) -> str:
    cleaned = str(text or "")
    for secret in secrets:
        if not secret:
            continue
        cleaned = cleaned.replace(secret, _mask(secret))
        encoded = urllib.parse.quote(secret, safe="")
        if encoded and encoded != secret:
            cleaned = cleaned.replace(encoded, _mask(secret))
    return cleaned


# ---------------------------------------------------------------------------
# Graph API calls
# ---------------------------------------------------------------------------


def _graph_error_message(response: httpx.Response, secrets: Sequence[str]) -> str:
    detail = f"HTTP {response.status_code}"
    message = ""

    try:
        payload = response.json()
    except ValueError:
        payload = None

    if isinstance(payload, dict):
        api_error = payload.get("error")
        if isinstance(api_error, dict):
            message = str(api_error.get("error_user_msg") or api_error.get("message") or "").strip()
            code = api_error.get("code")
            subcode = api_error.get("error_subcode")
            if code not in (None, "", 0):
                message = f"{message} (code {code}{f'/{subcode}' if subcode not in (None, '') else ''})".strip()
        elif api_error:
            message = str(api_error).strip()

    if not message:
        body = response.text.strip()
        if body:
            message = body[:300]

    if message:
        detail = f"{detail}: {message}"
    return _sanitize(detail, secrets)


def _graph_get_json(
    client: httpx.Client,
    path: str,
    *,
    params: Mapping[str, str],
    secrets: Sequence[str],
) -> dict[str, Any]:
    url = path if path.startswith("https://") else f"{GRAPH_BASE}{path}"
    try:
        response = client.get(url, params=dict(params))
    except httpx.HTTPError as exc:
        raise TokenSetupError(
            f"Gagal menghubungi Meta Graph API: {type(exc).__name__}: {_sanitize(exc, secrets)}"
        ) from exc

    if response.status_code >= 400:
        raise TokenSetupError(_graph_error_message(response, secrets))

    try:
        payload = response.json()
    except ValueError as exc:
        raise TokenSetupError(f"Respons Meta bukan JSON (HTTP {response.status_code}).") from exc

    if not isinstance(payload, dict):
        raise TokenSetupError("Respons Meta bukan objek JSON yang valid.")

    api_error = payload.get("error")
    if isinstance(api_error, dict) or api_error:
        message = ""
        if isinstance(api_error, dict):
            message = str(api_error.get("error_user_msg") or api_error.get("message") or "").strip()
        message = message or str(api_error)
        raise TokenSetupError(f"Meta menolak permintaan: {_sanitize(message, secrets)}")

    return payload


def exchange_short_lived_token(
    app_id: str,
    app_secret: str,
    short_lived_token: str,
    *,
    client: Optional[httpx.Client] = None,
    timeout: float = DEFAULT_TIMEOUT_SECONDS,
) -> str:
    """Exchange a short-lived user token for a long-lived user token (~60 days)."""
    if not (app_id.strip() and app_secret.strip() and short_lived_token.strip()):
        raise TokenSetupError("FB_APP_ID, FB_APP_SECRET, dan user token wajib diisi.")

    owns_client = client is None
    http = client or httpx.Client(timeout=timeout)
    try:
        payload = _graph_get_json(
            http,
            "/oauth/access_token",
            params={
                "grant_type": "fb_exchange_token",
                "client_id": app_id.strip(),
                "client_secret": app_secret.strip(),
                "fb_exchange_token": short_lived_token.strip(),
            },
            secrets=(app_secret, short_lived_token),
        )
    finally:
        if owns_client:
            http.close()

    long_lived = str(payload.get("access_token") or "").strip()
    if not long_lived:
        raise TokenSetupError("Meta tidak mengembalikan long-lived access_token.")
    return long_lived


def fetch_pages(
    long_lived_user_token: str,
    *,
    client: Optional[httpx.Client] = None,
    timeout: float = DEFAULT_TIMEOUT_SECONDS,
) -> list[dict[str, Any]]:
    """Read Pages (id, name, access_token) from ``/me/accounts``."""
    if not long_lived_user_token.strip():
        raise TokenSetupError("Long-lived user token kosong.")

    owns_client = client is None
    http = client or httpx.Client(timeout=timeout)
    try:
        payload = _graph_get_json(
            http,
            "/me/accounts",
            params={
                "fields": "id,name,access_token",
                "limit": "100",
                "access_token": long_lived_user_token.strip(),
            },
            secrets=(long_lived_user_token,),
        )
    finally:
        if owns_client:
            http.close()

    raw_pages = payload.get("data")
    if not isinstance(raw_pages, list):
        raise TokenSetupError(
            "Respons /me/accounts tidak berisi daftar Page. "
            "Pastikan izin pages_show_list disetujui dan akun punya akses Page."
        )
    return [page for page in raw_pages if isinstance(page, dict)]


def fetch_page_access_token(
    page_id: str,
    long_lived_user_token: str,
    *,
    client: Optional[httpx.Client] = None,
    timeout: float = DEFAULT_TIMEOUT_SECONDS,
) -> dict[str, Any]:
    """Fallback: ask ``GET /{page_id}?fields=access_token`` for a Page token."""
    owns_client = client is None
    http = client or httpx.Client(timeout=timeout)
    try:
        return _graph_get_json(
            http,
            f"/{urllib.parse.quote(page_id, safe='')}",
            params={
                "fields": "id,name,access_token",
                "access_token": long_lived_user_token.strip(),
            },
            secrets=(long_lived_user_token,),
        )
    finally:
        if owns_client:
            http.close()


def select_page(pages: Sequence[Mapping[str, Any]], page_id: str = "") -> Mapping[str, Any]:
    """Select the requested Page, or the only Page on the account."""
    if not pages:
        raise TokenSetupError(
            "Tidak ada Facebook Page yang bisa diakses. Pastikan akun adalah Admin Page "
            "dan izin pages_show_list disetujui."
        )

    wanted = str(page_id or "").strip()
    if wanted:
        for page in pages:
            if str(page.get("id") or "").strip() == wanted:
                return page
        available = ", ".join(
            f"{str(page.get('name') or '(tanpa nama)')} ({page.get('id')})" for page in pages
        )
        raise TokenSetupError(
            f"FB_PAGE_ID={wanted} tidak ditemukan di /me/accounts. Pilihan: {available}"
        )

    if len(pages) == 1:
        return pages[0]

    available = ", ".join(
        f"{str(page.get('name') or '(tanpa nama)')} ({page.get('id')})" for page in pages
    )
    raise TokenSetupError(
        "Akun punya beberapa Page. Jalankan ulang dengan --page-id (atau isi FB_PAGE_ID). "
        f"Pilihan: {available}"
    )


# ---------------------------------------------------------------------------
# .env.local writer
# ---------------------------------------------------------------------------


def _format_env_value(value: str) -> str:
    """Keep tokens on one line; quote only when whitespace would break parsing."""
    cleaned = str(value or "").strip()
    if "\r" in cleaned or "\n" in cleaned:
        raise TokenSetupError("Nilai env tidak boleh mengandung baris baru.")
    if not cleaned:
        return '""'
    if any(ch.isspace() for ch in cleaned) or cleaned.startswith(("'", '"', "#")):
        escaped = cleaned.replace("\\", "\\\\").replace('"', '\\"')
        return f'"{escaped}"'
    return cleaned


def upsert_env_values(env_path: pathlib.Path | str, values: Mapping[str, str]) -> pathlib.Path:
    """Update keys in an env file atomically, preserving every unrelated line.

    Existing occurrences of the target keys are rewritten; duplicates receive
    the same fresh value. Missing keys are appended. Comments, blank lines and
    all other variables are left untouched.
    """
    path = pathlib.Path(env_path).expanduser()
    clean_values: dict[str, str] = {}
    for key, value in values.items():
        if not _ENV_KEY_VALID_RE.fullmatch(key):
            raise TokenSetupError(f"Nama env tidak valid: {key!r}")
        clean_values[key] = _format_env_value(value)

    try:
        if path.is_file():
            with path.open("r", encoding="utf-8", newline="") as handle:
                original = handle.read()
        else:
            original = ""
    except OSError as exc:
        raise TokenSetupError(f"Tidak bisa membaca env file {path}: {exc}") from exc

    newline = "\r\n" if "\r\n" in original else "\n"
    output_lines: list[str] = []
    seen: set[str] = set()

    for line in original.splitlines():
        match = _ENV_KEY_RE.match(line)
        if match and match.group(2) in clean_values:
            key = match.group(2)
            prefix = match.group(1)
            output_lines.append(f"{prefix}{key}={clean_values[key]}")
            seen.add(key)
        else:
            output_lines.append(line)

    for key, value in clean_values.items():
        if key not in seen:
            output_lines.append(f"{key}={value}")

    content = newline.join(output_lines)
    if content:
        content += newline

    path.parent.mkdir(parents=True, exist_ok=True)
    temp_name = ""
    try:
        file_descriptor, temp_name = tempfile.mkstemp(
            prefix=f"{path.name}.",
            suffix=".tmp",
            dir=str(path.parent),
        )
        with os.fdopen(file_descriptor, "w", encoding="utf-8", newline="") as handle:
            handle.write(content)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temp_name, path)
        temp_name = ""
    except OSError as exc:
        raise TokenSetupError(f"Tidak bisa menulis env file {path}: {exc}") from exc
    finally:
        if temp_name:
            try:
                os.unlink(temp_name)
            except OSError:
                pass

    try:
        os.chmod(path, 0o600)
    except OSError:
        pass
    return path


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def parse_args(argv: Optional[list[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Tukar short-lived Facebook user token menjadi long-lived Page token, "
            "lalu simpan FB_PAGE_ID + FB_PAGE_ACCESS_TOKEN ke .env.local."
        ),
        epilog=(
            "Setup: buat app di developers.facebook.com, tambahkan produk Facebook Login, "
            "minta izin pages_show_list + pages_read_engagement + pages_manage_posts + "
            "read_insights. Page harus bisa publish Reels. Token Page yang berasal dari "
            "user token long-lived tetap long-lived sampai akses dicabut. Token hanya "
            "ditampilkan dalam bentuk masked."
        ),
    )
    parser.add_argument("--app-id", help="Facebook App ID (atau env FB_APP_ID).")
    parser.add_argument("--app-secret", help="Facebook App Secret (atau env FB_APP_SECRET).")
    parser.add_argument(
        "--user-token",
        "--short-lived-token",
        "--short-lived-user-token",
        dest="user_token",
        help="Short-lived USER access token (atau env FB_USER_ACCESS_TOKEN).",
    )
    parser.add_argument(
        "short_lived_token",
        nargs="?",
        help="Opsional: short-lived USER token sebagai argumen posisional.",
    )
    parser.add_argument(
        "--page-id",
        help="ID Page yang dipilih bila akun punya beberapa Page (atau env FB_PAGE_ID).",
    )
    parser.add_argument(
        "--env-file",
        default=str(DEFAULT_ENV_FILE),
        help="File tujuan (default: .env.local di root proyek).",
    )
    parser.add_argument(
        "--no-write",
        action="store_true",
        help="Tunjukkan hasil tanpa mengubah .env.local.",
    )
    return parser.parse_args(argv)


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    load_dotenv_fallback()

    app_id = (args.app_id or os.getenv("FB_APP_ID") or "").strip()
    app_secret = (args.app_secret or os.getenv("FB_APP_SECRET") or "").strip()
    user_token = (
        args.user_token
        or args.short_lived_token
        or os.getenv("FB_USER_ACCESS_TOKEN")
        or os.getenv("FB_SHORT_LIVED_USER_TOKEN")
        or os.getenv("FB_SHORT_LIVED_TOKEN")
        or os.getenv("FB_USER_TOKEN")
        or ""
    ).strip()
    raw_page_id = (args.page_id or os.getenv("FB_PAGE_ID") or "").strip()
    wanted_page_id = raw_page_id if _is_usable(raw_page_id) else ""

    missing: list[str] = []
    if not _is_usable(app_id):
        missing.append("FB_APP_ID")
    if not _is_usable(app_secret):
        missing.append("FB_APP_SECRET")
    if not _is_usable(user_token):
        missing.append("FB_USER_ACCESS_TOKEN")

    if missing:
        print(
            "[Facebook Token] GAGAL: input belum lengkap: " + ", ".join(missing),
            file=sys.stderr,
        )
        print(
            "  Isi lewat env FB_APP_ID / FB_APP_SECRET / FB_USER_ACCESS_TOKEN, "
            "atau argumen --app-id / --app-secret / --user-token.",
            file=sys.stderr,
        )
        print(
            "  Short-lived USER token dibuat di Graph API Explorer dengan scope: "
            + ", ".join(REQUIRED_PERMISSIONS)
            + ".",
            file=sys.stderr,
        )
        return 1

    secrets: list[str] = [app_secret, user_token]

    try:
        with httpx.Client(timeout=DEFAULT_TIMEOUT_SECONDS) as client:
            print("[1/3] Menukar short-lived user token -> long-lived user token...")
            long_lived_token = exchange_short_lived_token(
                app_id,
                app_secret,
                user_token,
                client=client,
            )
            secrets.append(long_lived_token)
            print("      OK. Long-lived user token diterima (tidak ditampilkan).")

            print("[2/3] Mengambil daftar Facebook Page dari /me/accounts...")
            pages = fetch_pages(long_lived_token, client=client)
            page = select_page(pages, wanted_page_id)

            page_id = str(page.get("id") or "").strip()
            page_name = str(page.get("name") or "").strip()
            page_token = str(page.get("access_token") or "").strip()
            if not page_id:
                raise TokenSetupError("Page terpilih tidak memiliki id.")

            if not page_token:
                print("      Page token tidak ada di /me/accounts; mencoba GET /{page_id}...")
                detail = fetch_page_access_token(page_id, long_lived_token, client=client)
                page_token = str(detail.get("access_token") or "").strip()
                page_name = page_name or str(detail.get("name") or "").strip()

            if not page_token:
                raise TokenSetupError(
                    "Page token tidak tersedia. Pastikan user adalah Admin Page, aplikasi punya "
                    "izin pages_show_list + pages_read_engagement + pages_manage_posts + "
                    "read_insights, dan Page mendukung Reels."
                )
            secrets.append(page_token)

            print("[3/3] Menyimpan kredensial Page...")
            env_path = pathlib.Path(args.env_file).expanduser()
            if args.no_write:
                print("      --no-write aktif: .env.local tidak diubah.")
            else:
                upsert_env_values(
                    env_path,
                    {
                        "FB_PAGE_ID": page_id,
                        "FB_PAGE_ACCESS_TOKEN": page_token,
                    },
                )
                print(f"      Tersimpan di: {env_path}")

        print("")
        print(f"Page       : {page_name or '(tanpa nama)'} (ID: {page_id})")
        print(f"FB_PAGE_ID : {page_id}")
        print(f"Token      : {_mask(page_token)}")
        print("")
        print("Verifikasi live : python facebook_publisher.py --check")
        print("GitHub Actions  : salin nilai ke Secrets FB_PAGE_ID & FB_PAGE_ACCESS_TOKEN.")
        print("Jangan commit .env.local atau membagikan token ini.")
        return 0
    except TokenSetupError as exc:
        print(f"[Facebook Token] GAGAL: {_sanitize(exc, secrets)}", file=sys.stderr)
        return 1
    except httpx.HTTPError as exc:
        print(
            "[Facebook Token] GAGAL jaringan: "
            f"{type(exc).__name__}: {_sanitize(exc, secrets)}",
            file=sys.stderr,
        )
        return 1
    except OSError as exc:
        print(f"[Facebook Token] GAGAL file I/O: {exc}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        print("\n[Facebook Token] Dibatalkan.", file=sys.stderr)
        return 130
    except Exception as exc:  # noqa: BLE001 - CLI should fail cleanly, never dump secrets
        print(
            "[Facebook Token] GAGAL tak terduga: "
            f"{type(exc).__name__}: {_sanitize(exc, secrets)}",
            file=sys.stderr,
        )
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
