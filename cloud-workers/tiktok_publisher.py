#!/usr/bin/env python3
"""Publisher TikTok Content Posting API v2 untuk Virtual Office Medsos.

Alur resmi yang dipakai modul ini (FILE_UPLOAD, bukan pull-from-URL):

1. ``POST /v2/post/publish/video/init/`` untuk Direct Post, atau
   ``POST /v2/post/publish/inbox/video/init/`` untuk Inbox Draft.
   Body berisi ``source_info`` (source=FILE_UPLOAD, video_size, chunk_size,
   total_chunk_count) dan, khusus Direct Post, ``post_info`` (title,
   privacy_level, disable_duet/stitch/comment). Respons memberi
   ``publish_id`` + ``upload_url``.
2. ``PUT`` ke ``upload_url`` per chunk dengan header ``Content-Range``,
   ``Content-Length``, dan ``Content-Type: video/mp4``.
3. ``POST /v2/post/publish/status/fetch/`` dengan ``{"publish_id": ...}``
   untuk membaca status sebenarnya.

Aturan chunk: file <= 64 MB -> satu chunk (chunk_size=video_size, total=1);
file > 64 MB -> chunk 10 MB, total=ceil(video_size / 10 MB).

Mode (``TIKTOK_POST_MODE``):
- ``INBOX_DRAFT`` (default, aman untuk app belum audit): video dikirim ke
  kotak masuk/draft TikTok. Pengguna masih harus menekan Post di aplikasi.
  Status yang dikembalikan adalah ``inbox_draft``, BUKAN ``published``.
- ``DIRECT_PUBLIC``: Direct Post. Untuk app yang belum lolos audit TikTok,
  ``PUBLIC_TO_EVERYONE`` akan ditolak; set ``TIKTOK_PRIVACY_LEVEL=SELF_ONLY``
  atau tetap pakai ``INBOX_DRAFT`` sampai audit selesai.

Environment:
- Wajib: ``TIKTOK_ACCESS_TOKEN``.
- Opsional: ``TIKTOK_REFRESH_TOKEN``, ``TIKTOK_CLIENT_KEY``,
  ``TIKTOK_CLIENT_SECRET`` (untuk tool OAuth/refresh di
  ``tiktok_oauth_setup.py``), ``TIKTOK_POST_MODE``,
  ``TIKTOK_PRIVACY_LEVEL`` (PUBLIC_TO_EVERYONE, MUTUAL_FOLLOW_FRIENDS,
  FOLLOWER_OF_CREATOR, SELF_ONLY), ``TIKTOK_STATUS_TIMEOUT_SECONDS``.

Nilai status pada ``publish()``: ``dry_run``, ``inbox_draft``, ``published``,
``processing``, ``uploaded``, ``failed``, ``not_configured``,
``invalid_input``. Direct Post yang selesai dengan privacy SELF_ONLY /
MUTUAL_FOLLOW_FRIENDS / FOLLOWER_OF_CREATOR dilaporkan sebagai ``processing``
dengan catatan bahwa video TIDAK publik; hanya ``published`` yang berarti
tayang publik. Jangan menyamakan ``inbox_draft`` dengan published.

Modul ini memakai standard library saja (tanpa httpx) dan tidak pernah
mencetak token. ``--check`` / ``--dry-run`` aman dijalankan tanpa kredensial.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import pathlib
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Mapping
from typing import Any, Optional

PLATFORM = "tiktok"
REQUIRED_ENV = ["TIKTOK_ACCESS_TOKEN"]

API_BASE = "https://open.tiktokapis.com"
USER_INFO_URL = f"{API_BASE}/v2/user/info/?fields=open_id,display_name"
DIRECT_POST_INIT_URL = f"{API_BASE}/v2/post/publish/video/init/"
INBOX_DRAFT_INIT_URL = f"{API_BASE}/v2/post/publish/inbox/video/init/"
PUBLISH_STATUS_URL = f"{API_BASE}/v2/post/publish/status/fetch/"

SINGLE_CHUNK_MAX_BYTES = 64 * 1024 * 1024
MULTI_CHUNK_SIZE_BYTES = 10 * 1024 * 1024
MAX_TOTAL_CHUNKS = 1000
MAX_VIDEO_BYTES = 4 * 1024 * 1024 * 1024
CAPTION_LIMIT = 2200

POST_MODES = ("INBOX_DRAFT", "DIRECT_PUBLIC")
POST_MODE_ALIASES = {
    "DIRECT_POST": "DIRECT_PUBLIC",
    "DIRECT": "DIRECT_PUBLIC",
    "INBOX": "INBOX_DRAFT",
    "DRAFT": "INBOX_DRAFT",
}
PRIVACY_LEVELS = (
    "PUBLIC_TO_EVERYONE",
    "MUTUAL_FOLLOW_FRIENDS",
    "FOLLOWER_OF_CREATOR",
    "SELF_ONLY",
)
DEFAULT_DIRECT_PRIVACY = "PUBLIC_TO_EVERYONE"

PLACEHOLDER_MARKERS = ("your-", "your_", "changeme", "placeholder", "<", ">")
PROJECT_ROOT = pathlib.Path(__file__).resolve().parent.parent
USER_AGENT = "virtual-office-medsos-tiktok-publisher/1.0"


def load_env_files(project_root: Optional[pathlib.Path] = None) -> None:
    """Baca ``.env.local`` lalu ``.env`` tanpa menimpa environment yang sudah ada."""
    root = pathlib.Path(project_root) if project_root else PROJECT_ROOT
    for filename in (".env.local", ".env"):
        path = root / filename
        if not path.is_file():
            continue
        try:
            lines = path.read_text(encoding="utf-8").splitlines()
        except (OSError, UnicodeError):
            continue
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
            current = os.environ.get(key, "")
            if key not in os.environ or not str(current).strip():
                os.environ[key] = value


def _env_map(env: Optional[Mapping[str, str]] = None) -> Mapping[str, str]:
    if env is not None:
        return env
    load_env_files()
    return os.environ


def _value(env: Mapping[str, str], key: str) -> str:
    raw = env.get(key, "")
    if raw is None:
        return ""
    return str(raw).strip().strip('"').strip("'")


def _is_usable(value: str) -> bool:
    if not value:
        return False
    lowered = value.lower()
    return not any(marker in lowered for marker in PLACEHOLDER_MARKERS)


def is_configured(
    env: Optional[Mapping[str, str]] = None,
) -> tuple[bool, list[str]]:
    """Cek env wajib. Kembalikan ``(ok, daftar_env_yang_hilang)``."""
    resolved = _env_map(env)
    missing = [key for key in REQUIRED_ENV if not _is_usable(_value(resolved, key))]
    return (not missing, missing)


def resolve_post_mode(env: Optional[Mapping[str, str]] = None) -> str:
    """Normalisasi ``TIKTOK_POST_MODE``; fallback aman ke ``INBOX_DRAFT``."""
    raw = _value(_env_map(env), "TIKTOK_POST_MODE").upper()
    raw = POST_MODE_ALIASES.get(raw, raw)
    return raw if raw in POST_MODES else "INBOX_DRAFT"


def resolve_privacy_level(
    env: Optional[Mapping[str, str]] = None,
    mode: Optional[str] = None,
) -> str:
    """Tentukan privacy_level untuk Direct Post; Inbox Draft tidak memakainya."""
    resolved = _env_map(env)
    chosen_mode = mode or resolve_post_mode(resolved)
    if chosen_mode != "DIRECT_PUBLIC":
        return ""
    raw = _value(resolved, "TIKTOK_PRIVACY_LEVEL").upper()
    if not raw:
        return DEFAULT_DIRECT_PRIVACY
    if raw not in PRIVACY_LEVELS:
        raise ValueError(
            "TIKTOK_PRIVACY_LEVEL tidak valid: "
            f"{raw!r}. Pilihan: {', '.join(PRIVACY_LEVELS)}."
        )
    return raw


def build_caption(video: Mapping[str, Any]) -> str:
    """Gabungkan tiktok_caption + tiktok_hashtags (fallback caption/title)."""
    def text_of(key: str) -> str:
        return str(video.get(key) or "").strip()

    caption = text_of("tiktok_caption")
    tags_raw = video.get("tiktok_hashtags")
    if isinstance(tags_raw, (list, tuple, set)):
        tags = " ".join(str(item).strip() for item in tags_raw if str(item).strip())
    else:
        tags = str(tags_raw or "").strip()

    fallback = text_of("caption") or text_of("title")
    primary = caption or fallback

    if primary and tags:
        combined = f"{primary} {tags}".strip()
    elif tags:
        combined = tags
    else:
        combined = primary

    combined = " ".join(combined.split())
    if len(combined) <= CAPTION_LIMIT:
        return combined

    if tags and len(tags) < CAPTION_LIMIT:
        room = CAPTION_LIMIT - len(tags) - 1
        base = primary[:room].rstrip() if primary else ""
        trimmed = f"{base} {tags}".strip() if base else tags
        return trimmed[:CAPTION_LIMIT].rstrip()
    return combined[:CAPTION_LIMIT].rstrip()


def compute_chunks(file_size: int) -> tuple[int, int]:
    """Hitung ``(chunk_size, total_chunk_count)`` sesuai aturan Content Posting v2."""
    if not isinstance(file_size, int) or isinstance(file_size, bool):
        raise ValueError("file_size harus berupa integer byte.")
    if file_size <= 0:
        raise ValueError("file_size harus > 0 byte.")
    if file_size > MAX_VIDEO_BYTES:
        raise ValueError(
            f"file_size {file_size} melebihi batas TikTok 4 GB."
        )
    if file_size <= SINGLE_CHUNK_MAX_BYTES:
        return file_size, 1
    total_chunks = math.ceil(file_size / MULTI_CHUNK_SIZE_BYTES)
    if total_chunks > MAX_TOTAL_CHUNKS:
        raise ValueError(
            f"total_chunk_count {total_chunks} melebihi batas {MAX_TOTAL_CHUNKS}."
        )
    return MULTI_CHUNK_SIZE_BYTES, total_chunks


def compute_tiktok_chunks(file_size: int) -> tuple[int, int]:
    """Alias kompatibel untuk :func:`compute_chunks`."""
    return compute_chunks(file_size)


def _headers(token: str = "", *, json_body: bool = False) -> dict[str, str]:
    headers = {"Accept": "application/json", "User-Agent": USER_AGENT}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if json_body:
        headers["Content-Type"] = "application/json; charset=UTF-8"
    return headers


def _redact(text: Any, *secrets: str) -> str:
    result = str(text)
    for secret in secrets:
        if secret:
            result = result.replace(secret, "***")
    return result


def _raw_request(
    method: str,
    url: str,
    *,
    headers: Mapping[str, str],
    data: Optional[bytes],
    timeout: float,
) -> tuple[int, bytes, str]:
    request = urllib.request.Request(url, data=data, headers=dict(headers), method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            status = int(getattr(response, "status", 200))
            return status, response.read(), ""
    except urllib.error.HTTPError as exc:
        try:
            body = exc.read()
        except Exception:
            body = b""
        return int(exc.code), body, ""
    except Exception as exc:  # network/SSL/timeout: jangan sampai traceback ke CLI
        return 0, b"", f"{type(exc).__name__}: {exc}"


def _error_hint(code: str, message: str, status: int) -> str:
    haystack = f"{code} {message}".lower()
    if status == 401 or "access_token" in haystack or "token expired" in haystack:
        return (
            "Access token tidak valid/kedaluwarsa. Jalankan "
            "`python cloud-workers/tiktok_oauth_setup.py` lalu perbarui "
            "TIKTOK_ACCESS_TOKEN."
        )
    if "unaudited" in haystack or "audit" in haystack:
        return (
            "App TikTok belum lolos audit. Gunakan TIKTOK_POST_MODE=INBOX_DRAFT "
            "atau TIKTOK_PRIVACY_LEVEL=SELF_ONLY sampai audit disetujui."
        )
    if "scope" in haystack or "permission" in haystack:
        return (
            "Scope belum disetujui. Pastikan user.info.basic, video.upload, "
            "dan video.publish aktif di app TikTok."
        )
    if status == 429 or "rate_limit" in haystack or "too many" in haystack:
        return "Rate limit TikTok; coba lagi beberapa saat lagi."
    if "chunk" in haystack:
        return "Periksa chunk_size, total_chunk_count, dan header Content-Range."
    return ""


def _with_hint(base: str, hint: str) -> str:
    return f"{base} Hint: {hint}" if hint else base


def _api_error(data: Any, status: int, raw: bytes, token: str) -> str:
    code = ""
    message = ""
    log_id = ""
    if isinstance(data, dict):
        error_obj = data.get("error")
        if isinstance(error_obj, dict):
            code = str(error_obj.get("code") or "").strip()
            message = str(error_obj.get("message") or "").strip()
            log_id = str(error_obj.get("log_id") or "").strip()
    if code and code.lower() != "ok":
        base = f"TikTok API error {code}"
        if message:
            base += f": {message}"
        if log_id:
            base += f" (log_id={log_id})"
        return _with_hint(base, _error_hint(code, message, status))
    if status >= 400:
        body = _redact(raw.decode("utf-8", errors="replace")[:300], token).strip()
        base = f"HTTP {status}" + (f": {body}" if body else "")
        return _with_hint(base, _error_hint("", body, status))
    return ""


def _json_request(
    method: str,
    url: str,
    *,
    payload: Optional[Mapping[str, Any]] = None,
    token: str = "",
    timeout: float = 30.0,
) -> tuple[int, Optional[dict[str, Any]], str]:
    data = None
    if payload is not None:
        try:
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        except (TypeError, ValueError) as exc:
            return 0, None, f"payload JSON tidak valid: {exc}"

    status, raw, network_error = _raw_request(
        method,
        url,
        headers=_headers(token, json_body=payload is not None),
        data=data,
        timeout=timeout,
    )
    if network_error:
        return status, None, _redact(f"network error: {network_error}", token)

    text = raw.decode("utf-8", errors="replace") if raw else ""
    parsed: Any
    try:
        parsed = json.loads(text) if text.strip() else {}
    except ValueError:
        parsed = None

    if not isinstance(parsed, dict):
        snippet = _redact(text[:300], token).strip()
        detail = f": {snippet}" if snippet else ""
        return status, None, f"HTTP {status}: respons bukan JSON{detail}"

    error = _api_error(parsed, status, raw, token)
    if error:
        return status, parsed, error
    return status, parsed, ""


def _check_result(ok: bool, account: str, error: str) -> dict[str, Any]:
    return {
        "platform": PLATFORM,
        "ok": bool(ok),
        "account": account,
        "error": error,
    }


def check(env: Optional[Mapping[str, str]] = None) -> dict[str, Any]:
    """Live check token ke ``/v2/user/info/`` dan kembalikan status akun."""
    resolved = _env_map(env)
    configured, missing = is_configured(resolved)
    if not configured:
        hint = (
            "Jalankan `python cloud-workers/tiktok_oauth_setup.py` lalu isi "
            "TIKTOK_ACCESS_TOKEN di .env.local atau GitHub Secrets."
        )
        return _check_result(False, "", f"missing env: {', '.join(missing)}. {hint}")

    token = _value(resolved, "TIKTOK_ACCESS_TOKEN")
    _status, data, error = _json_request(
        "GET", USER_INFO_URL, token=token, timeout=20.0
    )
    if error:
        return _check_result(False, "", error)

    payload = data.get("data") if isinstance(data, dict) else None
    user = payload.get("user") if isinstance(payload, dict) else None
    if not isinstance(user, dict):
        user = payload if isinstance(payload, dict) else {}
    account = str(user.get("display_name") or user.get("open_id") or "").strip()
    if not account:
        return _check_result(
            False, "", "respons user/info tidak berisi display_name/open_id."
        )
    return _check_result(True, account, "")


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
        "ok": bool(ok),
        "post_id": post_id,
        "url": url,
        "status": status,
        "error": error,
    }


def _resolve_local_path(
    video: Mapping[str, Any], *, dry_run: bool
) -> tuple[Optional[pathlib.Path], int, int, int]:
    raw_path = str(video.get("local_path") or "").strip()
    if not raw_path:
        if dry_run:
            return None, 0, 0, 0
        raise ValueError("local_path wajib diisi untuk upload video TikTok.")
    path = pathlib.Path(raw_path).expanduser()
    if not path.is_file():
        raise ValueError(f"local_path tidak ditemukan atau bukan file: {path}")
    file_size = path.stat().st_size
    if file_size <= 0:
        raise ValueError(f"file video kosong (0 byte): {path}")
    chunk_size, total_chunks = compute_chunks(file_size)
    return path, file_size, chunk_size, total_chunks


def _print_dry_run(
    mode: str,
    privacy: str,
    caption: str,
    path: Optional[pathlib.Path],
    file_size: int,
    chunk_size: int,
    total_chunks: int,
) -> None:
    init_url = DIRECT_POST_INIT_URL if mode == "DIRECT_PUBLIC" else INBOX_DRAFT_INIT_URL
    print("[TikTok][DRY-RUN] Tidak ada request jaringan; kredensial tidak diperlukan.")
    print(f"[TikTok][DRY-RUN] mode={mode} init={init_url}")
    if mode == "DIRECT_PUBLIC":
        print(
            f"[TikTok][DRY-RUN] privacy_level={privacy}. "
            "PUBLIC_TO_EVERYONE hanya untuk app yang sudah lolos audit."
        )
    else:
        print(
            "[TikTok][DRY-RUN] INBOX_DRAFT: video masuk inbox/draft TikTok; "
            "user tetap harus menekan Post di aplikasi. Status akhir bukan 'published'."
        )
    preview = " ".join(caption.split())
    suffix = "..." if len(preview) > 140 else ""
    print(f"[TikTok][DRY-RUN] caption {len(caption)} chars: {preview[:140]}{suffix}")
    if path is None:
        print(
            "[TikTok][DRY-RUN] local_path tidak diberikan; ukuran file dan chunk "
            "belum dihitung (preview saja)."
        )
    else:
        print(
            f"[TikTok][DRY-RUN] file={path} size={file_size} bytes "
            f"chunk_size={chunk_size} total_chunks={total_chunks}"
        )
        first_end = min(chunk_size, file_size) - 1
        print(f"[TikTok][DRY-RUN] chunk 1 range bytes 0-{first_end}/{file_size}")
        if total_chunks > 1:
            last_start = (total_chunks - 1) * chunk_size
            print(
                f"[TikTok][DRY-RUN] chunk {total_chunks} range "
                f"bytes {last_start}-{file_size - 1}/{file_size}"
            )
    print(
        "[TikTok][DRY-RUN] alur live: init -> PUT semua chunk -> "
        "POST status/fetch/ -> laporkan status sebenarnya."
    )


def _upload_file(
    path: pathlib.Path,
    upload_url: str,
    file_size: int,
    chunk_size: int,
    total_chunks: int,
) -> str:
    bytes_sent = 0
    try:
        with path.open("rb") as file_handle:
            for index in range(total_chunks):
                start = index * chunk_size
                expected = min(chunk_size, file_size - start)
                file_handle.seek(start)
                chunk = file_handle.read(expected)
                if len(chunk) != expected:
                    return (
                        f"file berubah/terpotong saat upload chunk "
                        f"{index + 1}/{total_chunks} "
                        f"(dibaca {len(chunk)} dari {expected} byte)."
                    )
                end = start + len(chunk) - 1
                headers = {
                    "Content-Type": "video/mp4",
                    "Content-Length": str(len(chunk)),
                    "Content-Range": f"bytes {start}-{end}/{file_size}",
                    "User-Agent": USER_AGENT,
                }
                status, raw, network_error = _raw_request(
                    "PUT",
                    upload_url,
                    headers=headers,
                    data=chunk,
                    timeout=300.0,
                )
                if network_error:
                    return (
                        f"upload chunk {index + 1}/{total_chunks} "
                        f"network error: {network_error}"
                    )
                if status < 200 or status >= 300:
                    body = _redact(
                        raw.decode("utf-8", errors="replace")[:300]
                    ).strip()
                    detail = f": {body}" if body else ""
                    return (
                        f"upload chunk {index + 1}/{total_chunks} "
                        f"HTTP {status}{detail}"
                    )
                bytes_sent += len(chunk)
                print(
                    f"[TikTok][UPLOAD] chunk {index + 1}/{total_chunks} OK "
                    f"range bytes {start}-{end}/{file_size}"
                )
    except OSError as exc:
        return f"gagal membaca file upload: {exc}"

    if bytes_sent != file_size:
        return f"total bytes terkirim {bytes_sent} != video_size {file_size}."
    return ""


def _fetch_publish_status(
    token: str, publish_id: str, timeout: float = 30.0
) -> tuple[dict[str, Any], str]:
    _status, data, error = _json_request(
        "POST",
        PUBLISH_STATUS_URL,
        payload={"publish_id": publish_id},
        token=token,
        timeout=timeout,
    )
    if error:
        return {}, error
    payload = data.get("data") if isinstance(data, dict) else None
    if not isinstance(payload, dict):
        return {}, "respons status/fetch tidak berisi data."
    return payload, ""


def _wait_for_publish_status(
    token: str, publish_id: str, timeout_seconds: float
) -> tuple[dict[str, Any], str]:
    deadline = time.monotonic() + max(0.0, timeout_seconds)
    last_payload: dict[str, Any] = {}
    terminal = {"SEND_TO_USER_INBOX", "PUBLISH_COMPLETE", "FAILED"}
    while True:
        payload, error = _fetch_publish_status(token, publish_id)
        if error:
            return last_payload, error
        last_payload = payload
        status = str(payload.get("status") or "").upper()
        if not status:
            return payload, "respons status/fetch tidak mengembalikan status."
        if status in terminal:
            return payload, ""
        if time.monotonic() >= deadline:
            return payload, ""
        time.sleep(3.0)


def _first_public_id(payload: Mapping[str, Any]) -> str:
    raw = payload.get("publicaly_available_post_id")
    if raw is None:
        raw = payload.get("publicly_available_post_id")
    if isinstance(raw, (list, tuple)):
        for item in raw:
            text = str(item or "").strip()
            if text:
                return text
        return ""
    return str(raw or "").strip()


def _extract_public_url(payload: Mapping[str, Any]) -> str:
    for key in ("share_url", "video_url", "url", "post_url"):
        value = payload.get(key)
        if isinstance(value, str) and value.startswith(("http://", "https://")):
            return value.strip()
    return ""


def _result_from_status(
    publish_id: str,
    file_size: int,
    payload: Mapping[str, Any],
    status_error: str,
    privacy: str = "",
) -> dict[str, Any]:
    if status_error:
        return _publish_result(
            True,
            post_id=publish_id,
            status="uploaded",
            error=(
                "Upload selesai tetapi cek status gagal: "
                f"{status_error} Cek publish_id ini nanti; jangan upload ulang."
            ),
        )

    status = str(payload.get("status") or "").upper()
    try:
        uploaded_bytes = int(payload.get("uploaded_bytes") or 0)
    except (TypeError, ValueError):
        uploaded_bytes = 0
    if uploaded_bytes and file_size and uploaded_bytes != file_size:
        print(
            f"[TikTok][STATUS] Peringatan uploaded_bytes={uploaded_bytes} "
            f"!= video_size={file_size}"
        )

    if status == "FAILED":
        reason = str(payload.get("fail_reason") or "TikTok melaporkan status FAILED.").strip()
        hint = _error_hint("", reason, 200)
        return _publish_result(
            False,
            post_id=publish_id,
            status="failed",
            error=_with_hint(reason, hint),
        )

    if status == "SEND_TO_USER_INBOX":
        return _publish_result(
            True, post_id=publish_id, status="inbox_draft", url="", error=""
        )

    if status == "PUBLISH_COMPLETE":
        public_id = _first_public_id(payload) or publish_id
        if privacy == "SELF_ONLY":
            finish_status = "published_private"
        elif privacy in ("MUTUAL_FOLLOW_FRIENDS", "FOLLOWER_OF_CREATOR"):
            finish_status = "published_limited"
        else:
            finish_status = "published"
        return _publish_result(
            True,
            post_id=public_id,
            status=finish_status,
            url=_extract_public_url(payload),
            error="",
        )

    return _publish_result(True, post_id=publish_id, status="processing", error="")


def _status_timeout_seconds(env: Mapping[str, str]) -> float:
    raw = _value(env, "TIKTOK_STATUS_TIMEOUT_SECONDS")
    if not raw:
        return 60.0
    try:
        value = float(raw)
    except ValueError:
        return 60.0
    return max(0.0, min(value, 300.0))


def publish(
    video: Mapping[str, Any],
    *,
    dry_run: bool = False,
    env: Optional[Mapping[str, str]] = None,
) -> dict[str, Any]:
    """Publish satu video ke TikTok Content Posting API v2.

    ``video`` minimal berisi ``local_path`` dan caption/title. Untuk upload
    nyata ``local_path`` wajib. Return selalu dict dengan kunci kontrak:
    platform, ok, post_id, url, status, error. Tidak pernah melempar traceback
    ke pemanggil untuk kegagalan API/validasi.
    """
    token = ""
    try:
        if not isinstance(video, Mapping):
            return _publish_result(
                False, status="invalid_input", error="video harus dict/mapping."
            )

        resolved = _env_map(env)
        mode = resolve_post_mode(resolved)
        try:
            privacy = resolve_privacy_level(resolved, mode)
        except ValueError as exc:
            return _publish_result(False, status="invalid_input", error=str(exc))

        caption = build_caption(video)
        if not caption:
            return _publish_result(
                False,
                status="invalid_input",
                error="caption/title kosong; TikTok butuh judul/caption.",
            )

        path, file_size, chunk_size, total_chunks = _resolve_local_path(
            video, dry_run=dry_run
        )

        if dry_run:
            _print_dry_run(
                mode,
                privacy,
                caption,
                path,
                file_size,
                chunk_size,
                total_chunks,
            )
            return _publish_result(True, status="dry_run")

        configured, missing = is_configured(resolved)
        if not configured:
            hint = (
                "Jalankan `python cloud-workers/tiktok_oauth_setup.py` lalu isi "
                "TIKTOK_ACCESS_TOKEN di .env.local atau GitHub Secrets."
            )
            return _publish_result(
                False,
                status="not_configured",
                error=f"missing env: {', '.join(missing)}. {hint}",
            )

        token = _value(resolved, "TIKTOK_ACCESS_TOKEN")
        init_url = (
            DIRECT_POST_INIT_URL
            if mode == "DIRECT_PUBLIC"
            else INBOX_DRAFT_INIT_URL
        )
        source_info = {
            "source": "FILE_UPLOAD",
            "video_size": file_size,
            "chunk_size": chunk_size,
            "total_chunk_count": total_chunks,
        }
        if mode == "DIRECT_PUBLIC":
            init_payload: dict[str, Any] = {
                "post_info": {
                    "title": caption,
                    "privacy_level": privacy,
                    "disable_duet": False,
                    "disable_comment": False,
                    "disable_stitch": False,
                },
                "source_info": source_info,
            }
        else:
            init_payload = {"source_info": source_info}

        _status, data, error = _json_request(
            "POST", init_url, payload=init_payload, token=token, timeout=30.0
        )
        if error:
            return _publish_result(False, status="failed", error=error)

        data_obj = data.get("data") if isinstance(data, dict) else None
        if not isinstance(data_obj, dict):
            return _publish_result(
                False, status="failed", error="respons init TikTok tidak berisi data."
            )
        publish_id = str(data_obj.get("publish_id") or "").strip()
        upload_url = str(data_obj.get("upload_url") or "").strip()
        if not publish_id or not upload_url:
            return _publish_result(
                False,
                status="failed",
                error="respons init TikTok tidak berisi publish_id/upload_url.",
            )

        print(
            f"[TikTok][INIT] publish_id={publish_id} mode={mode} "
            f"size={file_size} chunks={total_chunks}"
        )
        upload_error = _upload_file(
            path, upload_url, file_size, chunk_size, total_chunks
        )
        if upload_error:
            return _publish_result(
                False, post_id=publish_id, status="failed", error=upload_error
            )

        timeout_seconds = _status_timeout_seconds(resolved)
        status_payload, status_error = _wait_for_publish_status(
            token, publish_id, timeout_seconds
        )
        return _result_from_status(
            publish_id, file_size, status_payload, status_error, privacy
        )

    except ValueError as exc:
        return _publish_result(False, status="invalid_input", error=str(exc))
    except Exception as exc:  # jaga kontrak: selalu balikan dict, bukan traceback
        return _publish_result(
            False,
            status="failed",
            error=_redact(f"{type(exc).__name__}: {exc}", token),
        )


def _configure_stdio() -> None:
    """Cegah UnicodeEncodeError saat display_name/path berisi non-ASCII di Windows."""
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


def parse_args(argv: Optional[list[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="TikTok Content Posting API v2 publisher (Virtual Office Medsos)"
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Live check token ke TikTok user/info (tanpa kredensial: laporkan missing).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validasi payload/chunk tanpa jaringan dan tanpa kredensial.",
    )
    parser.add_argument(
        "--video",
        default="",
        help="Path file MP4 untuk preview dry-run atau upload nyata.",
    )
    parser.add_argument(
        "--id", default="preview", help="ID video internal (opsional, untuk log)."
    )
    parser.add_argument("--title", default="Kenapa Kita Harus Tahu Ini?")
    parser.add_argument("--caption", default="")
    parser.add_argument("--hashtags", default="")
    return parser.parse_args(argv)


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    _configure_stdio()
    load_env_files()

    if not args.check and not args.dry_run:
        print(
            "Gunakan --check untuk cek kredensial/akun, atau --dry-run untuk "
            "preview payload tanpa jaringan."
        )
        return 0

    exit_code = 0

    if args.check:
        result = check()
        if result["ok"]:
            print(f"[TikTok][CHECK] OK - akun: {result['account']}")
        else:
            print(f"[TikTok][CHECK] BELUM OK - {result['error']}")
            print(
                "[TikTok][CHECK] Isi TIKTOK_ACCESS_TOKEN lewat "
                "`python cloud-workers/tiktok_oauth_setup.py`."
            )
            exit_code = 1

    if args.dry_run:
        video = {
            "id": args.id,
            "title": args.title,
            "caption": args.caption,
            "tiktok_caption": args.caption,
            "tiktok_hashtags": args.hashtags,
            "local_path": args.video,
        }
        result = publish(video, dry_run=True)
        if not result["ok"]:
            print(f"[TikTok][DRY-RUN] GAGAL - {result['error']}")
            exit_code = 1
        else:
            print("[TikTok][DRY-RUN] Selesai. Tidak ada video yang diposting.")

    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
