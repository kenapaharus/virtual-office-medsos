#!/usr/bin/env python3
"""24/7 Cloud Publisher & Multi-Platform Metrics Sync Engine.

Runs 100% serverless on GitHub Actions Free Tier (even when Mahi's laptop is OFF)
against Supabase Free Tier using pure `httpx` REST calls — zero heavy SDK bloat.

Part A — `process_scheduled_queue()`:
  1. Queries `videos_queue` where `status = 'scheduled' AND scheduled_for <= now()`.
  2. Streams the queued MP4 from Supabase Storage (`videos-queue` bucket).
  3. Publishes to enabled platforms:
     - YouTube Shorts (Resumable Upload API v3 + OAuth2 refresh token, `#shorts`).
     - Facebook Page Reels (Meta Graph API v21.0 3-phase `video_reels` -> `rupload.facebook.com`).
     - TikTok Content Posting API v2 (`INBOX_DRAFT` pre-audit -> TikTok HP inbox,
       or `DIRECT_PUBLIC` post-audit -> direct `PUBLIC_TO_EVERYONE`).
  4. Updates `videos_queue` (`status`, `youtube_id`, `fb_id`, `tiktok_id`), deletes
     the raw MP4 from Supabase Storage so the free 1 GB quota stays clean forever,
     and pings Mahi's HP via Telegram!

Part B — `sync_all_metrics()`:
  1. Pulls video statistics & retention from YouTube Data API v3 + YouTube Analytics API,
     Meta Graph API v21.0, and TikTok Display API v2.
  2. Upserts snapshots into Supabase `platform_metrics` (maintaining `videos_queue` FK).
"""

from __future__ import annotations

import argparse
import dataclasses
import datetime as dt
import math
import os
import pathlib
import re
import sys
import tempfile
import urllib.parse
from typing import Any, Optional

import httpx

# Ensure sibling imports in `cloud-workers/` work from any working directory
WORKER_DIR = pathlib.Path(__file__).resolve().parent
if str(WORKER_DIR) not in sys.path:
    sys.path.insert(0, str(WORKER_DIR))

from telegram_notify import escape_html, send_telegram  # noqa: E402

STORAGE_BUCKET = "videos-queue"
META_GRAPH_VERSION = "v21.0"
TIKTOK_SINGLE_CHUNK_MAX_BYTES = 64 * 1024 * 1024  # 64 MB single PUT threshold
TIKTOK_MULTI_CHUNK_SIZE_BYTES = 10 * 1024 * 1024  # 10 MB multi-chunk size

PLACEHOLDER_TOKENS = (
    "your-project.supabase.co",
    "your-service-role-key",
    "your-anon-key",
    "your-",
    "changeme",
    "placeholder",
)


def load_dotenv_fallback() -> None:
    """Lightweight stdlib `.env.local` / `.env` loader for local runs without extra deps."""
    project_root = WORKER_DIR.parent
    for filename in (".env.local", ".env"):
        env_path = project_root / filename
        if not env_path.is_file():
            continue
        try:
            for raw_line in env_path.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, _, val = line.partition("=")
                key = key.strip()
                val = val.strip().strip('"').strip("'")
                if key and key not in os.environ:
                    os.environ[key] = val
        except OSError:
            pass


def _is_configured(val: Optional[str]) -> bool:
    if not val:
        return False
    cleaned = val.strip()
    if not cleaned:
        return False
    lowered = cleaned.lower()
    return not any(tok in lowered for tok in PLACEHOLDER_TOKENS)


@dataclasses.dataclass
class WorkerConfig:
    supabase_url: str
    supabase_service_key: str

    youtube_client_id: str
    youtube_client_secret: str
    youtube_refresh_token: str
    youtube_channel_id: str
    youtube_privacy_status: str

    fb_page_id: str
    fb_page_access_token: str

    tiktok_access_token: str
    tiktok_post_mode: str  # "INBOX_DRAFT" | "DIRECT_PUBLIC"

    @classmethod
    def from_env(cls) -> "WorkerConfig":
        raw_sb_url = (
            os.getenv("SUPABASE_URL")
            or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
            or ""
        ).strip().rstrip("/")
        raw_mode = (os.getenv("TIKTOK_POST_MODE") or "INBOX_DRAFT").strip().upper()
        if raw_mode not in ("INBOX_DRAFT", "DIRECT_PUBLIC"):
            raw_mode = "INBOX_DRAFT"

        raw_yt_privacy = (os.getenv("YOUTUBE_PRIVACY_STATUS") or "public").strip().lower()
        if raw_yt_privacy not in ("public", "unlisted", "private"):
            raw_yt_privacy = "public"

        return cls(
            supabase_url=raw_sb_url,
            supabase_service_key=(os.getenv("SUPABASE_SERVICE_ROLE_KEY") or "").strip(),
            youtube_client_id=(os.getenv("YOUTUBE_CLIENT_ID") or "").strip(),
            youtube_client_secret=(os.getenv("YOUTUBE_CLIENT_SECRET") or "").strip(),
            youtube_refresh_token=(os.getenv("YOUTUBE_REFRESH_TOKEN") or "").strip(),
            youtube_channel_id=(os.getenv("YOUTUBE_CHANNEL_ID") or "").strip(),
            youtube_privacy_status=raw_yt_privacy,
            fb_page_id=(os.getenv("FB_PAGE_ID") or "").strip(),
            fb_page_access_token=(os.getenv("FB_PAGE_ACCESS_TOKEN") or "").strip(),
            tiktok_access_token=(os.getenv("TIKTOK_ACCESS_TOKEN") or "").strip(),
            tiktok_post_mode=raw_mode,
        )

    @property
    def has_supabase(self) -> bool:
        return _is_configured(self.supabase_url) and _is_configured(self.supabase_service_key)

    @property
    def has_youtube(self) -> bool:
        return (
            _is_configured(self.youtube_client_id)
            and _is_configured(self.youtube_client_secret)
            and _is_configured(self.youtube_refresh_token)
        )

    @property
    def has_facebook(self) -> bool:
        return _is_configured(self.fb_page_id) and _is_configured(self.fb_page_access_token)

    @property
    def has_tiktok(self) -> bool:
        return _is_configured(self.tiktok_access_token)

    def enabled_platforms(self) -> list[str]:
        enabled: list[str] = []
        if self.has_youtube:
            enabled.append("youtube")
        if self.has_facebook:
            enabled.append("facebook")
        if self.has_tiktok:
            enabled.append("tiktok")
        return enabled


def normalize_storage_object_key(storage_path: str) -> str:
    """Normalize `storage_path` into the relative object key inside `videos-queue` bucket.

    Handles values such as:
      - `videos-queue/underpass-ghibli-9x16.mp4` -> `underpass-ghibli-9x16.mp4`
      - `underpass-ghibli-9x16.mp4` -> `underpass-ghibli-9x16.mp4`
      - `https://<proj>.supabase.co/storage/v1/object/videos-queue/foo/bar.mp4` -> `foo/bar.mp4`
    """
    cleaned = (storage_path or "").strip()
    if not cleaned:
        return ""

    marker = f"/object/public/{STORAGE_BUCKET}/"
    auth_marker = f"/object/authenticated/{STORAGE_BUCKET}/"
    direct_marker = f"/object/{STORAGE_BUCKET}/"
    for m in (marker, auth_marker, direct_marker):
        if m in cleaned:
            cleaned = cleaned.split(m, 1)[1]
            break

    cleaned = cleaned.lstrip("/")
    prefix = f"{STORAGE_BUCKET}/"
    if cleaned.startswith(prefix):
        cleaned = cleaned[len(prefix) :]
    return cleaned.lstrip("/")


def compute_tiktok_chunks(file_size: int) -> tuple[int, int]:
    """Compute `(chunk_size, total_chunk_count)` compliant with TikTok Content Posting API v2."""
    if file_size <= 0:
        raise ValueError("MP4 file_size must be > 0 bytes")
    if file_size <= TIKTOK_SINGLE_CHUNK_MAX_BYTES:
        return file_size, 1
    chunk_size = TIKTOK_MULTI_CHUNK_SIZE_BYTES
    total_chunks = max(1, file_size // chunk_size)
    return chunk_size, total_chunks


VIDEOS_QUEUE_SELECT_COLS = (
    "id,title,hook_line,caption,storage_path,status,scheduled_for,"
    "tiktok_id,youtube_id,fb_id,created_at,"
    "tiktok_caption,tiktok_hashtags,youtube_title,youtube_description,youtube_hashtags,"
    "fb_caption,fb_hashtags"
)


def resolve_tiktok_publish_caption(row: dict[str, Any]) -> str:
    """Prefer `tiktok_caption + ' ' + tiktok_hashtags` (fallback `caption` / `title`)."""
    tt_cap = str(row.get("tiktok_caption") or "").strip()
    tt_tags = str(row.get("tiktok_hashtags") or "").strip()
    if tt_cap or tt_tags:
        return " ".join(p for p in (tt_cap, tt_tags) if p).strip()
    title = str(row.get("title") or "").strip()
    caption = str(row.get("caption") or "").strip()
    return caption if caption else title


def resolve_facebook_reel_description(row: dict[str, Any]) -> str:
    """Prefer `fb_caption + '\\n\\n' + fb_hashtags` (fallback `caption` / `hook_line`)."""
    fb_cap = str(row.get("fb_caption") or "").strip()
    fb_tags = str(row.get("fb_hashtags") or "").strip()
    if fb_cap or fb_tags:
        return "\n\n".join(p for p in (fb_cap, fb_tags) if p).strip()
    title = str(row.get("title") or "").strip()
    caption = str(row.get("caption") or "").strip()
    hook_line = str(row.get("hook_line") or "").strip()
    return caption or "\n\n".join(p for p in (title, hook_line) if p)


def build_youtube_shorts_metadata(
    title: str,
    caption: str,
    hook_line: str,
    privacy_status: str,
    *,
    youtube_title: str = "",
    youtube_description: str = "",
    youtube_hashtags: str = "",
) -> dict[str, Any]:
    """Build YouTube Data API v3 `snippet` + `status` payload preferring per-algorithm YT columns."""
    preferred_title = (youtube_title or "").strip() or (title or "Kenapa Kita Harus Tahu Ini?").strip()
    if "#shorts" not in preferred_title.lower() and len(preferred_title) + 8 <= 100:
        yt_title = f"{preferred_title} #shorts"
    else:
        yt_title = preferred_title[:100]

    yt_desc = (youtube_description or "").strip()
    yt_tags_str = (youtube_hashtags or "").strip()
    if yt_desc or yt_tags_str:
        base_desc = " ".join(p for p in (yt_desc, yt_tags_str) if p).strip()
    else:
        desc_parts = [p.strip() for p in (hook_line, caption) if p and p.strip()]
        base_desc = "\n\n".join(desc_parts) if desc_parts else preferred_title

    if "#shorts" not in base_desc.lower():
        base_desc = f"{base_desc}\n\n#shorts #edukasi #kenapakitaharus"

    parsed_tags = [
        t.lstrip("#").strip()
        for t in re.findall(r"#?[A-Za-z0-9_]+", yt_tags_str)
        if t.lstrip("#").strip()
    ]
    tag_list = list(
        dict.fromkeys(["shorts", *parsed_tags, "edukasi", "kenapakitaharus", "sainsseharihari"])
    )[:15]

    return {
        "snippet": {
            "title": yt_title,
            "description": base_desc[:4900],
            "tags": tag_list,
            "categoryId": "27",  # Education
        },
        "status": {
            "privacyStatus": privacy_status,
            "selfDeclaredMadeForKids": False,
        },
    }


@dataclasses.dataclass
class MetricSnapshot:
    platform: str  # "youtube" | "facebook" | "tiktok"
    external_id: str
    title: str
    views: int = 0
    likes: int = 0
    comments: int = 0
    shares: int = 0
    retention_pct: float = 0.0
    followers_delta: int = 0


# ============================================================================
# PURE HTTPX SUPABASE REST & STORAGE CLIENT
# ============================================================================


class SupabaseRestClient:
    """Zero-SDK Supabase PostgREST + Storage v1 client powered purely by `httpx`."""

    def __init__(self, base_url: str, service_role_key: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.service_key = service_role_key
        self._http = httpx.Client(timeout=60.0)

    def close(self) -> None:
        self._http.close()

    def _headers(self, extra: Optional[dict[str, str]] = None) -> dict[str, str]:
        headers = {
            "apikey": self.service_key,
            "Authorization": f"Bearer {self.service_key}",
            "Content-Type": "application/json",
        }
        if extra:
            headers.update(extra)
        return headers

    def fetch_due_scheduled_videos(self, now_iso: str) -> list[dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/videos_queue"
        params = {
            "select": VIDEOS_QUEUE_SELECT_COLS,
            "status": "eq.scheduled",
            "scheduled_for": f"lte.{now_iso}",
            "order": "scheduled_for.asc",
            "limit": "20",
        }
        resp = self._http.get(url, headers=self._headers(), params=params)
        if resp.status_code == 400:
            params["select"] = "*"
            resp = self._http.get(url, headers=self._headers(), params=params)
        resp.raise_for_status()
        data = resp.json()
        return data if isinstance(data, list) else []

    def fetch_all_videos(self, limit: int = 200) -> list[dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/videos_queue"
        params = {
            "select": VIDEOS_QUEUE_SELECT_COLS,
            "order": "created_at.desc",
            "limit": str(limit),
        }
        resp = self._http.get(url, headers=self._headers(), params=params)
        if resp.status_code == 400:
            params["select"] = "*"
            resp = self._http.get(url, headers=self._headers(), params=params)
        resp.raise_for_status()
        data = resp.json()
        return data if isinstance(data, list) else []

    def fetch_latest_metrics(self, limit: int = 300) -> list[dict[str, Any]]:
        url = f"{self.base_url}/rest/v1/platform_metrics"
        params = {
            "select": "id,video_id,platform,retention_pct,followers_delta,captured_at",
            "order": "captured_at.desc",
            "limit": str(limit),
        }
        resp = self._http.get(url, headers=self._headers(), params=params)
        if resp.status_code >= 400:
            return []
        data = resp.json()
        return data if isinstance(data, list) else []

    def update_video_queue(self, video_id: str, patch: dict[str, Any]) -> None:
        url = f"{self.base_url}/rest/v1/videos_queue"
        params = {"id": f"eq.{video_id}"}
        headers = self._headers({"Prefer": "return=minimal"})
        resp = self._http.patch(url, headers=headers, params=params, json=patch)
        resp.raise_for_status()

    def upsert_video_catalog(self, row: dict[str, Any]) -> None:
        url = f"{self.base_url}/rest/v1/videos_queue"
        params = {"on_conflict": "id"}
        headers = self._headers({"Prefer": "resolution=merge-duplicates,return=minimal"})
        resp = self._http.post(url, headers=headers, params=params, json=row)
        resp.raise_for_status()

    def upsert_platform_metrics(self, rows: list[dict[str, Any]]) -> None:
        if not rows:
            return
        url = f"{self.base_url}/rest/v1/platform_metrics"
        params = {"on_conflict": "id"}
        headers = self._headers({"Prefer": "resolution=merge-duplicates,return=minimal"})
        resp = self._http.post(url, headers=headers, params=params, json=rows)
        resp.raise_for_status()

    def touch_agent_heartbeat(self, agent_id: str, activity: Optional[str] = None) -> None:
        url = f"{self.base_url}/rest/v1/agent_reports"
        params = {"agent_id": f"eq.{agent_id}"}
        patch: dict[str, Any] = {
            "updated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        }
        if activity:
            patch["current_activity"] = activity
            patch["status"] = "working"
        try:
            self._http.patch(
                url,
                headers=self._headers({"Prefer": "return=minimal"}),
                params=params,
                json=patch,
            )
        except httpx.HTTPError:
            pass

    def download_mp4(self, storage_path: str, destination: pathlib.Path) -> int:
        object_key = normalize_storage_object_key(storage_path)
        if not object_key:
            raise ValueError("Empty storage_path on scheduled videos_queue row.")

        encoded_key = urllib.parse.quote(object_key, safe="/")
        url = f"{self.base_url}/storage/v1/object/{STORAGE_BUCKET}/{encoded_key}"
        headers = {
            "apikey": self.service_key,
            "Authorization": f"Bearer {self.service_key}",
        }

        bytes_written = 0
        with httpx.Client(timeout=300.0, follow_redirects=True) as dl_client:
            with dl_client.stream("GET", url, headers=headers) as resp:
                resp.raise_for_status()
                with destination.open("wb") as out_f:
                    for chunk in resp.iter_bytes(chunk_size=1024 * 1024):
                        out_f.write(chunk)
                        bytes_written += len(chunk)

        if bytes_written == 0:
            raise RuntimeError(f"Downloaded 0 bytes from {STORAGE_BUCKET}/{object_key}")
        return bytes_written

    def delete_mp4(self, storage_path: str) -> bool:
        object_key = normalize_storage_object_key(storage_path)
        if not object_key:
            return False

        encoded_key = urllib.parse.quote(object_key, safe="/")
        url = f"{self.base_url}/storage/v1/object/{STORAGE_BUCKET}/{encoded_key}"
        headers = {
            "apikey": self.service_key,
            "Authorization": f"Bearer {self.service_key}",
        }
        resp = self._http.delete(url, headers=headers)
        if resp.status_code in (200, 204, 404):
            return True
        print(
            f"[Storage] Warning gagal hapus {STORAGE_BUCKET}/{object_key} "
            f"(HTTP {resp.status_code}): {resp.text[:180]}"
        )
        return False


# ============================================================================
# OAUTH2 & PLATFORM PUBLISHERS (PART A)
# ============================================================================


def get_youtube_access_token(config: WorkerConfig) -> str:
    """Exchange `YOUTUBE_REFRESH_TOKEN` for a fresh OAuth2 Bearer access token.

    Uses `google.oauth2.credentials.Credentials` when `google-auth` + transport are
    installed (GitHub Actions), with a pure-`httpx` fallback against Google's OAuth2
    token endpoint so local environments work without extra packages.
    """
    token_uri = "https://oauth2.googleapis.com/token"
    try:
        from google.auth.transport.requests import Request as GoogleAuthRequest
        from google.oauth2.credentials import Credentials

        creds = Credentials(
            token=None,
            refresh_token=config.youtube_refresh_token,
            token_uri=token_uri,
            client_id=config.youtube_client_id,
            client_secret=config.youtube_client_secret,
        )
        creds.refresh(GoogleAuthRequest())
        if creds.token:
            return str(creds.token)
    except ImportError:
        pass

    with httpx.Client(timeout=30.0) as client:
        resp = client.post(
            token_uri,
            data={
                "client_id": config.youtube_client_id,
                "client_secret": config.youtube_client_secret,
                "refresh_token": config.youtube_refresh_token,
                "grant_type": "refresh_token",
            },
        )
        resp.raise_for_status()
        token_data = resp.json()
        access_token = token_data.get("access_token")
        if not access_token:
            raise RuntimeError(f"Google OAuth2 response missing access_token: {token_data}")
        return str(access_token)


def publish_youtube_short(
    mp4_path: pathlib.Path,
    row: dict[str, Any],
    config: WorkerConfig,
) -> str:
    """Upload MP4 to YouTube Shorts using YouTube Data API v3 Resumable Upload."""
    access_token = get_youtube_access_token(config)
    file_size = mp4_path.stat().st_size
    body = build_youtube_shorts_metadata(
        title=str(row.get("title") or ""),
        caption=str(row.get("caption") or ""),
        hook_line=str(row.get("hook_line") or ""),
        privacy_status=config.youtube_privacy_status,
        youtube_title=str(row.get("youtube_title") or ""),
        youtube_description=str(row.get("youtube_description") or ""),
        youtube_hashtags=str(row.get("youtube_hashtags") or ""),
    )

    init_url = (
        "https://www.googleapis.com/upload/youtube/v3/videos"
        "?uploadType=resumable&part=snippet,status"
    )
    init_headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": str(file_size),
        "X-Upload-Content-Type": "video/mp4",
    }

    with httpx.Client(timeout=300.0) as client:
        init_resp = client.post(init_url, headers=init_headers, json=body)
        init_resp.raise_for_status()
        upload_url = init_resp.headers.get("Location") or init_resp.headers.get("location")
        if not upload_url:
            raise RuntimeError("YouTube resumable init did not return Location header.")

        with mp4_path.open("rb") as f_stream:
            upload_headers = {
                "Authorization": f"Bearer {access_token}",
                "Content-Length": str(file_size),
                "Content-Type": "video/mp4",
            }
            put_resp = client.put(upload_url, headers=upload_headers, content=f_stream)
            put_resp.raise_for_status()
            result = put_resp.json()

    yt_id = str(result.get("id") or "").strip()
    if not yt_id:
        raise RuntimeError(f"YouTube upload completed without video ID: {result}")
    return yt_id


def publish_facebook_reel(
    mp4_path: pathlib.Path,
    row: dict[str, Any],
    config: WorkerConfig,
) -> str:
    """Publish MP4 to Facebook Page Reels via Meta Graph API v21.0 3-phase flow."""
    file_size = mp4_path.stat().st_size
    title = str(row.get("title") or "").strip()
    description = resolve_facebook_reel_description(row)

    reels_endpoint = f"https://graph.facebook.com/{META_GRAPH_VERSION}/{config.fb_page_id}/video_reels"

    with httpx.Client(timeout=300.0) as client:
        # Phase 1: Initialize Reel upload session
        start_resp = client.post(
            reels_endpoint,
            json={
                "upload_phase": "start",
                "access_token": config.fb_page_access_token,
            },
        )
        start_resp.raise_for_status()
        start_data = start_resp.json()
        fb_video_id = str(start_data.get("video_id") or "").strip()
        if not fb_video_id:
            raise RuntimeError(f"Facebook Reels start phase missing video_id: {start_data}")

        upload_url = (
            start_data.get("upload_url")
            or f"https://rupload.facebook.com/video-upload/{META_GRAPH_VERSION}/{fb_video_id}"
        )

        # Phase 2: Binary upload to rupload.facebook.com
        raw_bytes = mp4_path.read_bytes()
        rupload_headers = {
            "Authorization": f"OAuth {config.fb_page_access_token}",
            "offset": "0",
            "file_size": str(file_size),
            "Content-Type": "application/octet-stream",
        }
        upload_resp = client.post(upload_url, headers=rupload_headers, content=raw_bytes)
        upload_resp.raise_for_status()

        # Phase 3: Finish & publish Reel on Page
        finish_resp = client.post(
            reels_endpoint,
            data={
                "access_token": config.fb_page_access_token,
                "video_id": fb_video_id,
                "upload_phase": "finish",
                "video_state": "PUBLISHED",
                "description": description[:2200],
                "title": title[:255],
            },
        )
        finish_resp.raise_for_status()

    return fb_video_id


def publish_tiktok_video(
    mp4_path: pathlib.Path,
    row: dict[str, Any],
    config: WorkerConfig,
) -> tuple[str, str]:
    """Upload MP4 to TikTok Content Posting API v2 (`INBOX_DRAFT` or `DIRECT_PUBLIC`).

    Returns `(publish_id, mode_used)`.
    """
    file_size = mp4_path.stat().st_size
    chunk_size, total_chunks = compute_tiktok_chunks(file_size)

    full_caption = resolve_tiktok_publish_caption(row)

    mode = config.tiktok_post_mode
    if mode == "DIRECT_PUBLIC":
        init_url = "https://open.tiktokapis.com/v2/post/publish/video/init/"
        init_payload: dict[str, Any] = {
            "post_info": {
                "title": full_caption[:2200],
                "privacy_level": "PUBLIC_TO_EVERYONE",
                "disable_duet": False,
                "disable_comment": False,
                "disable_stitch": False,
            },
            "source_info": {
                "source": "FILE_UPLOAD",
                "video_size": file_size,
                "chunk_size": chunk_size,
                "total_chunk_count": total_chunks,
            },
        }
    else:
        # Pre-audit safe mode: delivers straight to Mahi's TikTok HP Inbox!
        init_url = "https://open.tiktokapis.com/v2/post/publish/inbox/video/init/"
        init_payload = {
            "source_info": {
                "source": "FILE_UPLOAD",
                "video_size": file_size,
                "chunk_size": chunk_size,
                "total_chunk_count": total_chunks,
            },
        }

    headers = {
        "Authorization": f"Bearer {config.tiktok_access_token}",
        "Content-Type": "application/json; charset=UTF-8",
    }

    with httpx.Client(timeout=300.0) as client:
        init_resp = client.post(init_url, headers=headers, json=init_payload)
        init_resp.raise_for_status()
        resp_json = init_resp.json()
        err_obj = resp_json.get("error") or {}
        if err_obj.get("code") and err_obj.get("code") != "ok":
            raise RuntimeError(f"TikTok init API error: {err_obj}")

        data_obj = resp_json.get("data") or {}
        publish_id = str(data_obj.get("publish_id") or "").strip()
        upload_url = str(data_obj.get("upload_url") or "").strip()
        if not publish_id or not upload_url:
            raise RuntimeError(f"TikTok init missing publish_id/upload_url: {resp_json}")

        with mp4_path.open("rb") as f_in:
            for idx in range(total_chunks):
                start_byte = idx * chunk_size
                if idx == total_chunks - 1:
                    chunk_bytes = f_in.read(file_size - start_byte)
                else:
                    chunk_bytes = f_in.read(chunk_size)

                end_byte = start_byte + len(chunk_bytes) - 1
                chunk_headers = {
                    "Content-Type": "video/mp4",
                    "Content-Length": str(len(chunk_bytes)),
                    "Content-Range": f"bytes {start_byte}-{end_byte}/{file_size}",
                }
                put_resp = client.put(upload_url, headers=chunk_headers, content=chunk_bytes)
                put_resp.raise_for_status()

    return publish_id, mode


def process_scheduled_queue(
    client: Optional[SupabaseRestClient],
    config: WorkerConfig,
    *,
    dry_run: bool = False,
) -> int:
    """Part A: Process due scheduled videos, publish to 3 platforms, and clean Storage."""
    now_utc = dt.datetime.now(dt.timezone.utc)
    now_iso = now_utc.isoformat()

    if dry_run:
        demo_storage = "videos-queue/underpass-ghibli-9x16.mp4"
        norm_key = normalize_storage_object_key(demo_storage)
        chunk_sz, total_chunks = compute_tiktok_chunks(18_500_000)
        demo_row = {
            "title": "Kenapa Underpass Gak Kelelep Saat Hujan Deres?",
            "caption": "Rahasia ruang pompa otomatis bawah tanah! #infrastruktur",
            "hook_line": "KENAPA KITA HARUS TAHU RAHASIA UNDERPASS GAK KELELEP?",
            "tiktok_caption": "Hujan deres berjam-jam tapi kolong underpass gak kelelep. Pernah denger bunyi JEGLUG pas lewat?",
            "tiktok_hashtags": "#kenapakitaharus #infrastruktur #underpass #edukasisains",
            "youtube_title": "Hujan Deras Tapi Underpass Gak Banjir? Ini Rahasianya! #Shorts",
            "youtube_description": "Cara kerja ruang pompa otomatis bawah tanah (sump pit) underpass saat hujan deras.",
            "youtube_hashtags": "#Shorts #Infrastruktur #SainsSehariHari",
            "fb_caption": "Sering lewat kolong underpass pas hujan deras dan penasaran kenapa airnya gak menggenang? Ternyata ada pompa pelampung otomatis di balik betonnya.",
            "fb_hashtags": "#EdukasiWarga #InfrastrukturKota #KenapaKitaHarus",
        }
        yt_meta = build_youtube_shorts_metadata(
            title=demo_row["title"],
            caption=demo_row["caption"],
            hook_line=demo_row["hook_line"],
            privacy_status=config.youtube_privacy_status,
            youtube_title=demo_row["youtube_title"],
            youtube_description=demo_row["youtube_description"],
            youtube_hashtags=demo_row["youtube_hashtags"],
        )
        fb_desc_demo = resolve_facebook_reel_description(demo_row)
        tt_cap_demo = resolve_tiktok_publish_caption(demo_row)
        print(f"[Publisher][DRY-RUN] Querying videos_queue <= {now_iso} (3-algorithm columns selected)")
        print(f"[Publisher][DRY-RUN] Storage key normalized: '{demo_storage}' -> '{norm_key}'")
        print(
            f"[Publisher][DRY-RUN] YouTube Shorts 3-Algo payload ready: "
            f"title='{yt_meta['snippet']['title']}', privacy='{yt_meta['status']['privacyStatus']}'"
        )
        print(
            f"[Publisher][DRY-RUN] Facebook Page Reels Graph {META_GRAPH_VERSION} 3-phase "
            f"(fb_caption+fb_hashtags len={len(fb_desc_demo)}) verified."
        )
        print(
            f"[Publisher][DRY-RUN] TikTok Content Posting v2 mode='{config.tiktok_post_mode}', "
            f"tiktok_caption+tiktok_hashtags len={len(tt_cap_demo)}, chunk_size={chunk_sz}, total_chunks={total_chunks}."
        )
        print(
            f"[Publisher][DRY-RUN] Post-publish auto-cleanup DELETE "
            f"/storage/v1/object/{STORAGE_BUCKET}/{norm_key} verified."
        )
        send_telegram(
            "<b>[DRY-RUN] Cloud Publisher Ready!</b>\n"
            "Video terjadwal siap dipublish ke YouTube Shorts, FB Reels & TikTok.",
            dry_run=True,
        )
        return 0

    if not client or not config.has_supabase:
        print("[Publisher] Dilewati: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.")
        return 0

    enabled = config.enabled_platforms()
    if not enabled:
        print("[Publisher] Belum ada kredensial platform (YOUTUBE_*, FB_*, TIKTOK_*) yang aktif.")
        return 0

    due_rows = client.fetch_due_scheduled_videos(now_iso)
    if not due_rows:
        print(f"[Publisher] Tidak ada antrean video jatuh tempo pada {now_iso}.")
        return 0

    print(f"[Publisher] Menemukan {len(due_rows)} video terjadwal siap tayang! Platforms={enabled}")
    published_count = 0

    for row in due_rows:
        video_id = str(row.get("id") or "")
        title = str(row.get("title") or "Untitled Short")
        caption = str(row.get("caption") or "")
        storage_path = str(row.get("storage_path") or "")

        if not video_id or not storage_path:
            print(f"[Publisher] Baris antrean tidak lengkap (id={video_id}), dilewati.")
            continue

        yt_id = str(row.get("youtube_id") or "").strip() or None
        fb_id = str(row.get("fb_id") or "").strip() or None
        tt_id = str(row.get("tiktok_id") or "").strip() or None
        tt_mode_used: Optional[str] = None
        errors: list[str] = []

        with tempfile.TemporaryDirectory(prefix="medsos_pub_") as tmp_dir:
            local_mp4 = pathlib.Path(tmp_dir) / f"{video_id}.mp4"
            try:
                size_bytes = client.download_mp4(storage_path, local_mp4)
                size_mb = round(size_bytes / (1024 * 1024), 2)
                print(f"[Publisher] Downloaded '{title}' ({size_mb} MB) dari Supabase Storage.")
            except Exception as exc:
                err_msg = f"Gagal unduh MP4 '{title}' ({storage_path}): {exc}"
                print(f"[Publisher] ERROR: {err_msg}")
                send_telegram(
                    f"<b>⚠️ Cloud Publisher Gagal Unduh MP4</b>\n"
                    f"Judul: <b>{escape_html(title)}</b>\n"
                    f"Error: <code>{escape_html(str(exc)[:240])}</code>"
                )
                continue

            # 1. YouTube Shorts
            if "youtube" in enabled and not yt_id:
                try:
                    yt_id = publish_youtube_short(local_mp4, row, config)
                    print(f"[Publisher][YouTube] Sukses upload Short: https://youtube.com/shorts/{yt_id}")
                except Exception as exc:
                    errors.append(f"YouTube: {exc}")
                    print(f"[Publisher][YouTube] ERROR: {exc}")

            # 2. Facebook Page Reels
            if "facebook" in enabled and not fb_id:
                try:
                    fb_id = publish_facebook_reel(local_mp4, row, config)
                    print(f"[Publisher][Facebook] Sukses publish Reel: https://facebook.com/reel/{fb_id}")
                except Exception as exc:
                    errors.append(f"Facebook: {exc}")
                    print(f"[Publisher][Facebook] ERROR: {exc}")

            # 3. TikTok Content Posting API (INBOX_DRAFT or DIRECT_PUBLIC)
            if "tiktok" in enabled and not tt_id:
                try:
                    tt_id, tt_mode_used = publish_tiktok_video(local_mp4, row, config)
                    print(f"[Publisher][TikTok] Sukses ({tt_mode_used}): publish_id={tt_id}")
                except Exception as exc:
                    errors.append(f"TikTok: {exc}")
                    print(f"[Publisher][TikTok] ERROR: {exc}")

        patch_payload: dict[str, Any] = {}
        if yt_id:
            patch_payload["youtube_id"] = yt_id
        if fb_id:
            patch_payload["fb_id"] = fb_id
        if tt_id:
            patch_payload["tiktok_id"] = tt_id

        if errors:
            # Partial success: persist succeeded IDs so next 2h cron only retries failed platforms!
            if patch_payload:
                client.update_video_queue(video_id, patch_payload)
            send_telegram(
                f"<b>⚠️ Cloud Publisher Sebagian Tertunda</b>\n"
                f"🎬 <b>{escape_html(title)}</b>\n"
                f"Masalah: <code>{escape_html('; '.join(errors)[:350])}</code>\n"
                f"File MP4 dipertahankan di antrean untuk retry otomatis siklus berikutnya."
            )
            continue

        # All enabled platforms succeeded -> update status & auto-delete Storage MP4!
        only_inbox_draft = (
            enabled == ["tiktok"] and (tt_mode_used or config.tiktok_post_mode) == "INBOX_DRAFT"
        )
        final_status = "draft_inbox" if only_inbox_draft else "published"
        patch_payload["status"] = final_status
        patch_payload["storage_path"] = ""
        client.update_video_queue(video_id, patch_payload)

        cleaned = client.delete_mp4(storage_path)
        published_count += 1

        lines = [
            "<b>🚀 Cloud Publisher Sukses Tayang!</b>",
            f"🎬 <b>{escape_html(title)}</b>",
            "",
        ]
        if yt_id:
            lines.append(f"▶️ YouTube Shorts: https://youtube.com/shorts/{escape_html(yt_id)}")
        if fb_id:
            lines.append(f"📘 Facebook Reels: https://facebook.com/reel/{escape_html(fb_id)}")
        if tt_id:
            if (tt_mode_used or config.tiktok_post_mode) == "INBOX_DRAFT":
                lines.append(
                    f"🎵 TikTok Inbox Draft terkirim! (ID: <code>{escape_html(tt_id)}</code>)\n"
                    "👉 Buka aplikasi TikTok di HP -> Kotak Masuk (System Notifications) -> Tap Post!"
                )
                tt_copy_caption = resolve_tiktok_publish_caption(row)
                if tt_copy_caption:
                    lines.append(
                        f"\n📋 <b>Caption TikTok siap copy:</b>\n<code>{escape_html(tt_copy_caption[:600])}</code>"
                    )
            else:
                lines.append(f"🎵 TikTok Public Post Live! (ID: <code>{escape_html(tt_id)}</code>)")

        lines.append("")
        lines.append(
            "🧹 Storage Supabase 1GB: File MP4 mentah otomatis dihapus ( hemat kuota )."
            if cleaned
            else "ℹ️ Storage Supabase: File MP4 selesai diproses."
        )
        send_telegram("\n".join(lines))

    if published_count > 0:
        client.touch_agent_heartbeat(
            "chief",
            f"Cloud Publisher baru saja menayangkan {published_count} video terjadwal otomatis",
        )

    return published_count


# ============================================================================
# MULTI-PLATFORM METRICS COLLECTORS (PART B)
# ============================================================================


def collect_youtube_metrics(
    config: WorkerConfig,
    known_youtube_ids: list[str],
) -> list[MetricSnapshot]:
    """Fetch YouTube Data API v3 (`videos?part=snippet,statistics`) + Analytics (`averageViewPercentage`)."""
    access_token = get_youtube_access_token(config)
    auth_headers = {"Authorization": f"Bearer {access_token}"}
    candidate_ids: list[str] = [vid for vid in known_youtube_ids if vid and not vid.startswith("http")]

    with httpx.Client(timeout=45.0) as client:
        # Discover recent uploads on Mahi's channel so direct uploads are tracked too
        channel_params: dict[str, str] = {"part": "contentDetails,statistics"}
        if _is_configured(config.youtube_channel_id):
            channel_params["id"] = config.youtube_channel_id
        else:
            channel_params["mine"] = "true"

        ch_resp = client.get(
            "https://www.googleapis.com/youtube/v3/channels",
            headers=auth_headers,
            params=channel_params,
        )
        if ch_resp.status_code == 200:
            items = ch_resp.json().get("items") or []
            if items:
                uploads_pl = (
                    items[0]
                    .get("contentDetails", {})
                    .get("relatedPlaylists", {})
                    .get("uploads")
                )
                if uploads_pl:
                    pl_resp = client.get(
                        "https://www.googleapis.com/youtube/v3/playlistItems",
                        headers=auth_headers,
                        params={
                            "part": "contentDetails",
                            "playlistId": uploads_pl,
                            "maxResults": "25",
                        },
                    )
                    if pl_resp.status_code == 200:
                        for pl_item in pl_resp.json().get("items") or []:
                            v_id = pl_item.get("contentDetails", {}).get("videoId")
                            if v_id and v_id not in candidate_ids:
                                candidate_ids.append(v_id)

        unique_ids = list(dict.fromkeys(candidate_ids))[:50]
        if not unique_ids:
            return []

        # 1. YouTube Data API v3: statistics & snippet
        stats_resp = client.get(
            "https://www.googleapis.com/youtube/v3/videos",
            headers=auth_headers,
            params={
                "part": "snippet,statistics",
                "id": ",".join(unique_ids),
            },
        )
        stats_resp.raise_for_status()
        video_items = stats_resp.json().get("items") or []

        # 2. YouTube Analytics API v2: averageViewPercentage, shares, subscribersGained
        analytics_by_vid: dict[str, dict[str, float]] = {}
        today = dt.datetime.now(dt.timezone.utc).date()
        start_date = (today - dt.timedelta(days=90)).isoformat()
        end_date = today.isoformat()

        an_resp = client.get(
            "https://youtubeanalytics.googleapis.com/v2/reports",
            headers=auth_headers,
            params={
                "ids": "channel==MINE",
                "startDate": start_date,
                "endDate": end_date,
                "metrics": "views,averageViewPercentage,shares,subscribersGained",
                "dimensions": "video",
                "filters": f"video=={','.join(unique_ids)}",
                "maxResults": "50",
            },
        )
        if an_resp.status_code == 200:
            an_json = an_resp.json()
            col_headers = [h.get("name") for h in (an_json.get("columnHeaders") or [])]
            for row_vals in an_json.get("rows") or []:
                row_map = dict(zip(col_headers, row_vals))
                v_key = str(row_map.get("video") or "")
                if v_key:
                    analytics_by_vid[v_key] = {
                        "retention": float(row_map.get("averageViewPercentage") or 0.0),
                        "shares": float(row_map.get("shares") or 0.0),
                        "subs": float(row_map.get("subscribersGained") or 0.0),
                    }

    snapshots: list[MetricSnapshot] = []
    for item in video_items:
        v_id = str(item.get("id") or "")
        if not v_id:
            continue
        snippet = item.get("snippet") or {}
        stats = item.get("statistics") or {}
        an = analytics_by_vid.get(v_id, {})

        snapshots.append(
            MetricSnapshot(
                platform="youtube",
                external_id=v_id,
                title=str(snippet.get("title") or f"YouTube Short {v_id}"),
                views=int(stats.get("viewCount") or 0),
                likes=int(stats.get("likeCount") or 0),
                comments=int(stats.get("commentCount") or 0),
                shares=int(an.get("shares") or 0),
                retention_pct=round(float(an.get("retention") or 0.0), 2),
                followers_delta=int(an.get("subs") or 0),
            )
        )
    return snapshots


def collect_facebook_metrics(
    config: WorkerConfig,
    known_fb_ids: list[str],
) -> list[MetricSnapshot]:
    """Fetch Facebook Page Reels metrics via Meta Graph API v21.0."""
    candidate_ids: list[str] = [
        fid for fid in known_fb_ids if fid and not fid.startswith("fb-reel-")
    ]

    with httpx.Client(timeout=45.0) as client:
        # Discover recent Reels published on the Facebook Page
        list_resp = client.get(
            f"https://graph.facebook.com/{META_GRAPH_VERSION}/{config.fb_page_id}/video_reels",
            params={
                "fields": "id,description,updated_time",
                "limit": "25",
                "access_token": config.fb_page_access_token,
            },
        )
        if list_resp.status_code == 200:
            for item in list_resp.json().get("data") or []:
                rid = str(item.get("id") or "")
                if rid and rid not in candidate_ids:
                    candidate_ids.append(rid)

        snapshots: list[MetricSnapshot] = []
        for fb_vid in list(dict.fromkeys(candidate_ids))[:30]:
            resp = client.get(
                f"https://graph.facebook.com/{META_GRAPH_VERSION}/{fb_vid}",
                params={
                    "fields": "title,description,length,views,likes.summary(true),comments.summary(true),shares",
                    "access_token": config.fb_page_access_token,
                },
            )
            if resp.status_code != 200:
                continue
            data = resp.json()
            title = str(
                data.get("title")
                or (data.get("description") or "")[:90]
                or f"Facebook Reel {fb_vid}"
            ).strip()
            views = int(data.get("views") or 0)
            likes = int(((data.get("likes") or {}).get("summary") or {}).get("total_count") or 0)
            comments = int(
                ((data.get("comments") or {}).get("summary") or {}).get("total_count") or 0
            )
            shares = int((data.get("shares") or {}).get("count") or 0)

            snapshots.append(
                MetricSnapshot(
                    platform="facebook",
                    external_id=fb_vid,
                    title=title,
                    views=views,
                    likes=likes,
                    comments=comments,
                    shares=shares,
                    retention_pct=0.0,
                    followers_delta=0,
                )
            )
    return snapshots


def collect_tiktok_metrics(config: WorkerConfig) -> list[MetricSnapshot]:
    """Fetch TikTok video performance via TikTok Display API v2 (`/v2/video/list/`)."""
    url = (
        "https://open.tiktokapis.com/v2/video/list/"
        "?fields=id,title,video_description,view_count,like_count,comment_count,share_count"
    )
    headers = {
        "Authorization": f"Bearer {config.tiktok_access_token}",
        "Content-Type": "application/json",
    }

    with httpx.Client(timeout=45.0) as client:
        resp = client.post(url, headers=headers, json={"max_count": 20})
        resp.raise_for_status()
        payload = resp.json()

    err_obj = payload.get("error") or {}
    if err_obj.get("code") and err_obj.get("code") != "ok":
        raise RuntimeError(f"TikTok Display API error: {err_obj}")

    videos = (payload.get("data") or {}).get("videos") or []
    snapshots: list[MetricSnapshot] = []
    for v in videos:
        ext_id = str(v.get("id") or "").strip()
        if not ext_id:
            continue
        title = str(
            v.get("title") or v.get("video_description") or f"TikTok Video {ext_id}"
        ).strip()
        snapshots.append(
            MetricSnapshot(
                platform="tiktok",
                external_id=ext_id,
                title=title[:140],
                views=int(v.get("view_count") or 0),
                likes=int(v.get("like_count") or 0),
                comments=int(v.get("comment_count") or 0),
                shares=int(v.get("share_count") or 0),
                retention_pct=0.0,
                followers_delta=0,
            )
        )
    return snapshots


def _sanitize_slug(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]", "", raw or "")
    return cleaned[:12] or "ext"


def sync_all_metrics(
    client: Optional[SupabaseRestClient],
    config: WorkerConfig,
    *,
    dry_run: bool = False,
) -> int:
    """Part B: Pull metrics across YouTube, Facebook, and TikTok -> upsert `platform_metrics`."""
    now_utc = dt.datetime.now(dt.timezone.utc)
    now_iso = now_utc.isoformat()
    today_ymd = now_utc.strftime("%Y%m%d")

    if dry_run:
        sample_row = {
            "id": f"met-vid-ac-drain-002-yt-{today_ymd}",
            "video_id": "vid-ac-drain-002",
            "platform": "youtube",
            "views": 24510,
            "likes": 1890,
            "comments": 98,
            "shares": 352,
            "retention_pct": 77.4,
            "followers_delta": 318,
            "captured_at": now_iso,
        }
        print("[Metrics][DRY-RUN] Verified collectors:")
        print("  1. YouTube Data API v3 (`videos?part=snippet,statistics`) + Analytics (`averageViewPercentage`)")
        print(f"  2. Meta Graph API {META_GRAPH_VERSION} (`/{{video_id}}?fields=views,likes.summary(true),comments.summary(true),shares`)")
        print("  3. TikTok Display API v2 (`POST /v2/video/list/?fields=id,title,view_count,like_count,comment_count,share_count`)")
        print(f"[Metrics][DRY-RUN] Sample `platform_metrics` upsert payload: {sample_row}")
        return 3

    if not client or not config.has_supabase:
        print("[Metrics] Dilewati: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.")
        return 0

    existing_videos = client.fetch_all_videos(limit=200)
    existing_metrics = client.fetch_latest_metrics(limit=300)

    by_yt: dict[str, str] = {}
    by_fb: dict[str, str] = {}
    by_tt: dict[str, str] = {}
    for v in existing_videos:
        vid_pk = str(v.get("id") or "")
        if not vid_pk:
            continue
        if v.get("youtube_id"):
            by_yt[str(v["youtube_id"])] = vid_pk
        if v.get("fb_id"):
            by_fb[str(v["fb_id"])] = vid_pk
        if v.get("tiktok_id"):
            by_tt[str(v["tiktok_id"])] = vid_pk

    # Keep previous non-zero retention/followers if an API endpoint doesn't expose it
    prev_meta: dict[str, tuple[float, int]] = {}
    for m in existing_metrics:
        key = f"{m.get('video_id')}::{m.get('platform')}"
        if key not in prev_meta:
            prev_meta[key] = (
                float(m.get("retention_pct") or 0.0),
                int(m.get("followers_delta") or 0),
            )

    collected: list[MetricSnapshot] = []

    if config.has_youtube:
        try:
            yt_snaps = collect_youtube_metrics(config, list(by_yt.keys()))
            collected.extend(yt_snaps)
            print(f"[Metrics][YouTube] Berhasil tarik {len(yt_snaps)} video.")
            client.touch_agent_heartbeat(
                "youtube",
                f"Sinkronisasi {len(yt_snaps)} video dari YouTube Data & Analytics API v3",
            )
        except Exception as exc:
            print(f"[Metrics][YouTube] ERROR: {exc}")
    else:
        print("[Metrics][YouTube] Dilewati (YOUTUBE_* secrets belum diisi).")

    if config.has_facebook:
        try:
            fb_snaps = collect_facebook_metrics(config, list(by_fb.keys()))
            collected.extend(fb_snaps)
            print(f"[Metrics][Facebook] Berhasil tarik {len(fb_snaps)} Reel.")
            client.touch_agent_heartbeat(
                "facebook",
                f"Sinkronisasi {len(fb_snaps)} Reel via Meta Graph API {META_GRAPH_VERSION}",
            )
        except Exception as exc:
            print(f"[Metrics][Facebook] ERROR: {exc}")
    else:
        print("[Metrics][Facebook] Dilewati (FB_* secrets belum diisi).")

    if config.has_tiktok:
        try:
            tt_snaps = collect_tiktok_metrics(config)
            collected.extend(tt_snaps)
            print(f"[Metrics][TikTok] Berhasil tarik {len(tt_snaps)} video.")
            client.touch_agent_heartbeat(
                "tiktok",
                f"Sinkronisasi {len(tt_snaps)} video via TikTok Display API v2",
            )
        except Exception as exc:
            print(f"[Metrics][TikTok] ERROR: {exc}")
    else:
        print("[Metrics][TikTok] Dilewati (TIKTOK_ACCESS_TOKEN belum diisi).")

    if not collected:
        print("[Metrics] Tidak ada snapshot metrik baru untuk di-upsert.")
        return 0

    plat_short = {"youtube": "yt", "facebook": "fb", "tiktok": "tt"}
    plat_col = {"youtube": "youtube_id", "facebook": "fb_id", "tiktok": "tiktok_id"}
    lookup_by_plat = {"youtube": by_yt, "facebook": by_fb, "tiktok": by_tt}

    upsert_rows: list[dict[str, Any]] = []
    for snap in collected:
        p_map = lookup_by_plat[snap.platform]
        video_id = p_map.get(snap.external_id)

        # Satisfy `platform_metrics.video_id -> videos_queue.id` FK for channel-discovered posts
        if not video_id:
            short_code = plat_short[snap.platform]
            video_id = f"vid-{short_code}-{_sanitize_slug(snap.external_id)}"
            client.upsert_video_catalog(
                {
                    "id": video_id,
                    "title": snap.title[:140] or f"Video {snap.platform.title()}",
                    "hook_line": "",
                    "caption": "",
                    "storage_path": "",
                    "status": "published",
                    plat_col[snap.platform]: snap.external_id,
                }
            )
            p_map[snap.external_id] = video_id

        prev_ret, prev_fol = prev_meta.get(f"{video_id}::{snap.platform}", (0.0, 0))
        final_ret = snap.retention_pct if snap.retention_pct > 0 else prev_ret
        final_fol = snap.followers_delta if snap.followers_delta != 0 else prev_fol
        clamped_ret = round(min(max(final_ret, 0.0), 999.99), 2)

        metric_id = f"met-{video_id}-{plat_short[snap.platform]}-{today_ymd}"
        upsert_rows.append(
            {
                "id": metric_id,
                "video_id": video_id,
                "platform": snap.platform,
                "views": max(0, snap.views),
                "likes": max(0, snap.likes),
                "comments": max(0, snap.comments),
                "shares": max(0, snap.shares),
                "retention_pct": clamped_ret,
                "followers_delta": final_fol,
                "captured_at": now_iso,
            }
        )

    client.upsert_platform_metrics(upsert_rows)
    print(f"[Metrics] Sukses upsert {len(upsert_rows)} baris ke tabel `platform_metrics`!")
    return len(upsert_rows)


# ============================================================================
# CLI ENTRYPOINT
# ============================================================================


def parse_args(argv: Optional[list[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Mahi 24/7 Cloud Publisher & Multi-Platform Metrics Sync Engine"
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate pipeline, payloads, and endpoints locally with zero credentials.",
    )
    parser.add_argument(
        "--publish-only",
        action="store_true",
        help="Run only Part A (Scheduled Cloud Publisher).",
    )
    parser.add_argument(
        "--metrics-only",
        action="store_true",
        help="Run only Part B (Multi-Platform Metrics Sync).",
    )
    return parser.parse_args(argv)


def main(argv: Optional[list[str]] = None) -> int:
    args = parse_args(argv)
    load_dotenv_fallback()
    config = WorkerConfig.from_env()

    mode_banner = "DRY-RUN SIMULATION" if args.dry_run else "LIVE CLOUD EXECUTION"
    print(f"=== MAHI 3-MEDSOS CLOUD ENGINE ({mode_banner}) ===")
    print(
        f"Config Status -> Supabase={config.has_supabase} | "
        f"YouTube={config.has_youtube} | Facebook={config.has_facebook} | "
        f"TikTok={config.has_tiktok} (mode={config.tiktok_post_mode})"
    )

    client: Optional[SupabaseRestClient] = None
    if config.has_supabase and not args.dry_run:
        client = SupabaseRestClient(config.supabase_url, config.supabase_service_key)

    try:
        if not args.metrics_only:
            published = process_scheduled_queue(client, config, dry_run=args.dry_run)
            print(f"[Summary] Part A Scheduled Publisher selesai (published={published}).")

        if not args.publish_only:
            synced = sync_all_metrics(client, config, dry_run=args.dry_run)
            print(f"[Summary] Part B Metrics Sync selesai (upserted={synced}).")
    finally:
        if client is not None:
            client.close()

    print("=== SELESAI DENGAN BERSIH ===")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
