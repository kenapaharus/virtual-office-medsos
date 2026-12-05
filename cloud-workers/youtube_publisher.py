#!/usr/bin/env python3
"""Publisher YouTube Shorts resmi memakai YouTube Data API v3 + OAuth2 refresh token.

Modul ini sengaja hanya memakai standard library (urllib) supaya bisa jalan di
GitHub Actions maupun lokal tanpa dependency tambahan.

Kontrak yang dipakai agent integrasi:
    PLATFORM = "youtube"
    REQUIRED_ENV = ["YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"]
    is_configured(env=None) -> (ok, missing_env)
    check(env=None)          -> {"platform","ok","account","error"}
    publish(video, dry_run=False, env=None)
                             -> {"platform","ok","post_id","url","status","error"}

Alur upload yang dipakai (persis dokumentasi Google):
  1. POST oauth2.googleapis.com/token (grant_type=refresh_token) -> access_token.
  2. POST /upload/youtube/v3/videos?uploadType=resumable&part=snippet,status
     dengan header Authorization + X-Upload-Content-Type/Length -> Location.
  3. PUT byte MP4 ke URL Location -> response berisi id video.

`publish(..., dry_run=True)` hanya memvalidasi kredensial, file, dan metadata.
Tidak ada panggilan API upload dan status yang dikembalikan adalah "dry_run",
bukan "published".

CLI:
    python youtube_publisher.py --check
    python youtube_publisher.py --dry-run --video-json video.json --local-path file.mp4
    python youtube_publisher.py --publish --video-json video.json --local-path file.mp4

Kalau kredensial belum ada, `--check` dan `--dry-run` tetap selesai dengan exit
code 0 dan menampilkan env yang hilang (bukan traceback).
"""

from __future__ import annotations

import argparse
import json
import os
import pathlib
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Mapping

PLATFORM = "youtube"
REQUIRED_ENV = [
    "YOUTUBE_CLIENT_ID",
    "YOUTUBE_CLIENT_SECRET",
    "YOUTUBE_REFRESH_TOKEN",
]
OPTIONAL_ENV = ["YOUTUBE_CHANNEL_ID", "YOUTUBE_PRIVACY_STATUS"]

TOKEN_URI = "https://oauth2.googleapis.com/token"
UPLOAD_INIT_URL = (
    "https://www.googleapis.com/upload/youtube/v3/videos"
    "?uploadType=resumable&part=snippet,status"
)
CHANNELS_URL = "https://www.googleapis.com/youtube/v3/channels"
USER_AGENT = "virtual-office-medsos-youtube-publisher/1.0"

MAX_TITLE_LEN = 100
MAX_DESCRIPTION_LEN = 5000
MAX_TAGS = 15
MAX_TAGS_TOTAL_CHARS = 480
VALID_PRIVACY = ("public", "unlisted", "private")
WORKER_DIR = pathlib.Path(__file__).resolve().parent
PROJECT_ROOT = WORKER_DIR.parent


class YouTubePublisherError(RuntimeError):
    """Kesalahan yang aman ditampilkan ke user (tanpa token/secret)."""


# ---------------------------------------------------------------------------
# ENV HANDLING
# ---------------------------------------------------------------------------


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


def parse_env_file(path: pathlib.Path) -> dict[str, str]:
    """Parse `.env` sederhana tanpa dependency; tidak mengubah os.environ."""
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


def _load_project_env() -> dict[str, str]:
    """os.environ + .env.local/.env (file tidak menimpa env asli)."""
    values = {str(k): str(v) for k, v in os.environ.items()}
    for filename in (".env.local", ".env"):
        for key, val in parse_env_file(PROJECT_ROOT / filename).items():
            values.setdefault(key, val)
    return values


def _resolve_env(env: Mapping[str, str] | None) -> dict[str, str]:
    if env is not None:
        return {str(k): str(v) for k, v in env.items() if v is not None}
    return _load_project_env()


def is_configured(env: Mapping[str, str] | None = None) -> tuple[bool, list[str]]:
    """Cek kredensial wajib. Mengembalikan (ok, daftar_env_yang_hilang)."""
    values = _resolve_env(env)
    missing = [key for key in REQUIRED_ENV if not _is_real_value(values.get(key))]
    return (not missing, missing)


def _privacy_status(env_map: Mapping[str, str]) -> str:
    raw = str(env_map.get("YOUTUBE_PRIVACY_STATUS") or "public").strip().lower()
    return raw if raw in VALID_PRIVACY else "public"


# ---------------------------------------------------------------------------
# HTTP HELPERS (stdlib only, error Google tetap terbaca)
# ---------------------------------------------------------------------------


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


def _open_request(
    request: urllib.request.Request,
    *,
    timeout: float,
    context: str,
) -> tuple[bytes, Any]:
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            return response.read(), response.headers
    except urllib.error.HTTPError as exc:
        raw = b""
        try:
            raw = exc.read()
        except Exception:  # noqa: BLE001 - best effort membaca body error
            pass
        finally:
            try:
                exc.close()
            except Exception:  # noqa: BLE001
                pass
        detail = _decode_google_error(raw) or str(exc.reason)
        raise YouTubePublisherError(
            f"{context} gagal (HTTP {exc.code}): {detail}"
        ) from None
    except urllib.error.URLError as exc:
        raise YouTubePublisherError(
            f"{context} gagal: koneksi ke Google bermasalah ({exc.reason})"
        ) from None
    except TimeoutError:
        raise YouTubePublisherError(
            f"{context} gagal: waktu habis (timeout {timeout:g} detik)"
        ) from None


def _request_json(
    request: urllib.request.Request,
    *,
    timeout: float,
    context: str,
) -> dict[str, Any]:
    raw, _headers = _open_request(request, timeout=timeout, context=context)
    if not raw:
        raise YouTubePublisherError(f"{context} gagal: respons Google kosong.")
    try:
        payload = json.loads(raw.decode("utf-8"))
    except ValueError:
        raise YouTubePublisherError(
            f"{context} gagal: respons Google bukan JSON."
        ) from None
    if not isinstance(payload, dict):
        raise YouTubePublisherError(f"{context} gagal: format respons Google tidak dikenal.")
    return payload


# ---------------------------------------------------------------------------
# OAUTH2 + CHANNEL CHECK
# ---------------------------------------------------------------------------


def _refresh_access_token(
    client_id: str,
    client_secret: str,
    refresh_token: str,
    *,
    timeout: float = 30.0,
) -> str:
    payload = urllib.parse.urlencode(
        {
            "client_id": client_id,
            "client_secret": client_secret,
            "refresh_token": refresh_token,
            "grant_type": "refresh_token",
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
    data = _request_json(request, timeout=timeout, context="Refresh token YouTube")
    access_token = str(data.get("access_token") or "").strip()
    if not access_token:
        raise YouTubePublisherError(
            "Refresh token YouTube tidak menghasilkan access_token. "
            "Jalankan ulang youtube_oauth_setup.py."
        )
    return access_token


def _fetch_my_channel(access_token: str, *, timeout: float = 30.0) -> dict[str, str]:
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
    data = _request_json(request, timeout=timeout, context="Cek channel YouTube")
    items = data.get("items")
    if not isinstance(items, list) or not items:
        raise YouTubePublisherError(
            "Token valid, tetapi akun Google ini tidak memiliki channel YouTube. "
            "Gunakan akun yang sudah membuat channel atau buat channel dulu."
        )
    item = items[0] if isinstance(items[0], dict) else {}
    channel_id = str(item.get("id") or "").strip()
    snippet = item.get("snippet") if isinstance(item.get("snippet"), dict) else {}
    title = str((snippet or {}).get("title") or "").strip()
    if not channel_id:
        raise YouTubePublisherError("Respons channels.list tidak berisi channel id.")
    return {"id": channel_id, "title": title}


def check(env: Mapping[str, str] | None = None) -> dict[str, Any]:
    """Live check: refresh token -> access token -> channels.list mine=true."""
    values = _resolve_env(env)
    configured, missing = is_configured(values)
    if not configured:
        return {
            "platform": PLATFORM,
            "ok": False,
            "account": "",
            "error": (
                "Kredensial YouTube belum lengkap: "
                + ", ".join(missing)
                + ". Jalankan youtube_oauth_setup.py untuk menghubungkan akun."
            ),
        }

    try:
        access_token = _refresh_access_token(
            str(values.get("YOUTUBE_CLIENT_ID") or "").strip(),
            str(values.get("YOUTUBE_CLIENT_SECRET") or "").strip(),
            str(values.get("YOUTUBE_REFRESH_TOKEN") or "").strip(),
        )
        channel = _fetch_my_channel(access_token)
    except Exception as exc:  # noqa: BLE001 - semua error jadi laporan, bukan crash
        return {
            "platform": PLATFORM,
            "ok": False,
            "account": "",
            "error": str(exc),
        }

    account = f"{channel['title']} ({channel['id']})" if channel["title"] else channel["id"]
    expected_channel = str(values.get("YOUTUBE_CHANNEL_ID") or "").strip()
    if expected_channel and expected_channel != channel["id"]:
        return {
            "platform": PLATFORM,
            "ok": False,
            "account": account,
            "error": (
                f"Token terhubung ke channel '{channel['title']}' ({channel['id']}), "
                f"bukan YOUTUBE_CHANNEL_ID={expected_channel}. "
                "Perbarui YOUTUBE_CHANNEL_ID atau jalankan ulang youtube_oauth_setup.py."
            ),
        }

    return {"platform": PLATFORM, "ok": True, "account": account, "error": ""}


# ---------------------------------------------------------------------------
# METADATA YOUTUBE SHORTS
# ---------------------------------------------------------------------------


def _as_text(value: Any) -> str:
    if value is None:
        return ""
    return str(value).replace("\r\n", "\n").strip()


def _collapse_whitespace(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def _extract_hashtags(value: str) -> list[str]:
    tags: list[str] = []
    for match in re.findall(r"#([0-9A-Za-z_]+)", value):
        tag = match.strip("_")
        if tag:
            tags.append(tag)
    return tags


def _fit_title(raw_title: str) -> str:
    """Judul <=100 char dan selalu diakhiri '#Shorts'."""
    cleaned = _collapse_whitespace(raw_title)
    cleaned = re.sub(r"#shorts\b", "", cleaned, flags=re.IGNORECASE)
    cleaned = _collapse_whitespace(cleaned).strip(" -|")
    if not cleaned:
        cleaned = "Video Baru"
    suffix = " #Shorts"
    max_base = MAX_TITLE_LEN - len(suffix)
    if len(cleaned) > max_base:
        cleaned = cleaned[:max_base].rstrip()
    return f"{cleaned}{suffix}"


def _fit_description(raw_description: str, hashtags_line: str) -> str:
    """Deskripsi <=5000 char dan tetap memuat '#Shorts'."""
    description = _as_text(raw_description)
    if not description:
        description = "Video baru dari Mahi Studio."
    tags_line = _as_text(hashtags_line)
    if tags_line and tags_line.casefold() not in description.casefold():
        description = f"{description}\n\n{tags_line}"
    if "#shorts" not in description.casefold():
        description = f"{description}\n\n#Shorts"
    if len(description) > MAX_DESCRIPTION_LEN:
        footer = "\n\n#Shorts"
        if "#shorts" in description[:MAX_DESCRIPTION_LEN].casefold():
            description = description[:MAX_DESCRIPTION_LEN].rstrip()
        else:
            description = (
                description[: MAX_DESCRIPTION_LEN - len(footer)].rstrip() + footer
            )
    return description


def _build_tags(video: Mapping[str, Any], hashtags_line: str) -> list[str]:
    candidates: list[str] = []
    for source in (
        hashtags_line,
        _as_text(video.get("youtube_description")),
        _as_text(video.get("caption")),
        _as_text(video.get("title")),
    ):
        candidates.extend(_extract_hashtags(source))
    if not candidates and hashtags_line:
        candidates.extend(
            part for part in re.split(r"[\s,]+", hashtags_line) if part.strip("#")
        )

    ordered: list[str] = ["Shorts"]
    for candidate in candidates:
        tag = re.sub(r"[^\w]+", "", candidate.strip().lstrip("#"), flags=re.UNICODE)
        if tag and tag.casefold() != "shorts":
            ordered.append(tag[:60])

    tags: list[str] = []
    seen: set[str] = set()
    total_chars = 0
    for tag in ordered:
        key = tag.casefold()
        if key in seen:
            continue
        projected = total_chars + len(tag) + (2 if tags else 0)
        if len(tags) >= MAX_TAGS or projected > MAX_TAGS_TOTAL_CHARS:
            continue
        tags.append(tag)
        seen.add(key)
        total_chars = projected
    return tags


def _build_metadata(
    video: Mapping[str, Any],
    env_map: Mapping[str, str],
) -> dict[str, Any]:
    """Bangun payload snippet+status untuk YouTube Data API v3."""
    title_source = (
        _as_text(video.get("youtube_title"))
        or _as_text(video.get("title"))
        or _as_text(video.get("hook_line"))
        or "Video Baru"
    )
    if _as_text(video.get("youtube_description")):
        description_source = _as_text(video.get("youtube_description"))
    else:
        parts = [
            part
            for part in (
                _as_text(video.get("hook_line")),
                _as_text(video.get("caption")),
            )
            if part
        ]
        description_source = "\n\n".join(parts) or _as_text(
            video.get("script_text")
        ) or _as_text(video.get("title"))

    hashtags_line = _as_text(video.get("youtube_hashtags"))
    return {
        "snippet": {
            "title": _fit_title(title_source),
            "description": _fit_description(description_source, hashtags_line),
            "tags": _build_tags(video, hashtags_line),
            "categoryId": "22",  # People & Blogs (sesuai kontrak modul)
        },
        "status": {
            "privacyStatus": _privacy_status(env_map),
            "selfDeclaredMadeForKids": False,
        },
    }


# ---------------------------------------------------------------------------
# UPLOAD
# ---------------------------------------------------------------------------


def _start_resumable_upload(
    access_token: str,
    metadata: Mapping[str, Any],
    file_size: int,
    *,
    timeout: float = 60.0,
) -> str:
    body = json.dumps(metadata, ensure_ascii=False).encode("utf-8")
    request = urllib.request.Request(
        UPLOAD_INIT_URL,
        data=body,
        method="POST",
        headers={
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": "video/mp4",
            "X-Upload-Content-Length": str(file_size),
            "Content-Length": str(len(body)),
            "Accept": "application/json",
            "User-Agent": USER_AGENT,
        },
    )
    raw, headers = _open_request(
        request, timeout=timeout, context="Inisialisasi upload YouTube"
    )
    location = str(headers.get("Location") or "").strip()
    if not location:
        detail = _decode_google_error(raw) or "header Location tidak ada"
        raise YouTubePublisherError(
            f"Inisialisasi upload YouTube gagal: {detail}"
        )
    if location.startswith("/"):
        location = urllib.parse.urljoin("https://www.googleapis.com", location)
    return location


def _upload_mp4(
    upload_url: str,
    access_token: str,
    local_path: pathlib.Path,
    file_size: int,
    *,
    timeout: float = 600.0,
) -> str:
    with local_path.open("rb") as file_stream:
        request = urllib.request.Request(
            upload_url,
            data=file_stream,
            method="PUT",
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "video/mp4",
                "Content-Length": str(file_size),
                "Accept": "application/json",
                "User-Agent": USER_AGENT,
            },
        )
        raw, _headers = _open_request(
            request, timeout=timeout, context="Upload file ke YouTube"
        )

    if not raw:
        raise YouTubePublisherError("Upload YouTube selesai tanpa respons JSON.")
    try:
        payload = json.loads(raw.decode("utf-8"))
    except ValueError:
        raise YouTubePublisherError("Upload YouTube mengembalikan respons bukan JSON.") from None
    video_id = str(payload.get("id") or "").strip() if isinstance(payload, dict) else ""
    if not video_id:
        raise YouTubePublisherError(
            f"Upload YouTube selesai tanpa video id: {str(payload)[:300]}"
        )
    return video_id


def _publish_result(
    ok: bool,
    *,
    post_id: str = "",
    url: str = "",
    status: str = "",
    error: str = "",
) -> dict[str, Any]:
    return {
        "platform": PLATFORM,
        "ok": ok,
        "post_id": post_id,
        "url": url,
        "status": status,
        "error": error,
    }


def publish(
    video: dict[str, Any],
    *,
    dry_run: bool = False,
    env: Mapping[str, str] | None = None,
) -> dict[str, Any]:
    """Upload satu video ke YouTube Shorts.

    `video` minimal berisi id, title, hook_line, caption, storage_path,
    youtube_title, youtube_description, youtube_hashtags, script_text, dan
    `local_path` (path file MP4 lokal yang sudah diunduh dari Supabase Storage).

    dry_run=True tidak memanggil API upload sama sekali. Hasil ok=True dengan
    status "dry_run" berarti siap, bukan sudah terposting.
    """
    values = _resolve_env(env)
    if not isinstance(video, Mapping):
        return _publish_result(
            False,
            status="invalid_input",
            error="Parameter video harus berupa dict/mapping.",
        )

    configured, missing = is_configured(values)
    errors: list[str] = []
    if not configured:
        errors.append(
            "Kredensial YouTube belum lengkap: "
            + ", ".join(missing)
            + ". Jalankan `python youtube_oauth_setup.py` lebih dulu."
        )

    local_raw = _as_text(video.get("local_path"))
    local_path: pathlib.Path | None = None
    file_size = 0
    if not local_raw:
        errors.append(
            "video['local_path'] belum diisi; file MP4 lokal tidak tersedia untuk diupload."
        )
    else:
        try:
            local_path = pathlib.Path(local_raw).expanduser()
            if not local_path.is_file():
                errors.append(f"File MP4 tidak ditemukan: {local_path}")
            elif local_path.suffix and local_path.suffix.lower() != ".mp4":
                errors.append(
                    f"File harus berformat .mp4 (ditemukan "
                    f"'{local_path.suffix}'): {local_path}"
                )
            else:
                file_size = local_path.stat().st_size
                if file_size <= 0:
                    errors.append(f"File MP4 kosong (0 byte): {local_path}")
        except (OSError, ValueError) as exc:
            errors.append(f"Tidak bisa membaca file MP4 '{local_raw}': {exc}")

    metadata: dict[str, Any] | None = None
    try:
        metadata = _build_metadata(video, values)
        snippet = metadata["snippet"]
        if not snippet["title"] or len(snippet["title"]) > MAX_TITLE_LEN:
            errors.append("Judul YouTube tidak valid (kosong atau lebih dari 100 karakter).")
        if len(snippet["description"]) > MAX_DESCRIPTION_LEN:
            errors.append("Deskripsi YouTube lebih dari 5000 karakter.")
        if "#shorts" not in f"{snippet['title']} {snippet['description']}".lower():
            errors.append("Metadata YouTube wajib memuat '#Shorts'.")
    except Exception as exc:  # noqa: BLE001 - metadata aneh tetap jadi laporan
        errors.append(f"Metadata YouTube tidak valid: {exc}")

    if dry_run:
        return _publish_result(
            not errors,
            status="dry_run",
            error=" ".join(errors),
        )

    if errors:
        return _publish_result(
            False,
            status="not_configured" if not configured else "invalid_input",
            error=" ".join(errors),
        )

    if metadata is None or local_path is None:
        return _publish_result(
            False, status="invalid_input", error="Data video belum lengkap."
        )
    try:
        access_token = _refresh_access_token(
            str(values.get("YOUTUBE_CLIENT_ID") or "").strip(),
            str(values.get("YOUTUBE_CLIENT_SECRET") or "").strip(),
            str(values.get("YOUTUBE_REFRESH_TOKEN") or "").strip(),
        )
        upload_url = _start_resumable_upload(access_token, metadata, file_size)
        video_id = _upload_mp4(upload_url, access_token, local_path, file_size)
    except Exception as exc:  # noqa: BLE001 - laporkan, jangan fake sukses
        return _publish_result(False, status="failed", error=str(exc))

    return _publish_result(
        True,
        post_id=video_id,
        url=f"https://youtube.com/shorts/{video_id}",
        status="published",
        error="",
    )


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


DEMO_VIDEO: dict[str, Any] = {
    "id": "dry-run-demo",
    "title": "Kenapa Kita Harus Tahu Ini?",
    "hook_line": "KENAPA KITA HARUS TAHU INI?",
    "caption": "Contoh video pendek untuk validasi metadata YouTube Shorts.",
    "storage_path": "videos-queue/demo.mp4",
    "youtube_title": "Kenapa Kita Harus Tahu Ini?",
    "youtube_description": "Validasi metadata YouTube Shorts tanpa upload.",
    "youtube_hashtags": "#Shorts #edukasi #kenapakitaharus",
    "script_text": "",
}


def _load_video_json(path: pathlib.Path) -> dict[str, Any]:
    payload = json.loads(path.read_text(encoding="utf-8"))
    if isinstance(payload, dict) and isinstance(payload.get("video"), dict):
        payload = payload["video"]
    if not isinstance(payload, dict):
        raise ValueError("Isi --video-json harus objek JSON.")
    return dict(payload)


def _print_missing_help(missing: list[str]) -> None:
    print(f"[YouTube] Env hilang : {', '.join(missing)}")
    print("[YouTube] Langkah    : isi ketiga nilai itu di .env.local, lalu jalankan")
    print("                       python cloud-workers/youtube_oauth_setup.py")
    print("[YouTube] Info       : butuh OAuth Client tipe Desktop + YouTube Data API v3 aktif.")


def _print_check(result: Mapping[str, Any]) -> None:
    print(f"[YouTube] Platform   : {result.get('platform')}")
    print(f"[YouTube] Terhubung  : {'YA' if result.get('ok') else 'TIDAK'}")
    print(f"[YouTube] Akun       : {result.get('account') or '-'}")
    if result.get("ok"):
        print("[YouTube] Siap menerima upload Shorts.")
        return
    _ok, missing = is_configured()
    if missing:
        _print_missing_help(missing)
    elif result.get("error"):
        print(f"[YouTube] Error      : {result.get('error')}")


def _print_dry_run(
    video: Mapping[str, Any],
    result: Mapping[str, Any],
    local_path: str,
) -> None:
    values = _resolve_env(None)
    metadata = _build_metadata(video, values)
    snippet = metadata["snippet"]
    status = metadata["status"]
    file_label = local_path or "(tidak diberikan)"
    try:
        path = pathlib.Path(local_path).expanduser() if local_path else None
        if path and path.is_file():
            file_label = f"{path} ({path.stat().st_size / (1024 * 1024):.2f} MB)"
    except OSError:
        pass

    print("[YouTube] Mode       : DRY-RUN (tidak ada upload)")
    print(f"[YouTube] File       : {file_label}")
    print(f"[YouTube] Judul      : {snippet['title']} ({len(snippet['title'])}/{MAX_TITLE_LEN})")
    print(
        f"[YouTube] Deskripsi  : {len(snippet['description'])}/{MAX_DESCRIPTION_LEN} karakter"
    )
    print(f"[YouTube] Tags       : {', '.join(snippet['tags']) or '-'}")
    print(f"[YouTube] Privacy    : {status['privacyStatus']}")
    if result.get("ok"):
        print("[YouTube] Hasil      : SIAP (status=dry_run, belum terposting)")
    else:
        print("[YouTube] Hasil      : BELUM SIAP")
        print(f"[YouTube] Error      : {result.get('error')}")


def _print_publish(result: Mapping[str, Any]) -> None:
    print(f"[YouTube] OK         : {'YA' if result.get('ok') else 'TIDAK'}")
    print(f"[YouTube] Status     : {result.get('status')}")
    if result.get("post_id"):
        print(f"[YouTube] Video ID   : {result.get('post_id')}")
    if result.get("url"):
        print(f"[YouTube] URL        : {result.get('url')}")
    if result.get("error"):
        print(f"[YouTube] Error      : {result.get('error')}")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Publisher YouTube Shorts resmi (YouTube Data API v3)."
    )
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument(
        "--check", action="store_true", help="Cek live kredensial + channel YouTube."
    )
    mode.add_argument(
        "--dry-run",
        action="store_true",
        dest="dry_run",
        help="Validasi kredensial/file/metadata tanpa upload.",
    )
    mode.add_argument(
        "--publish",
        action="store_true",
        help="Upload sungguhan ke YouTube (butuh --video-json dan --local-path).",
    )
    parser.add_argument(
        "--video-json",
        type=pathlib.Path,
        help="Path JSON berisi dict video (opsional untuk --dry-run).",
    )
    parser.add_argument(
        "--local-path",
        help="Path file MP4 lokal (menimpa local_path di JSON).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        dest="as_json",
        help="Cetak hasil sebagai JSON.",
    )
    args = parser.parse_args(argv)

    if not (args.check or args.dry_run or args.publish):
        parser.print_help()
        return 0

    if args.check:
        result = check()
        if args.as_json:
            print(json.dumps(result, ensure_ascii=False, indent=2))
        else:
            _print_check(result)
        return 0

    if args.publish and not args.video_json:
        print("[YouTube] --publish membutuhkan --video-json berisi metadata video.")
        return 2

    video: dict[str, Any] = dict(DEMO_VIDEO)
    if args.video_json:
        try:
            video = _load_video_json(args.video_json)
        except (OSError, ValueError, json.JSONDecodeError) as exc:
            print(f"[YouTube] Gagal membaca --video-json: {exc}")
            return 2
    if args.local_path:
        video["local_path"] = args.local_path

    result = publish(video, dry_run=args.dry_run)

    if args.as_json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    elif args.dry_run:
        _print_dry_run(video, result, str(video.get("local_path") or ""))
    else:
        _print_publish(result)
    if args.dry_run:
        return 0  # laporan validasi, bukan kegagalan CLI
    return 0 if result.get("ok") else 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except KeyboardInterrupt:
        print("\n[YouTube] Dibatalkan.")
        raise SystemExit(130)
    except Exception as exc:  # noqa: BLE001 - CLI tidak boleh traceback mentah
        print(f"[YouTube] Error tak terduga: {exc}")
        raise SystemExit(1)
