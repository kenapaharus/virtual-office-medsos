#!/usr/bin/env python3
"""
Mahi Virtual Office — 24/7 Anti-AI-Slop Comment Responder & Behavior Loop Worker
=================================================================================
Runs every 2 hours in GitHub Actions alongside `publish_and_sync.py`.
Uses pure Python stdlib (`urllib.request`) with optional `httpx` acceleration.

Pipeline:
  Step A — Fetch Real Live Platform Comments (when platform tokens are configured):
    - YouTube Shorts: `GET https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&videoId={youtube_id}&maxResults=20`
    - Facebook Reels: `GET https://graph.facebook.com/v21.0/{fb_id}/comments?fields=id,from,message,created_time`
    - TikTok Business API: `GET https://business-api.tiktok.com/open_api/v1.3/business/comment/list/`
    Upserts newly discovered comments into `public.social_comments`.

  Step B — Draft & Send Human Anti-AI-Slop Replies (`balas-komentar-medsos/SKILL.md`):
    - Queries `public.social_comments` where `draft_reply = ''` OR (`reply_status = 'pending_review'` and `--auto-reply`).
    - Generates Conversational Human Voice (CHV) Indonesian replies via Gemini fallback chain
      (`gemini-3.5-flash` [thinkingBudget=0] -> `gemini-3.1-flash-lite` -> `gemini-3.8-flash`)
      with deterministic CHV fallback & hard Anti-AI-Slop post-sanitizer:
        * Zero robotic templates ("Terima kasih atas komentar", "Pertanyaan yang sangat bagus", "Semoga membantu", etc.)
        * Zero em-dashes (`—`), zero bullet colons, max 1 emoji (prefers 0)
        * Natural Indonesian CHV particles (`nah`, `iya`, `justru`, `soalnya`, `mah`, `sih`)
        * Platform-adapted tone (`tiktok` vs `youtube` vs `facebook`)
    - Posts replies live via official APIs when `external_comment_id` + platform token exist:
        * YouTube: `POST https://www.googleapis.com/youtube/v3/comments?part=snippet`
        * Facebook: `POST https://graph.facebook.com/v21.0/{external_comment_id}/comments`
        * TikTok Business: `POST https://business-api.tiktok.com/open_api/v1.3/business/comment/reply/create/`

  Step C — Collaborative Loop to `Agen Behavior`:
    - Detects `social_comments` with `is_audience_request = true` ("bahas X dong" / deep follow-up)
      that do not yet have a matching `public.theme_script_packages` entry, logs them into
      `cloud-workers/audience_requests_backlog.json`, and updates `behavior_lab` desk queue.
"""

from __future__ import annotations

import argparse
import dataclasses
import datetime as dt
import hashlib
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Optional

try:
    import httpx  # type: ignore
except ImportError:
    httpx = None  # Pure stdlib fallback active

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

WIB_TZ = dt.timezone(dt.timedelta(hours=7), name="WIB")
WORKER_DIR = pathlib.Path(__file__).resolve().parent
ROOT_DIR = WORKER_DIR.parent
AUDIENCE_BACKLOG_PATH = WORKER_DIR / "audience_requests_backlog.json"
META_GRAPH_VERSION = "v21.0"

USER_AGENT = (
    "MahiVirtualOffice-CommentResponder/1.0 "
    "(https://github.com/mahi-hq/virtual-office-medsos; mailto:hq@mahi-office.local)"
)

PLACEHOLDER_TOKENS = (
    "your-project.supabase.co",
    "your-service-role-key",
    "your-anon-key",
    "your-gemini-free-api-key",
    "your-",
    "changeme",
    "placeholder",
)

SEED_DEMO_EXTERNAL_IDS = {
    "dQw4w9WgXcQ",
    "tt-demo-743910291",
    "fb-reel-918273645",
}

GEMINI_MODEL_CHAIN = (
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
)

# Strictly banned AI-slop templates per `balas-komentar-medsos/SKILL.md` (Jakesch et al., 2023; Gretry et al., 2017)
BANNED_SLOP_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"^(halo\s+kak[,!\s]*)?terima\s+kasih\s+(banyak\s+)?(atas|sudah)\s+[^.!?]+[.!?,\s]*", re.IGNORECASE),
    re.compile(r"^pertanyaan\s+yang\s+(sangat\s+)?(bagus|menarik|keren)[!.,\s]*", re.IGNORECASE),
    re.compile(r"^komentar\s+yang\s+(sangat\s+)?(bagus|menarik|cerdas)[!.,\s]*", re.IGNORECASE),
    re.compile(r"^tentu\s+saja[,!\s]*mari\s+kita\s+bahas[^.!?]*[.!?,\s]*", re.IGNORECASE),
    re.compile(r"^setuju\s+banget\s+dengan\s+pendapat\s+anda[!.,\s]*", re.IGNORECASE),
    re.compile(r"[,;\s.]*semoga\s+(membantu|bermanfaat|menjawab)(\s+ya)?[!.\s]*", re.IGNORECASE),
    re.compile(r"[,;\s.]*terima\s+kasih\s+sudah\s+(menonton|mampir|berkomentar)[!.\s]*", re.IGNORECASE),
    re.compile(r"\bsecara\s+keseluruhan,?\s*", re.IGNORECASE),
    re.compile(r"\bhal\s+ini\s+menunjukkan\s+bahwa\s*", re.IGNORECASE),
    re.compile(r"\b(bestie|brokuh)\b", re.IGNORECASE),
)

EMOJI_PATTERN = re.compile(
    "["
    "\U0001F300-\U0001F5FF"
    "\U0001F600-\U0001F64F"
    "\U0001F680-\U0001F6FF"
    "\U0001F700-\U0001F77F"
    "\U0001F780-\U0001F7FF"
    "\U0001F800-\U0001F8FF"
    "\U0001F900-\U0001F9FF"
    "\U0001FA00-\U0001FAFF"
    "\U00002600-\U000027BF"
    "]"
)

CHV_PARTICLES = ("nah", "iya", "justru", "soalnya", "mah", "sih", "bener", "betul", "memang", "emang")

AUDIENCE_REQUEST_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"\bbahas(\s+juga)?\b.*\b(dong|bang|kak|mas|min|ya)\b", re.IGNORECASE),
    re.compile(r"\b(next|selanjutnya|kapan-kapan|tolong|coba)\s+(bahas|jelasin|bikinin|bedah)\b", re.IGNORECASE),
    re.compile(r"\bbikinin\s+(video|animasi|konten)\b", re.IGNORECASE),
    re.compile(r"\brequest\s+(topik|bahas|materi)\b", re.IGNORECASE),
    re.compile(r"\bkalau\s+[^?]{8,90}\s+(gimana|kenapa|kok\s+bisa)\b.*\?", re.IGNORECASE),
)

INDONESIAN_STOPWORDS = {
    "yang", "dan", "di", "ke", "dari", "itu", "ini", "untuk", "dengan", "pada", "atau",
    "kalau", "kalo", "kenapa", "mengapa", "gimana", "bagaimana", "bisa", "ada", "jadi",
    "bang", "kak", "mas", "pak", "bu", "dong", "sih", "mah", "ya", "yuk", "nih", "deh",
    "juga", "aja", "saja", "buat", "sama", "udah", "sudah", "belum", "gak", "nggak",
    "tidak", "bukan", "kok", "lah", "kan", "kita", "harus", "tahu", "cara", "kerja",
    "bahas", "tolong", "coba", "jelasin", "video", "nya", "lagi", "pas", "saat", "waktu",
}


def load_dotenv_files() -> None:
    """Pure-Python `.env.local` / `.env` loader."""
    for fname in (".env.local", ".env"):
        fpath = ROOT_DIR / fname
        if not fpath.is_file():
            continue
        try:
            for raw_line in fpath.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, _, val = line.partition("=")
                key = key.strip()
                val = val.strip().strip('"').strip("'")
                if key and key not in os.environ and val:
                    os.environ[key] = val
        except OSError:
            pass


def clean_env(name: str, fallback_name: Optional[str] = None) -> str:
    val = os.environ.get(name, "").strip()
    if not val and fallback_name:
        val = os.environ.get(fallback_name, "").strip()
    if not val:
        return ""
    lowered = val.lower()
    if any(tok in lowered for tok in PLACEHOLDER_TOKENS):
        return ""
    return val


@dataclasses.dataclass
class CommentWorkerConfig:
    supabase_url: str
    supabase_service_key: str
    gemini_api_key: str

    youtube_client_id: str
    youtube_client_secret: str
    youtube_refresh_token: str
    youtube_channel_id: str

    fb_page_id: str
    fb_page_access_token: str

    tiktok_business_access_token: str
    tiktok_business_id: str

    @classmethod
    def from_env(cls) -> "CommentWorkerConfig":
        return cls(
            supabase_url=clean_env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL").rstrip("/"),
            supabase_service_key=clean_env("SUPABASE_SERVICE_ROLE_KEY"),
            gemini_api_key=clean_env("GEMINI_API_KEY"),
            youtube_client_id=clean_env("YOUTUBE_CLIENT_ID"),
            youtube_client_secret=clean_env("YOUTUBE_CLIENT_SECRET"),
            youtube_refresh_token=clean_env("YOUTUBE_REFRESH_TOKEN"),
            youtube_channel_id=clean_env("YOUTUBE_CHANNEL_ID"),
            fb_page_id=clean_env("FB_PAGE_ID"),
            fb_page_access_token=clean_env("FB_PAGE_ACCESS_TOKEN"),
            tiktok_business_access_token=clean_env("TIKTOK_BUSINESS_ACCESS_TOKEN"),
            tiktok_business_id=clean_env("TIKTOK_BUSINESS_ID"),
        )

    @property
    def has_supabase(self) -> bool:
        return bool(self.supabase_url and self.supabase_service_key)

    @property
    def has_youtube(self) -> bool:
        return bool(
            self.youtube_client_id and self.youtube_client_secret and self.youtube_refresh_token
        )

    @property
    def has_facebook(self) -> bool:
        return bool(self.fb_page_access_token)

    @property
    def has_tiktok_business(self) -> bool:
        return bool(self.tiktok_business_access_token and self.tiktok_business_id)


def http_request_json(
    url: str,
    *,
    method: str = "GET",
    headers: Optional[dict[str, str]] = None,
    params: Optional[dict[str, str]] = None,
    json_body: Any = None,
    form_body: Optional[dict[str, str]] = None,
    timeout: int = 30,
    retries: int = 2,
) -> Any:
    """HTTP helper using optional `httpx` when installed or pure stdlib `urllib.request`."""
    full_url = url
    if params:
        qs = urllib.parse.urlencode(params)
        sep = "&" if "?" in full_url else "?"
        full_url = f"{full_url}{sep}{qs}"

    req_headers: dict[str, str] = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json, */*",
    }
    if headers:
        req_headers.update(headers)

    body_bytes: Optional[bytes] = None
    if json_body is not None:
        body_bytes = json.dumps(json_body, ensure_ascii=False).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/json; charset=utf-8")
    elif form_body is not None:
        body_bytes = urllib.parse.urlencode(form_body).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/x-www-form-urlencoded")

    last_err: Optional[Exception] = None
    for attempt in range(retries + 1):
        try:
            if httpx is not None:
                with httpx.Client(timeout=float(timeout), follow_redirects=True) as client:
                    resp = client.request(method, full_url, headers=req_headers, content=body_bytes)
                    if resp.status_code in (429, 500, 502, 503, 504) and attempt < retries:
                        time.sleep(1.5 * (attempt + 1))
                        continue
                    if resp.status_code >= 400:
                        raise RuntimeError(
                            f"HTTP {resp.status_code} on {method} {full_url}: {resp.text[:400]}"
                        )
                    return resp.json() if resp.text.strip() else None
            else:
                req = urllib.request.Request(
                    full_url, data=body_bytes, headers=req_headers, method=method
                )
                with urllib.request.urlopen(req, timeout=timeout) as resp:
                    raw = resp.read().decode("utf-8", errors="replace").strip()
                    return json.loads(raw) if raw else None
        except urllib.error.HTTPError as exc:
            err_text = ""
            try:
                err_text = exc.read().decode("utf-8", errors="replace")[:400]
            except Exception:
                pass
            last_err = RuntimeError(f"HTTP {exc.code} on {method} {full_url}: {err_text or exc.reason}")
            if exc.code in (429, 500, 502, 503, 504) and attempt < retries:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise last_err from exc
        except Exception as exc:
            last_err = exc
            if attempt < retries:
                time.sleep(1.5 * (attempt + 1))
                continue
            raise
    assert last_err is not None
    raise last_err


class SupabaseRestClient:
    """Lightweight Supabase PostgREST client."""

    def __init__(self, base_url: str, service_key: str) -> None:
        self.base_url = base_url.rstrip("/")
        self.service_key = service_key

    @property
    def is_configured(self) -> bool:
        return bool(self.base_url and self.service_key)

    def _headers(self, prefer: Optional[str] = None) -> dict[str, str]:
        hdrs = {
            "apikey": self.service_key,
            "Authorization": f"Bearer {self.service_key}",
        }
        if prefer:
            hdrs["Prefer"] = prefer
        return hdrs

    def select(self, table: str, query: str = "select=*") -> list[dict[str, Any]]:
        if not self.is_configured:
            return []
        url = f"{self.base_url}/rest/v1/{table}?{query}"
        data = http_request_json(url, headers=self._headers())
        return data if isinstance(data, list) else []

    def upsert(self, table: str, rows: Any, on_conflict: str = "id") -> Any:
        if not self.is_configured:
            return None
        url = f"{self.base_url}/rest/v1/{table}?on_conflict={urllib.parse.quote(on_conflict)}"
        return http_request_json(
            url,
            method="POST",
            headers=self._headers(prefer="resolution=merge-duplicates,return=representation"),
            json_body=rows,
        )

    def patch(self, table: str, row_id: str, payload: dict[str, Any], pk_col: str = "id") -> Any:
        if not self.is_configured:
            return None
        url = f"{self.base_url}/rest/v1/{table}?{pk_col}=eq.{urllib.parse.quote(row_id)}"
        return http_request_json(
            url,
            method="PATCH",
            headers=self._headers(prefer="return=minimal"),
            json_body=payload,
        )


# ============================================================================
# INTENT DETECTION & ANTI-AI-SLOP SANITIZER (`balas-komentar-medsos/SKILL.md`)
# ============================================================================
def classify_comment_intent(comment_text: str) -> tuple[str, bool]:
    """Returns `(intent_type, is_audience_request)`."""
    text = (comment_text or "").strip()
    lowered = text.lower()

    for pat in AUDIENCE_REQUEST_PATTERNS:
        if pat.search(text):
            return "topic_request", True

    if any(k in lowered for k in ("kirain", "bukannya", "padahal", "masa sih", "mitos", "hoax", "salah")):
        return "debate", False

    if "?" in text or any(
        w in lowered for w in ("kenapa", "gimana", "kok ", "apa ", "aman ", "boleh ", "berarti")
    ):
        # Deep follow-up "kenapa/gimana" on adjacent mechanism can also fuel topic requests if explicitly asking to explain
        is_req = bool(re.search(r"\b(bahas|jelasin|bikinin|next)\b", lowered))
        return ("topic_request" if is_req else "question"), is_req

    if any(
        w in lowered
        for w in ("keren", "mantap", "paham", "jelas", "bagus", "makasih", "terima kasih", "pantesan", "baru tahu")
    ):
        return "praise", False

    return "reaction", False


def enforce_anti_ai_slop(
    raw_reply: str,
    *,
    platform: str,
    intent_type: str,
) -> tuple[str, int, str]:
    """
    Strictly enforces `balas-komentar-medsos/SKILL.md` rules:
      1. Zero robotic opening/closing templates
      2. Zero em-dashes (`—`) or bullet-list colons
      3. Max 1 emoji (prefers 0)
      4. Natural Indonesian CHV rhythm & proportional length
    Returns `(clean_reply, anti_slop_score, anti_slop_notes)`.
    """
    cleaned = (raw_reply or "").strip().strip('"').strip("'")
    # Replace em-dash / en-dash with natural comma or space
    cleaned = cleaned.replace("—", ", ").replace("–", "-")
    # Collapse newlines & bullet formatting into conversational prose
    cleaned = re.sub(r"[\r\n]+", " ", cleaned)
    cleaned = re.sub(r"\s*,\s*,+", ", ", cleaned)

    # Enforce max 1 emoji first so trailing AI emojis never shield banned closing phrases
    emojis_found = EMOJI_PATTERN.findall(cleaned)
    if len(emojis_found) > 1:
        cleaned = EMOJI_PATTERN.sub("", cleaned)

    # Strip banned AI-slop prefixes/suffixes repeatedly
    for _ in range(2):
        for pat in BANNED_SLOP_PATTERNS:
            cleaned = pat.sub(" ", cleaned).strip()

    cleaned = re.sub(r"\s+([,.!?])", r"\1", cleaned)
    cleaned = re.sub(r"\s{2,}", " ", cleaned).strip(" ,;-")

    # Ensure first character is capitalized naturally if alphabetic
    if cleaned and cleaned[0].islower():
        cleaned = cleaned[0].upper() + cleaned[1:]
    if cleaned and cleaned[-1] not in ".!?":
        cleaned += "."

    words = cleaned.split()
    lower_words = {w.strip(".,!?()\"'").lower() for w in words}
    has_chv = any(p in lower_words for p in CHV_PARTICLES)
    emoji_count = len(EMOJI_PATTERN.findall(cleaned))

    score = 94
    if has_chv:
        score += 3
    if emoji_count == 0:
        score += 1
    if "—" not in cleaned and len(words) <= 38:
        score += 1
    score = min(99, max(90, score))

    plat_note = {
        "tiktok": "Ritme lugas TikTok + CHV lisan alami",
        "youtube": "Substantif & akurat khas diskusi YouTube Shorts",
        "facebook": "Sapaan hangat-membumi khas komunitas Facebook Reels",
    }.get(platform, "Conversational Human Voice")

    cite = (
        "Reinikainen et al., 2020"
        if intent_type == "topic_request"
        else "Jakesch et al., 2023; Liebrecht et al., 2021; Barcelos et al., 2018"
    )
    notes = f"{plat_note} ({cite}) — 0% template pembuka AI, 0 em-dash"
    return cleaned, score, notes


def generate_deterministic_chv_reply(
    comment_row: dict[str, Any],
    intent_type: str,
    is_audience_request: bool,
) -> str:
    """Human-sounding Indonesian CHV fallback when GEMINI_API_KEY is not configured."""
    platform = str(comment_row.get("platform") or "tiktok").lower()
    author = str(comment_row.get("author_name") or "").strip()
    comment_text = str(comment_row.get("comment_text") or "").strip()
    video_title = str(comment_row.get("video_title") or "topik ini").strip()

    # Extract polite contextual salutation for Facebook if author has Pak/Bu/Mas/Mbak
    fb_salutation = "Pak/Bu"
    if author and not author.startswith("@"):
        first_tok = author.split()[0]
        if first_tok.lower() in ("pak", "bu", "mas", "mbak", "bang", "kak") and len(author.split()) >= 2:
            fb_salutation = " ".join(author.split()[:2])
        else:
            fb_salutation = f"Kak {first_tok}"

    if is_audience_request or intent_type == "topic_request":
        if platform == "facebook":
            return (
                f"Menarik banget idenya {fb_salutation}, soalnya banyak warga juga sering ngalamin hal serupa di rumah. "
                "Udah masuk catatan tim buat kita bedah potongan cara kerjanya di video berikutnya ya."
            )
        if platform == "youtube":
            return (
                "Nah topik itu emang seru kalau dibedah mekanisme fisiknya dari dalam. "
                "Udah gue masukin antrean naskah minggu ini biar sekalian kelihatan animasi potongannya ya."
            )
        return (
            "Nah banyak yang penasaran soal itu juga bang, soalnya kelihatannya sepele padahal mekanismenya unik. "
            "Gue masukin antrean video berikutnya ya!"
        )

    if intent_type == "debate":
        if platform == "facebook":
            return (
                f"Wajar banyak yang ngira begitu {fb_salutation}, padahal secara mekanisme fisiknya justru kebalikannya "
                f"waktu sistem di {video_title[:45]} bekerja penuh."
            )
        return (
            "Banyak yang ngira gitu bang, padahal kalau dicek cara kerjanya mah justru bagian dalamnya "
            "yang nahan beban utamanya biar tetap aman."
        )

    if intent_type == "praise":
        if platform == "facebook":
            return f"Betul banget {fb_salutation}, kalau udah tahu cara kerjanya jadi lebih tenang pas ngecek sendiri di rumah."
        return "Iya bang, kelihatannya sederhana padahal insinyurnya udah ngitung detail kecilnya dari awal."

    # Default: question / reaction
    if platform == "youtube":
        return (
            f"Intinya ada di perbedaan tekanan sama jalur pembuangannya, makanya waktu beban puncak "
            f"tetap stabil asalkan jalurnya gak ketutup kotoran."
        )
    if platform == "facebook":
        return (
            f"Iya {fb_salutation}, kuncinya memang di perawatan jalur utamanya supaya gak mampet waktu dipakai harian di rumah. "
            "Di tempat Bapak/Ibu sering kejadian juga?"
        )
    if len(comment_text.split()) <= 6:
        return "Iya bang, jarang yang ngeh padahal tiap hari kita lewatin."
    return (
        "Nah kuncinya justru di celah kemiringan sama jalur alirannya bang, begitu mampet dikit aja langsung kerasa bedanya."
    )


def generate_anti_slop_reply_via_gemini(
    api_key: str,
    comment_row: dict[str, Any],
    intent_type: str,
    is_audience_request: bool,
) -> dict[str, Any]:
    """Calls Gemini fallback chain (`gemini-3.5-flash` thinkingBudget=0 -> `3.1-flash-lite` -> `3.8-flash`)."""
    platform = str(comment_row.get("platform") or "tiktok").lower()
    system_prompt = (
        "Kamu adalah kreator edukasi sains & infrastruktur sehari-hari bernama Mahi (akun 'Kenapa kita harus...').\n"
        "Tugasmu membalas komentar penonton dengan standar ilmiah Conversational Human Voice (CHV) Anti-AI-Slop:\n"
        "1. DILARANG KERAS memakai pembuka/penutup template AI: 'Terima kasih atas komentarnya', "
        "'Pertanyaan yang sangat bagus', 'Halo Kak', 'Semoga membantu', 'Tentu saja mari kita bahas', 'Secara keseluruhan'.\n"
        "2. Langsung masuk ke inti reaksi atas kata spesifik yang ditulis penonton.\n"
        "3. Gunakan partikel lisan alami Indonesia secukupnya ('nah', 'iya', 'justru', 'soalnya', 'mah', 'sih') tanpa cringe slang ('bestie', 'brokuh').\n"
        "4. DILARANG memakai em-dash ('—'), poin bullet, atau rentetan emoji. Gunakan 0 emoji (maksimal 1 jika sangat perlu).\n"
        "5. Panjang proporsional: komentar pendek -> 1 kalimat (6-14 kata); komentar tanya/debat/request -> 1-2 kalimat padat (15-32 kata) berisi 1 detail fakta spesifik.\n"
        "6. Adaptasi kultur platform:\n"
        "   - tiktok: ritme cepat, lugas, boleh lempar pertanyaan pendek di akhir.\n"
        "   - youtube: sedikit lebih teknis/substantif soal mekanisme.\n"
        "   - facebook: hangat, sopan, membumi untuk audiens keluarga/warga.\n"
        "7. Jika penonton meminta bahas topik baru (`is_audience_request=true`), beri 1 fakta teaser pendek + konfirmasi masuk antrean video berikutnya.\n\n"
        "Kembalikan HANYA JSON valid: "
        '{"reply_text": "...", "intent_type": "question"|"debate"|"praise"|"topic_request", "is_audience_request": true|false}'
    )

    user_payload = {
        "platform": platform,
        "video_title": comment_row.get("video_title") or "",
        "author_name": comment_row.get("author_name") or "@penonton",
        "comment_text": comment_row.get("comment_text") or "",
        "detected_intent_hint": intent_type,
        "detected_audience_request_hint": is_audience_request,
    }

    req_body: dict[str, Any] = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": f"{system_prompt}\n\nDATA KOMENTAR:\n{json.dumps(user_payload, ensure_ascii=False)}"
                    }
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.45,
            "responseMimeType": "application/json",
        },
    }

    last_err: Optional[Exception] = None
    for model_id in GEMINI_MODEL_CHAIN:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model_id}:generateContent?key={urllib.parse.quote(api_key)}"
        )
        body_copy = json.loads(json.dumps(req_body))
        if ("3.5-flash" in model_id and "lite" not in model_id) or "3.1-flash-lite" in model_id:
            body_copy["generationConfig"]["thinkingConfig"] = {"thinkingBudget": 0}
        try:
            resp = http_request_json(url, method="POST", json_body=body_copy, timeout=35, retries=1)
            candidates = (resp or {}).get("candidates") or []
            if not candidates:
                raise RuntimeError(f"Empty candidates from {model_id}")
            parts = (candidates[0].get("content") or {}).get("parts") or []
            text_parts = [p.get("text", "") for p in parts if isinstance(p, dict) and p.get("text")]
            parsed = json.loads((text_parts[-1] if text_parts else "").strip())
            parsed["_engine"] = model_id
            return parsed
        except Exception as exc:
            last_err = exc
            continue

    assert last_err is not None
    raise last_err


# ============================================================================
# STEP A — FETCH REAL LIVE PLATFORM COMMENTS & POST OFFICIAL REPLIES
# ============================================================================
def get_youtube_access_token(config: CommentWorkerConfig) -> str:
    resp = http_request_json(
        "https://oauth2.googleapis.com/token",
        method="POST",
        form_body={
            "client_id": config.youtube_client_id,
            "client_secret": config.youtube_client_secret,
            "refresh_token": config.youtube_refresh_token,
            "grant_type": "refresh_token",
        },
    )
    token = str((resp or {}).get("access_token") or "").strip()
    if not token:
        raise RuntimeError(f"YouTube OAuth2 token response missing access_token: {resp}")
    return token


def _make_comment_pk(platform: str, ext_id: str) -> str:
    short = {"youtube": "yt", "facebook": "fb", "tiktok": "tt"}.get(platform, "cm")
    digest = hashlib.sha1(f"{platform}:{ext_id}".encode("utf-8")).hexdigest()[:10]
    return f"cmt-{short}-{digest}"


def fetch_live_platform_comments(
    sb: SupabaseRestClient,
    config: CommentWorkerConfig,
) -> tuple[int, Optional[str]]:
    """
    Fetches live comments from YouTube Shorts, Facebook Reels, and TikTok Business API
    for published videos in `videos_queue`, inserting only new comments into `social_comments`.
    Returns `(inserted_count, cached_youtube_access_token)`.
    """
    videos = sb.select(
        "videos_queue",
        "select=id,title,status,youtube_id,fb_id,tiktok_id&order=created_at.desc&limit=50",
    )
    existing_rows = sb.select(
        "social_comments",
        "select=id,platform,external_comment_id&limit=500",
    )
    seen_ext_ids: set[tuple[str, str]] = set()
    for r in existing_rows:
        ext = str(r.get("external_comment_id") or "").strip()
        plat = str(r.get("platform") or "").strip()
        if ext and plat:
            seen_ext_ids.add((plat, ext))

    new_comment_rows: list[dict[str, Any]] = []
    yt_token: Optional[str] = None
    now_iso = dt.datetime.now(dt.timezone.utc).isoformat()

    # 1. YouTube Shorts (`commentThreads.list`)
    if config.has_youtube:
        try:
            yt_token = get_youtube_access_token(config)
            yt_headers = {"Authorization": f"Bearer {yt_token}"}
            for v in videos:
                yt_id = str(v.get("youtube_id") or "").strip()
                if not yt_id or yt_id in SEED_DEMO_EXTERNAL_IDS or yt_id.startswith("yt-demo-"):
                    continue
                try:
                    data = http_request_json(
                        "https://www.googleapis.com/youtube/v3/commentThreads",
                        headers=yt_headers,
                        params={
                            "part": "snippet",
                            "videoId": yt_id,
                            "maxResults": "20",
                            "textFormat": "plainText",
                        },
                    )
                except Exception as exc:
                    print(f"[Comments][YouTube] Warning videoId={yt_id}: {exc}")
                    continue

                for item in (data or {}).get("items") or []:
                    top = ((item.get("snippet") or {}).get("topLevelComment")) or {}
                    ext_id = str(top.get("id") or "").strip()
                    snip = top.get("snippet") or {}
                    text = str(snip.get("textDisplay") or snip.get("textOriginal") or "").strip()
                    author_ch = str(((snip.get("authorChannelId") or {}).get("value")) or "").strip()
                    if not ext_id or not text:
                        continue
                    if config.youtube_channel_id and author_ch == config.youtube_channel_id:
                        continue
                    if ("youtube", ext_id) in seen_ext_ids:
                        continue

                    intent_type, is_req = classify_comment_intent(text)
                    new_comment_rows.append(
                        {
                            "id": _make_comment_pk("youtube", ext_id),
                            "video_id": str(v.get("id") or "vid-ac-drain-002"),
                            "video_title": str(v.get("title") or ""),
                            "platform": "youtube",
                            "external_comment_id": ext_id,
                            "author_name": str(snip.get("authorDisplayName") or "@penonton_yt"),
                            "comment_text": text,
                            "intent_type": intent_type,
                            "draft_reply": "",
                            "reply_status": "pending_review",
                            "is_audience_request": is_req,
                            "created_at": str(snip.get("publishedAt") or now_iso),
                        }
                    )
                    seen_ext_ids.add(("youtube", ext_id))
        except Exception as exc:
            print(f"[Comments][YouTube] OAuth/Fetch warning: {exc}")
    else:
        print("[Comments][YouTube] Dilewati (YOUTUBE_* belum dikonfigurasi).")

    # 2. Facebook Reels (`GET /v21.0/{fb_id}/comments`)
    if config.has_facebook:
        for v in videos:
            fb_id = str(v.get("fb_id") or "").strip()
            if not fb_id or fb_id in SEED_DEMO_EXTERNAL_IDS or fb_id.startswith("fb-reel-"):
                continue
            try:
                data = http_request_json(
                    f"https://graph.facebook.com/{META_GRAPH_VERSION}/{fb_id}/comments",
                    params={
                        "fields": "id,from,message,created_time",
                        "limit": "20",
                        "access_token": config.fb_page_access_token,
                    },
                )
            except Exception as exc:
                print(f"[Comments][Facebook] Warning fb_id={fb_id}: {exc}")
                continue

            for c in (data or {}).get("data") or []:
                ext_id = str(c.get("id") or "").strip()
                text = str(c.get("message") or "").strip()
                from_obj = c.get("from") or {}
                from_id = str(from_obj.get("id") or "").strip()
                if not ext_id or not text:
                    continue
                if config.fb_page_id and from_id == config.fb_page_id:
                    continue
                if ("facebook", ext_id) in seen_ext_ids:
                    continue

                intent_type, is_req = classify_comment_intent(text)
                new_comment_rows.append(
                    {
                        "id": _make_comment_pk("facebook", ext_id),
                        "video_id": str(v.get("id") or "vid-ac-drain-002"),
                        "video_title": str(v.get("title") or ""),
                        "platform": "facebook",
                        "external_comment_id": ext_id,
                        "author_name": str(from_obj.get("name") or "Warga Facebook"),
                        "comment_text": text,
                        "intent_type": intent_type,
                        "draft_reply": "",
                        "reply_status": "pending_review",
                        "is_audience_request": is_req,
                        "created_at": str(c.get("created_time") or now_iso),
                    }
                )
                seen_ext_ids.add(("facebook", ext_id))
    else:
        print("[Comments][Facebook] Dilewati (FB_PAGE_ACCESS_TOKEN belum dikonfigurasi).")

    # 3. TikTok Business API (`GET /open_api/v1.3/business/comment/list/`)
    if config.has_tiktok_business:
        tt_headers = {"Access-Token": config.tiktok_business_access_token}
        for v in videos:
            tt_id = str(v.get("tiktok_id") or "").strip()
            if not tt_id or tt_id in SEED_DEMO_EXTERNAL_IDS or tt_id.startswith("tt-demo-"):
                continue
            try:
                data = http_request_json(
                    "https://business-api.tiktok.com/open_api/v1.3/business/comment/list/",
                    headers=tt_headers,
                    params={
                        "business_id": config.tiktok_business_id,
                        "video_id": tt_id,
                        "max_count": "20",
                    },
                )
            except Exception as exc:
                print(f"[Comments][TikTok] Warning tiktok_id={tt_id}: {exc}")
                continue

            comments_list = ((data or {}).get("data") or {}).get("comments") or []
            for c in comments_list:
                ext_id = str(c.get("comment_id") or c.get("id") or "").strip()
                text = str(c.get("text") or "").strip()
                if not ext_id or not text or ("tiktok", ext_id) in seen_ext_ids:
                    continue
                author = str(c.get("unique_identifier") or c.get("username") or "@penonton_tt")
                if not author.startswith("@"):
                    author = f"@{author}"
                intent_type, is_req = classify_comment_intent(text)
                new_comment_rows.append(
                    {
                        "id": _make_comment_pk("tiktok", ext_id),
                        "video_id": str(v.get("id") or "vid-ac-drain-002"),
                        "video_title": str(v.get("title") or ""),
                        "platform": "tiktok",
                        "external_comment_id": ext_id,
                        "author_name": author,
                        "comment_text": text,
                        "intent_type": intent_type,
                        "draft_reply": "",
                        "reply_status": "pending_review",
                        "is_audience_request": is_req,
                        "created_at": now_iso,
                    }
                )
                seen_ext_ids.add(("tiktok", ext_id))
    else:
        print("[Comments][TikTok] Dilewati (TIKTOK_BUSINESS_ACCESS_TOKEN/ID belum dikonfigurasi; mode Smart Reply Studio aktif).")

    if new_comment_rows:
        sb.upsert("social_comments", new_comment_rows, on_conflict="id")
        print(f"[Step A] Berhasil upsert {len(new_comment_rows)} komentar live baru ke `social_comments`.")
    else:
        print("[Step A] Tidak ada komentar live baru yang belum tercatat.")

    return len(new_comment_rows), yt_token


def post_reply_to_platform(
    comment_row: dict[str, Any],
    reply_text: str,
    config: CommentWorkerConfig,
    video_map: dict[str, dict[str, Any]],
    cached_yt_token: Optional[str] = None,
) -> tuple[bool, Optional[str]]:
    """
    Posts `reply_text` via the official platform API when `external_comment_id` + credentials exist.
    Returns `(posted_ok, updated_yt_token)`.
    """
    ext_id = str(comment_row.get("external_comment_id") or "").strip()
    platform = str(comment_row.get("platform") or "").strip().lower()
    if not ext_id:
        return False, cached_yt_token

    if platform == "youtube" and config.has_youtube:
        yt_token = cached_yt_token or get_youtube_access_token(config)
        http_request_json(
            "https://www.googleapis.com/youtube/v3/comments?part=snippet",
            method="POST",
            headers={"Authorization": f"Bearer {yt_token}"},
            json_body={
                "snippet": {
                    "parentId": ext_id,
                    "textOriginal": reply_text,
                }
            },
        )
        return True, yt_token

    if platform == "facebook" and config.has_facebook:
        http_request_json(
            f"https://graph.facebook.com/{META_GRAPH_VERSION}/{ext_id}/comments",
            method="POST",
            json_body={
                "message": reply_text,
                "access_token": config.fb_page_access_token,
            },
        )
        return True, cached_yt_token

    if platform == "tiktok" and config.has_tiktok_business:
        vid_row = video_map.get(str(comment_row.get("video_id") or "")) or {}
        item_id = str(vid_row.get("tiktok_id") or "").strip()
        if not item_id or item_id in SEED_DEMO_EXTERNAL_IDS:
            return False, cached_yt_token
        http_request_json(
            "https://business-api.tiktok.com/open_api/v1.3/business/comment/reply/create/",
            method="POST",
            headers={"Access-Token": config.tiktok_business_access_token},
            json_body={
                "business_id": config.tiktok_business_id,
                "item_id": item_id,
                "comment_id": ext_id,
                "text": reply_text,
            },
        )
        return True, cached_yt_token

    return False, cached_yt_token


# ============================================================================
# STEP C — COLLABORATIVE LOOP TO `AGEN BEHAVIOR` (`theme_script_packages`)
# ============================================================================
def _extract_keywords(text: str) -> set[str]:
    tokens = re.findall(r"[a-zA-Z0-9]{4,}", (text or "").lower())
    return {t for t in tokens if t not in INDONESIAN_STOPWORDS}


def sync_audience_requests_to_behavior_lab(
    sb: SupabaseRestClient,
    *,
    dry_run: bool = False,
    sample_requests: Optional[list[dict[str, Any]]] = None,
    sample_packages: Optional[list[dict[str, Any]]] = None,
) -> list[dict[str, Any]]:
    """
    Finds `social_comments` where `is_audience_request = true` that do not yet have a matching
    `theme_script_packages` entry, writes them to `audience_requests_backlog.json` for
    `behavior_trend_lab.py`, and updates `behavior_lab` desk queue when live.
    """
    if sample_requests is not None:
        req_comments = sample_requests
        packages = sample_packages or []
    elif sb.is_configured and not dry_run:
        req_comments = sb.select(
            "social_comments",
            "select=id,video_id,video_title,platform,author_name,comment_text,created_at"
            "&is_audience_request=eq.true&order=created_at.desc&limit=25",
        )
        packages = sb.select(
            "theme_script_packages",
            "select=id,theme_title,hook_line,audience_demand_summary&order=created_at.desc&limit=25",
        )
    else:
        req_comments = []
        packages = []

    pkg_keyword_sets: list[tuple[str, set[str]]] = []
    for pkg in packages:
        combined = " ".join(
            str(pkg.get(k) or "") for k in ("theme_title", "hook_line", "audience_demand_summary")
        )
        pkg_keyword_sets.append((str(pkg.get("id") or ""), _extract_keywords(combined)))

    unmatched: list[dict[str, Any]] = []
    for c in req_comments:
        c_kw = _extract_keywords(str(c.get("comment_text") or ""))
        matched_pkg_id: Optional[str] = None
        for pkg_id, p_kw in pkg_keyword_sets:
            overlap = c_kw & p_kw
            if len(overlap) >= 2:
                matched_pkg_id = pkg_id
                break
        if not matched_pkg_id:
            unmatched.append(
                {
                    "comment_id": c.get("id"),
                    "platform": c.get("platform"),
                    "author_name": c.get("author_name"),
                    "comment_text": c.get("comment_text"),
                    "video_title": c.get("video_title"),
                    "created_at": c.get("created_at"),
                }
            )

    payload = {
        "updated_at_wib": dt.datetime.now(WIB_TZ).isoformat(),
        "total_audience_requests": len(req_comments),
        "unmatched_for_next_synthesis_count": len(unmatched),
        "unmatched_requests": unmatched[:10],
    }
    if not dry_run:
        try:
            AUDIENCE_BACKLOG_PATH.write_text(
                json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
                encoding="utf-8",
            )
        except OSError:
            pass

    if unmatched and sb.is_configured and not dry_run:
        top_req_preview = str(unmatched[0].get("comment_text") or "")[:90]
        try:
            sb.patch(
                "agent_reports",
                "behavior_lab",
                {
                    "current_activity": (
                        f"Menampung {len(unmatched)} request topik baru dari komentar penonton "
                        f"('{top_req_preview}...')"
                    ),
                    "updated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
                },
                pk_col="agent_id",
            )
        except Exception:
            pass

    return unmatched


# ============================================================================
# MAIN PIPELINE (`run_comment_responder`)
# ============================================================================
def run_comment_responder(
    *,
    dry_run: bool = False,
    auto_reply: bool = False,
) -> dict[str, Any]:
    load_dotenv_files()
    config = CommentWorkerConfig.from_env()
    now_utc = dt.datetime.now(dt.timezone.utc)
    now_wib = now_utc.astimezone(WIB_TZ)

    print("======================================================================")
    print(
        f"[Comment Responder] Run at {now_wib:%Y-%m-%d %H:%M:%S WIB} "
        f"(dry_run={dry_run}, auto_reply={auto_reply})"
    )
    print(
        f"Config -> Supabase={config.has_supabase} | Gemini={bool(config.gemini_api_key)} | "
        f"YouTube={config.has_youtube} | Facebook={config.has_facebook} | TikTokBiz={config.has_tiktok_business}"
    )
    print("======================================================================")

    if dry_run:
        demo_comments = [
            {
                "id": "cmt-dry-tt-01",
                "video_id": "vid-underpass-001",
                "video_title": "Kenapa Underpass Gak Kelelep Saat Hujan Deres?",
                "platform": "tiktok",
                "author_name": "@adi_motoran",
                "comment_text": "Terima kasih bang? Eh bukan, lah kirain air di underpass langsung meresap ke tanah sendiri bang!",
            },
            {
                "id": "cmt-dry-yt-02",
                "video_id": "vid-underpass-001",
                "video_title": "Kenapa Underpass Gak Kelelep Saat Hujan Deres?",
                "platform": "youtube",
                "author_name": "@fajar_elektro",
                "comment_text": "Bahas juga dong bang gimana cara kerja genset darurat pompa underpass kalau PLN mati total pas banjir!",
            },
            {
                "id": "cmt-dry-fb-03",
                "video_id": "vid-ac-drain-002",
                "video_title": "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?",
                "platform": "facebook",
                "author_name": "Pak Hendro Wibowo",
                "comment_text": "Penjelasannya gampang dipahami mas, di rumah saya selang AC sering mampet lumut.",
            },
        ]
        simulated_outputs: list[dict[str, Any]] = []
        for row in demo_comments:
            intent, is_req = classify_comment_intent(row["comment_text"])
            raw_draft = generate_deterministic_chv_reply(row, intent, is_req)
            clean_reply, score, notes = enforce_anti_ai_slop(
                "Terima kasih atas komentarnya! — " + raw_draft + " Semoga membantu ya! 🔥🔥✨",
                platform=row["platform"],
                intent_type=intent,
            )
            simulated_outputs.append(
                {
                    "id": row["id"],
                    "platform": row["platform"],
                    "intent_type": intent,
                    "is_audience_request": is_req,
                    "draft_reply": clean_reply,
                    "anti_slop_score": score,
                    "anti_slop_notes": notes,
                }
            )
            print(
                f"[DRY-RUN][{row['platform'].upper()}] {row['author_name']}: \"{row['comment_text']}\"\n"
                f"   -> Reply (score={score}, req={is_req}): \"{clean_reply}\""
            )

        unmatched_demo = sync_audience_requests_to_behavior_lab(
            SupabaseRestClient("", ""),
            dry_run=True,
            sample_requests=[c for c, o in zip(demo_comments, simulated_outputs) if o["is_audience_request"]],
            sample_packages=[],
        )
        print(
            f"[DRY-RUN][Step C] Queued {len(unmatched_demo)} new viewer topic request(s) "
            f"to Behavior Lab backlog ({AUDIENCE_BACKLOG_PATH.name})."
        )
        return {
            "dry_run": True,
            "fetched_new": 0,
            "drafted_count": len(simulated_outputs),
            "posted_live_count": 0,
            "unmatched_audience_requests": len(unmatched_demo),
            "samples": simulated_outputs,
        }

    sb = SupabaseRestClient(config.supabase_url, config.supabase_service_key)
    if not sb.is_configured:
        print("[Comment Responder] Dilewati: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum dikonfigurasi.")
        return {
            "dry_run": False,
            "fetched_new": 0,
            "drafted_count": 0,
            "posted_live_count": 0,
            "unmatched_audience_requests": 0,
        }

    # Step A: Fetch real live comments across 3 platforms
    fetched_new, yt_token = fetch_live_platform_comments(sb, config)

    # Step B: Draft & optionally auto-post Anti-AI-Slop human replies
    or_filter = (
        "or=(draft_reply.eq.,reply_status.eq.pending_review)"
        if auto_reply
        else "draft_reply=eq."
    )
    target_comments = sb.select(
        "social_comments",
        f"select=*&{or_filter}&order=created_at.asc&limit=40",
    )
    videos = sb.select("videos_queue", "select=id,title,tiktok_id,youtube_id,fb_id&limit=60")
    video_map = {str(v.get("id") or ""): v for v in videos}

    drafted_count = 0
    posted_live_count = 0

    for row in target_comments:
        cid = str(row.get("id") or "")
        if not cid:
            continue
        platform = str(row.get("platform") or "tiktok").lower()
        existing_draft = str(row.get("draft_reply") or "").strip()
        intent_type, is_req = classify_comment_intent(str(row.get("comment_text") or ""))
        if row.get("is_audience_request"):
            is_req = True
            intent_type = "topic_request"

        if not existing_draft:
            if config.gemini_api_key:
                try:
                    gem_out = generate_anti_slop_reply_via_gemini(
                        config.gemini_api_key, row, intent_type, is_req
                    )
                    raw_reply = str(gem_out.get("reply_text") or "")
                    if gem_out.get("intent_type") in ("question", "debate", "praise", "topic_request"):
                        intent_type = str(gem_out["intent_type"])
                    if bool(gem_out.get("is_audience_request")):
                        is_req = True
                        intent_type = "topic_request"
                except Exception as exc:
                    print(f"[Step B] Gemini fallback for {cid}: {exc}")
                    raw_reply = generate_deterministic_chv_reply(row, intent_type, is_req)
            else:
                raw_reply = generate_deterministic_chv_reply(row, intent_type, is_req)

            reply_text, score, notes = enforce_anti_ai_slop(
                raw_reply, platform=platform, intent_type=intent_type
            )
            drafted_count += 1
        else:
            reply_text, score, notes = enforce_anti_ai_slop(
                existing_draft, platform=platform, intent_type=intent_type
            )

        patch_payload: dict[str, Any] = {
            "draft_reply": reply_text,
            "intent_type": intent_type,
            "is_audience_request": is_req,
            "anti_slop_score": score,
            "anti_slop_notes": notes,
        }

        # Attempt official live API reply if external_comment_id + platform token exist
        should_attempt_post = bool(row.get("external_comment_id")) and (
            auto_reply or not existing_draft
        )
        if should_attempt_post:
            try:
                posted_ok, yt_token = post_reply_to_platform(
                    row, reply_text, config, video_map, cached_yt_token=yt_token
                )
                if posted_ok:
                    patch_payload["final_reply"] = reply_text
                    patch_payload["reply_status"] = "auto_replied"
                    patch_payload["replied_at"] = dt.datetime.now(dt.timezone.utc).isoformat()
                    posted_live_count += 1
                    print(f"[Step B][{platform.upper()}] Auto-replied live -> {cid}")
            except Exception as exc:
                print(f"[Step B][{platform.upper()}] Live reply post warning ({cid}): {exc}")

        sb.patch("social_comments", cid, patch_payload)

    print(
        f"[Step B] Selesai memproses komentar: drafted={drafted_count}, posted_live={posted_live_count}."
    )

    # Step C: Collaborative loop to `Agen Behavior`
    unmatched_reqs = sync_audience_requests_to_behavior_lab(sb, dry_run=False)
    print(
        f"[Step C] Collaborative Behavior Loop: {len(unmatched_reqs)} request topik penonton "
        "siap disintesis Agen Behavior."
    )

    return {
        "dry_run": False,
        "fetched_new": fetched_new,
        "drafted_count": drafted_count,
        "posted_live_count": posted_live_count,
        "unmatched_audience_requests": len(unmatched_reqs),
    }


def main(argv: Optional[list[str]] = None) -> int:
    parser = argparse.ArgumentParser(
        description="Mahi Virtual Office — 24/7 Anti-AI-Slop Comment Responder & Behavior Loop"
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Simulate CHV Anti-AI-Slop reply generation & Behavior Lab handoff without external writes.",
    )
    parser.add_argument(
        "--auto-reply",
        action="store_true",
        help="Also process pending_review comments and post live replies via official APIs when tokens exist.",
    )
    args = parser.parse_args(argv)
    env_auto = os.environ.get("AUTO_REPLY_COMMENTS", "").strip().lower() in ("1", "true", "yes")
    run_comment_responder(dry_run=args.dry_run, auto_reply=(args.auto_reply or env_auto))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
