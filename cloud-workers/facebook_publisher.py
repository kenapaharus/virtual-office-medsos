#!/usr/bin/env python3
"""Facebook Page Reels publisher for the Virtual Office cloud workers.

Implements the Meta Graph API v21.0 Reels flow in three phases:

1. ``POST /{page_id}/video_reels`` with ``upload_phase=start``
   -> ``video_id`` + ``upload_url``.
2. Binary ``POST`` to ``upload_url`` (host ``rupload.facebook.com``) with
   ``Authorization: OAuth {page_token}``, ``offset: 0`` and ``file_size: N``.
3. ``POST /{page_id}/video_reels`` with ``upload_phase=finish``,
   ``video_id`` and ``video_state`` (``PUBLISHED``/``DRAFT``/``SCHEDULED``).

Public contract consumed by ``publish_and_sync.py`` / ``publish_now.py`` /
``platform_doctor.py``::

    PLATFORM = "facebook"
    REQUIRED_ENV = ["FB_PAGE_ID", "FB_PAGE_ACCESS_TOKEN"]
    is_configured(env=None) -> tuple[bool, list[str]]
    check(env=None) -> dict
    publish(video, *, dry_run=False, env=None) -> dict

``publish`` never raises for expected failures; it returns a report dict with
``ok=False`` and a human-readable ``error``. A dry run performs local validation
(file + credentials + description) without calling Meta and never claims a
post was published. Status values are ``published`` (PUBLISHED), ``dry_run``,
``draft`` (DRAFT), ``scheduled`` (SCHEDULED), ``not_configured``,
``invalid_input`` and ``failed``. Only ``published`` means the Reel is public.

CLI (works without credentials, prints clear missing-key diagnostics)::

    python facebook_publisher.py --check
    python facebook_publisher.py --dry-run --video path/to/reel.mp4 \
        --fb-caption "Caption" --fb-hashtags "#tag1 #tag2"
"""

from __future__ import annotations

import argparse
import os
import pathlib
import urllib.parse
from collections.abc import Mapping
from typing import Any, Optional

import httpx

PLATFORM = "facebook"
REQUIRED_ENV = ["FB_PAGE_ID", "FB_PAGE_ACCESS_TOKEN"]

GRAPH_VERSION = "v21.0"
GRAPH_BASE = f"https://graph.facebook.com/{GRAPH_VERSION}"
RUPLOAD_BASE = f"https://rupload.facebook.com/video-upload/{GRAPH_VERSION}"
MAX_DESCRIPTION_CHARS = 2200
VALID_VIDEO_STATES = frozenset({"PUBLISHED", "DRAFT", "SCHEDULED"})

CHECK_TIMEOUT_SECONDS = 30.0
PUBLISH_TIMEOUT_SECONDS = 300.0

WORKER_DIR = pathlib.Path(__file__).resolve().parent
PROJECT_ROOT = WORKER_DIR.parent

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

_DOTENV_LOADED = False


class FacebookPublishError(RuntimeError):
    """Expected Meta/API or validation failure while publishing a Reel."""


# ---------------------------------------------------------------------------
# Environment helpers
# ---------------------------------------------------------------------------


def load_dotenv_fallback() -> None:
    """Load ``.env.local`` / ``.env`` for local runs without extra dependencies.

    Existing process environment variables always win. GitHub Actions supplies
    secrets through the real environment, so this is only a local convenience.
    """
    global _DOTENV_LOADED
    if _DOTENV_LOADED:
        return
    _DOTENV_LOADED = True

    for filename in (".env.local", ".env"):
        env_path = PROJECT_ROOT / filename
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


def _read_env(env: Optional[Mapping[str, str]] = None) -> dict[str, str]:
    """Return the two required values from an explicit mapping or os.environ.

    When ``env`` is provided it is authoritative (no fallback to ``os.environ``)
    so callers can test configuration deterministically.
    """
    if env is None:
        load_dotenv_fallback()
        source: Mapping[str, str] = os.environ
    else:
        source = env

    values: dict[str, str] = {}
    for key in REQUIRED_ENV:
        raw = source.get(key)
        values[key] = str(raw).strip() if raw is not None else ""
    return values


def _is_usable(value: str) -> bool:
    """Reject empty values and obvious placeholders from ``.env.example``."""
    cleaned = str(value or "").strip()
    if not cleaned:
        return False
    lowered = cleaned.lower()
    return not any(token in lowered for token in PLACEHOLDER_TOKENS)


def is_configured(env: Optional[Mapping[str, str]] = None) -> tuple[bool, list[str]]:
    """Return ``(ready, missing_or_placeholder_keys)`` for the Page credentials."""
    values = _read_env(env)
    missing = [key for key in REQUIRED_ENV if not _is_usable(values[key])]
    return (not missing, missing)


def _mask(value: str) -> str:
    """Mask a secret for logs. Never returns the full value."""
    cleaned = str(value or "")
    if not cleaned:
        return "(kosong)"
    if len(cleaned) <= 10:
        return "*" * len(cleaned)
    return f"{cleaned[:4]}…{cleaned[-4:]} (len={len(cleaned)})"


def _sanitize(text: object, secrets: tuple[str, ...]) -> str:
    """Remove accidental token leaks from HTTP error strings."""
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
# Payload helpers
# ---------------------------------------------------------------------------


def build_description(video: Mapping[str, Any], max_chars: int = MAX_DESCRIPTION_CHARS) -> str:
    """Combine ``fb_caption`` + ``fb_hashtags``, falling back to caption/title.

    Meta rejects overly long Reel descriptions; keep the payload within the
    2200-character limit and trim at a word/newline boundary when possible.
    """
    fb_caption = str(video.get("fb_caption") or "").strip()
    fb_hashtags = str(video.get("fb_hashtags") or "").strip()
    caption = str(video.get("caption") or "").strip()
    title = str(video.get("title") or "").strip()

    if fb_caption or fb_hashtags:
        description = "\n\n".join(part for part in (fb_caption, fb_hashtags) if part).strip()
    elif caption:
        description = caption
    else:
        description = title

    description = description.strip()
    if len(description) <= max_chars:
        return description

    clipped = description[:max_chars]
    boundary = max(clipped.rfind("\n"), clipped.rfind(" "))
    if boundary >= int(max_chars * 0.8):
        clipped = clipped[:boundary]
    return clipped.rstrip()


def _resolve_video_path(video: Mapping[str, Any]) -> tuple[Optional[pathlib.Path], str]:
    """Validate ``local_path`` and return ``(path, error)``."""
    raw_path = str(video.get("local_path") or "").strip()
    if not raw_path:
        return None, "video['local_path'] wajib diisi dengan path file MP4."

    path = pathlib.Path(raw_path).expanduser()
    if not path.is_file():
        return None, f"File video tidak ditemukan: {path}"

    try:
        size = path.stat().st_size
    except OSError as exc:
        return None, f"Tidak bisa membaca file video: {path} ({exc})"

    if size <= 0:
        return None, f"File video kosong (0 byte): {path}"
    return path, ""


def _result(
    *,
    ok: bool,
    status: str,
    post_id: str = "",
    url: str = "",
    error: str = "",
) -> dict[str, str | bool]:
    return {
        "platform": PLATFORM,
        "ok": bool(ok),
        "post_id": post_id,
        "url": url,
        "status": status,
        "error": error,
    }


# ---------------------------------------------------------------------------
# Meta Graph API helpers
# ---------------------------------------------------------------------------


def _graph_error_message(response: httpx.Response, secrets: tuple[str, ...]) -> str:
    """Extract a safe, useful Meta error message without echoing the token."""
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


def _read_json_response(
    response: httpx.Response,
    *,
    context: str,
    secrets: tuple[str, ...],
) -> dict[str, Any]:
    """Validate an HTTP response and return its JSON object."""
    if response.status_code >= 400:
        raise FacebookPublishError(f"{context} gagal ({_graph_error_message(response, secrets)}).")

    body = response.text.strip()
    if not body:
        return {}

    try:
        payload = response.json()
    except ValueError as exc:
        raise FacebookPublishError(
            f"{context} mengembalikan respons non-JSON (HTTP {response.status_code}): "
            f"{_sanitize(body[:300], secrets)}"
        ) from exc

    if not isinstance(payload, dict):
        raise FacebookPublishError(f"{context} mengembalikan JSON yang tidak dikenali.")

    api_error = payload.get("error")
    if isinstance(api_error, dict) or api_error:
        message = ""
        if isinstance(api_error, dict):
            message = str(api_error.get("error_user_msg") or api_error.get("message") or "").strip()
        message = message or str(api_error)
        raise FacebookPublishError(f"{context} ditolak Meta: {_sanitize(message, secrets)}")

    return payload


def _trusted_upload_url(raw_url: str, video_id: str) -> str:
    """Only send the Page token to an HTTPS Facebook-owned upload host."""
    fallback = f"{RUPLOAD_BASE}/{urllib.parse.quote(video_id, safe='')}"
    candidate = str(raw_url or "").strip()
    if not candidate:
        return fallback

    parsed = urllib.parse.urlparse(candidate)
    hostname = (parsed.hostname or "").lower()
    if parsed.scheme != "https" or not (hostname == "facebook.com" or hostname.endswith(".facebook.com")):
        return fallback
    return candidate


def _requested_video_state(video: Mapping[str, Any]) -> tuple[str, str]:
    """Return ``(video_state, scheduled_publish_time)`` or raise on bad input."""
    state = str(video.get("fb_video_state") or video.get("video_state") or "PUBLISHED").strip().upper()
    if state not in VALID_VIDEO_STATES:
        allowed = ", ".join(sorted(VALID_VIDEO_STATES))
        raise FacebookPublishError(f"video_state tidak valid: {state or '(kosong)'}. Pilih: {allowed}.")

    scheduled_time = str(video.get("scheduled_publish_time") or "").strip()
    if state == "SCHEDULED" and not scheduled_time:
        raise FacebookPublishError(
            "video_state=SCHEDULED butuh video['scheduled_publish_time'] (Unix timestamp)."
        )
    return state, scheduled_time


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------


def check(env: Optional[Mapping[str, str]] = None) -> dict[str, str | bool]:
    """Live-check the Page credentials with ``GET /{page_id}?fields=name,id``."""
    report: dict[str, str | bool] = {
        "platform": PLATFORM,
        "ok": False,
        "account": "",
        "error": "",
    }

    configured, missing = is_configured(env)
    if not configured:
        report["error"] = (
            "Kredensial belum lengkap: "
            + ", ".join(missing)
            + ". Isi di .env.local (lokal) atau GitHub Secrets (Actions)."
        )
        return report

    values = _read_env(env)
    page_id = values["FB_PAGE_ID"]
    page_token = values["FB_PAGE_ACCESS_TOKEN"]
    secrets = (page_token,)
    endpoint = f"{GRAPH_BASE}/{urllib.parse.quote(page_id, safe='')}"

    try:
        with httpx.Client(timeout=CHECK_TIMEOUT_SECONDS) as client:
            response = client.get(
                endpoint,
                params={"fields": "name,id", "access_token": page_token},
            )
        payload = _read_json_response(response, context="Cek Page Facebook", secrets=secrets)
    except FacebookPublishError as exc:
        report["error"] = str(exc)
        return report
    except httpx.HTTPError as exc:
        report["error"] = _sanitize(
            f"Gagal menghubungi Meta Graph API: {type(exc).__name__}: {exc}",
            secrets,
        )
        return report
    except Exception as exc:  # noqa: BLE001 - never let a doctor check crash callers
        report["error"] = _sanitize(
            f"Error tak terduga saat cek Facebook: {type(exc).__name__}: {exc}",
            secrets,
        )
        return report

    page_name = str(payload.get("name") or "").strip()
    fetched_id = str(payload.get("id") or "").strip()
    report["ok"] = True
    report["account"] = page_name or fetched_id or page_id
    return report


def publish(
    video: Mapping[str, Any],
    *,
    dry_run: bool = False,
    env: Optional[Mapping[str, str]] = None,
) -> dict[str, str | bool]:
    """Publish one MP4 to Facebook Page Reels (or validate it in dry-run mode).

    Expected failures return a report instead of raising. ``dry_run`` never
    calls Meta, never uploads the file and never claims the Reel was published.
    """
    if not isinstance(video, Mapping):
        return _result(ok=False, status="invalid_input", error="video harus berupa dict berisi metadata Reel.")

    configured, missing = is_configured(env)
    path, path_error = _resolve_video_path(video)
    description = build_description(video)

    if dry_run:
        problems: list[str] = []
        if path_error:
            problems.append(path_error)
        if not configured:
            problems.append("Kredensial belum lengkap: " + ", ".join(missing))
        try:
            _requested_video_state(video)
        except FacebookPublishError as exc:
            problems.append(str(exc))
        return _result(
            ok=not problems,
            status="dry_run",
            error=" | ".join(problems),
        )

    if path_error:
        return _result(ok=False, status="invalid_input", error=path_error)
    if not configured:
        return _result(
            ok=False,
            status="not_configured",
            error=(
                "Kredensial belum lengkap: "
                + ", ".join(missing)
                + ". Isi di .env.local (lokal) atau GitHub Secrets (Actions)."
            ),
        )

    values = _read_env(env)
    page_id = values["FB_PAGE_ID"]
    page_token = values["FB_PAGE_ACCESS_TOKEN"]
    secrets = (page_token,)

    try:
        video_state, scheduled_time = _requested_video_state(video)
    except FacebookPublishError as exc:
        return _result(ok=False, status="invalid_input", error=str(exc))

    if path is None:
        return _result(ok=False, status="invalid_input", error="File video tidak tersedia.")
    try:
        file_size = path.stat().st_size
    except OSError as exc:
        return _result(ok=False, status="failed", error=f"Tidak bisa membaca file video: {path} ({exc})")

    page_segment = urllib.parse.quote(page_id, safe="")
    reels_endpoint = f"{GRAPH_BASE}/{page_segment}/video_reels"

    try:
        with httpx.Client(timeout=PUBLISH_TIMEOUT_SECONDS) as client:
            # Phase 1: open the Reels upload session.
            start_response = client.post(
                reels_endpoint,
                data={
                    "access_token": page_token,
                    "upload_phase": "start",
                    "file_size": str(file_size),
                },
            )
            start_payload = _read_json_response(
                start_response,
                context="Fase start Reels",
                secrets=secrets,
            )

            video_id = str(start_payload.get("video_id") or "").strip()
            if not video_id:
                raise FacebookPublishError(
                    f"Fase start Reels tidak mengembalikan video_id: {_sanitize(start_payload, secrets)}"
                )

            upload_url = _trusted_upload_url(str(start_payload.get("upload_url") or ""), video_id)

            # Phase 2: stream the binary MP4 to rupload.facebook.com.
            upload_headers = {
                "Authorization": f"OAuth {page_token}",
                "offset": "0",
                "file_size": str(file_size),
                "Content-Length": str(file_size),
                "Content-Type": "video/mp4",
            }
            with path.open("rb") as video_file:
                upload_response = client.post(
                    upload_url,
                    headers=upload_headers,
                    content=video_file,
                )
            upload_payload = _read_json_response(
                upload_response,
                context="Upload biner Reels",
                secrets=secrets,
            )
            if upload_payload.get("success") is False:
                raise FacebookPublishError("Upload biner Reels ditolak Meta (success=false).")

            # Phase 3: finalize/publish the Reel.
            finish_data: dict[str, str] = {
                "access_token": page_token,
                "video_id": video_id,
                "upload_phase": "finish",
                "video_state": video_state,
            }
            if description:
                finish_data["description"] = description
            if scheduled_time:
                finish_data["scheduled_publish_time"] = scheduled_time

            finish_response = client.post(reels_endpoint, data=finish_data)
            finish_payload = _read_json_response(
                finish_response,
                context="Fase finish Reels",
                secrets=secrets,
            )
            if finish_payload.get("success") is False:
                raise FacebookPublishError(
                    "Fase finish Reels ditolak Meta (success=false). "
                    "Periksa izin pages_manage_posts dan status Page."
                )
    except FacebookPublishError as exc:
        return _result(ok=False, status="failed", error=_sanitize(exc, secrets))
    except httpx.HTTPError as exc:
        return _result(
            ok=False,
            status="failed",
            error=_sanitize(
                f"Gagal menghubungi Meta Graph API: {type(exc).__name__}: {exc}",
                secrets,
            ),
        )
    except OSError as exc:
        return _result(
            ok=False,
            status="failed",
            error=_sanitize(f"Gagal membaca/mengirim file video: {exc}", secrets),
        )
    except Exception as exc:  # noqa: BLE001 - publisher must always return a report
        return _result(
            ok=False,
            status="failed",
            error=_sanitize(
                f"Error tak terduga saat publish Facebook: {type(exc).__name__}: {exc}",
                secrets,
            ),
        )

    final_status = {
        "PUBLISHED": "published",
        "DRAFT": "draft",
        "SCHEDULED": "scheduled",
    }[video_state]
    return _result(
        ok=True,
        status=final_status,
        post_id=video_id,
        url=f"https://facebook.com/reel/{video_id}" if final_status == "published" else "",
    )


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def _format_size(size: int) -> str:
    if size >= 1024 * 1024:
        return f"{size / (1024 * 1024):.2f} MB"
    if size >= 1024:
        return f"{size / 1024:.1f} KB"
    return f"{size} byte"


def parse_args(argv: Optional[list[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Facebook Page Reels publisher (Meta Graph API v21.0).",
    )
    actions = parser.add_mutually_exclusive_group()
    actions.add_argument(
        "--check",
        action="store_true",
        help="Live-check FB_PAGE_ID + FB_PAGE_ACCESS_TOKEN against Meta.",
    )
    actions.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate metadata/file locally without calling Meta.",
    )
    parser.add_argument("--video", help="Path to the MP4 file (for --dry-run).")
    parser.add_argument("--title", default="", help="Fallback title/description.")
    parser.add_argument("--caption", default="", help="Fallback caption.")
    parser.add_argument("--fb-caption", default="", help="Primary Facebook caption.")
    parser.add_argument("--fb-hashtags", default="", help="Facebook hashtags.")
    return parser.parse_args(argv)


def _print_credential_status(configured: bool, missing: list[str]) -> None:
    if configured:
        print("Kredensial : LENGKAP")
        return
    print("Kredensial : BELUM LENGKAP")
    print(f"Missing    : {', '.join(missing)}")
    print("Cara isi   : .env.local (lokal) atau GitHub Secrets FB_PAGE_ID & FB_PAGE_ACCESS_TOKEN.")


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)

    if not args.check and not args.dry_run:
        print("Gunakan --check untuk cek kredensial live, atau --dry-run untuk validasi lokal.")
        print("Contoh: python facebook_publisher.py --dry-run --video reel.mp4 --fb-caption \"...\"")
        return 0

    if args.check:
        print("=== Facebook Page Reels — CEK KREDENSIAL LIVE ===")
        configured, missing = is_configured()
        _print_credential_status(configured, missing)

        report = check()
        if report["ok"]:
            print(f"Account    : {report['account']}")
            print("Status     : OK — Page bisa diakses dengan token ini.")
            return 0

        print(f"Status     : GAGAL — {report['error']}")
        return 0  # laporan diagnostik; bukan klaim posting sukses

    video: dict[str, Any] = {
        "title": args.title,
        "caption": args.caption,
        "fb_caption": args.fb_caption,
        "fb_hashtags": args.fb_hashtags,
        "local_path": args.video or "",
    }
    configured, missing = is_configured()
    description = build_description(video)
    path, path_error = _resolve_video_path(video) if args.video else (None, "")

    print("=== Facebook Page Reels — DRY-RUN (tanpa panggilan API) ===")
    _print_credential_status(configured, missing)

    if args.video:
        if path_error:
            print(f"File       : INVALID — {path_error}")
        else:
            assert path is not None
            print(f"File       : {path} ({_format_size(path.stat().st_size)}) — OK")
    else:
        print("File       : (tidak diberikan; pakai --video PATH untuk validasi file)")

    print(f"Deskripsi  : {len(description)} karakter (batas {MAX_DESCRIPTION_CHARS})")
    if description:
        preview = " / ".join(line.strip() for line in description.splitlines() if line.strip())
        print(f"Preview    : {preview[:280]}{'…' if len(preview) > 280 else ''}")

    if not args.video:
        print("Status     : dry_run — tidak ada file/API yang diproses.")
        return 0

    report = publish(video, dry_run=True)
    print(f"Status     : {report['status']}")
    print(f"Siap publish: {'YA' if report['ok'] else 'TIDAK'}")
    if report["error"]:
        print(f"Catatan    : {report['error']}")
    if not report["ok"]:
        print("Tidak ada klaim publish sukses. Lengkapi item di atas lalu jalankan --check.")
    if path_error:
        return 2
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("\n[Facebook] Dibatalkan.")
        raise SystemExit(130)
