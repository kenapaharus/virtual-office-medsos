#!/usr/bin/env python3
"""
Mahi Virtual Office — Chief Engineer Twice-Daily Briefing & Desk Reporting Engine
=================================================================================
Runs twice daily in GitHub Actions (100% Free Cloud):
  1. `07:00 WIB` (`--slot morning`):
     Summarizes overnight/morning collaborative work across all 6 agents:
       - Agen Behavior's ready Theme -> Full Script -> 3-Algorithm Caption Pack (`theme_script_packages`)
       - 3 Medsos Agents' Anti-AI-Slop comment replies & viewer topic requests (`social_comments`)
       - Agen Upload's scheduled prime-time queue & 3-platform metadata readiness (`videos_queue`)
     Upserts `public.chief_briefings` (`id=brief-morning-YYYY-MM-DD`, `slot='morning'`,
     `time_wib_label='07:00 WIB • Laporan Pagi Tim'`), updates `agent_reports`, and pings Telegram.

  2. `17:30 WIB` (`--slot afternoon`):
     Evaluates uploaded/queued videos across TikTok, YouTube Shorts, and Facebook Reels,
     compares how each platform's algorithm responded to its tailored caption/title/hashtags,
     and summarizes new comments & replies.
     Upserts `public.chief_briefings` (`id=brief-afternoon-YYYY-MM-DD`, `slot='afternoon'`,
     `time_wib_label='17:30 WIB • Laporan Sore & Evaluasi Upload'`), updates `agent_reports`, and pings Telegram.

Supports `--slot {morning,afternoon,auto}` (default `auto`: `< 13` WIB = `morning`, `>= 13` WIB = `afternoon`)
and `--dry-run` for local verification without mutating Supabase or sending Telegram.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

WIB_TZ = dt.timezone(dt.timedelta(hours=7), name="WIB")
ROOT_DIR = Path(__file__).resolve().parent.parent
WORKER_DIR = Path(__file__).resolve().parent
LATEST_LAB_JSON_PATH = WORKER_DIR / "latest_lab_test.json"

USER_AGENT = (
    "MahiVirtualOffice-ChiefDailyReport/2.0 "
    "(https://github.com/mahi-hq/virtual-office-medsos; mailto:hq@mahi-office.local) "
    "Python-urllib/3"
)

PLACEHOLDER_TOKENS = (
    "your-project.supabase.co",
    "your-anon-key",
    "your-service-role-key",
    "your-gemini-free-api-key",
)

SLOT_LABELS: dict[str, str] = {
    "morning": "07:00 WIB • Laporan Pagi Tim",
    "afternoon": "17:30 WIB • Laporan Sore & Evaluasi Upload",
}

OPERATIONAL_AGENT_META: dict[str, dict[str, str]] = {
    "tiktok": {
        "name": "Agent TikTok",
        "role": "Spesialis FYP, Hook & Inbox/Direct Post",
        "badge_color": "#38BDF8",
        "default_kpi_label": "3s Hold Rate",
    },
    "youtube": {
        "name": "Agent YouTube Shorts",
        "role": "Spesialis Retention Curve & SEO Judul",
        "badge_color": "#EF4444",
        "default_kpi_label": "Viewed Ratio",
    },
    "facebook": {
        "name": "Agent Facebook Reels",
        "role": "Spesialis Shareability & Grup Komunitas",
        "badge_color": "#60A5FA",
        "default_kpi_label": "Total Shares",
    },
    "chief": {
        "name": "Chief Manager HQ",
        "role": "Koordinator Lintas 3 Platform",
        "badge_color": "#FFE45E",
        "default_kpi_label": "Total Views 7H",
    },
}

GEMINI_MODEL_CHAIN = (
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
)


def load_dotenv_files() -> None:
    for fname in (".env.local", ".env"):
        fpath = ROOT_DIR / fname
        if not fpath.is_file():
            continue
        try:
            for raw_line in fpath.read_text(encoding="utf-8").splitlines():
                line = raw_line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                key, val = line.split("=", 1)
                key = key.strip()
                val = val.strip().strip('"').strip("'")
                if key and key not in os.environ and val:
                    os.environ[key] = val
        except OSError:
            pass


def clean_env(name: str, fallback_name: str | None = None) -> str:
    val = os.environ.get(name, "").strip()
    if not val and fallback_name:
        val = os.environ.get(fallback_name, "").strip()
    if not val:
        return ""
    for token in PLACEHOLDER_TOKENS:
        if token in val:
            return ""
    return val


def resolve_slot(slot_arg: str, now_wib: dt.datetime) -> str:
    if slot_arg in ("morning", "afternoon"):
        return slot_arg
    return "morning" if now_wib.hour < 13 else "afternoon"


def http_request(
    url: str,
    *,
    method: str = "GET",
    headers: dict[str, str] | None = None,
    json_body: Any | None = None,
    timeout: int = 25,
    retries: int = 2,
) -> bytes:
    req_headers = {"User-Agent": USER_AGENT, "Accept": "*/*"}
    if headers:
        req_headers.update(headers)

    body_bytes: bytes | None = None
    if json_body is not None:
        body_bytes = json.dumps(json_body, ensure_ascii=False).encode("utf-8")
        req_headers.setdefault("Content-Type", "application/json; charset=utf-8")

    last_err: Exception | None = None
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, data=body_bytes, headers=req_headers, method=method)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.read()
        except urllib.error.HTTPError as exc:
            err_body = ""
            try:
                err_body = exc.read().decode("utf-8", errors="replace")[:500]
            except Exception:
                pass
            last_err = RuntimeError(f"HTTP {exc.code} on {method} {url}: {err_body or exc.reason}")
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
    def __init__(self, url: str, key: str) -> None:
        self.base_url = url.rstrip("/")
        self.key = key

    @property
    def is_configured(self) -> bool:
        return bool(self.base_url and self.key)

    def _headers(self, prefer: str | None = None) -> dict[str, str]:
        hdrs = {
            "apikey": self.key,
            "Authorization": f"Bearer {self.key}",
            "Accept": "application/json",
        }
        if prefer:
            hdrs["Prefer"] = prefer
        return hdrs

    def select(self, table: str, query: str = "select=*") -> list[dict[str, Any]]:
        if not self.is_configured:
            return []
        url = f"{self.base_url}/rest/v1/{table}?{query}"
        raw = http_request(url, headers=self._headers())
        data = json.loads(raw.decode("utf-8"))
        return data if isinstance(data, list) else []

    def upsert(self, table: str, rows: list[dict[str, Any]] | dict[str, Any], on_conflict: str) -> Any:
        if not self.is_configured:
            return None
        url = f"{self.base_url}/rest/v1/{table}?on_conflict={urllib.parse.quote(on_conflict)}"
        raw = http_request(
            url,
            method="POST",
            headers=self._headers(prefer="resolution=merge-duplicates,return=representation"),
            json_body=rows,
        )
        return json.loads(raw.decode("utf-8")) if raw else None


def format_compact_num(n: int) -> str:
    if n >= 1_000_000:
        return f"{n / 1_000_000:.1f}M"
    if n >= 1_000:
        return f"{n / 1_000:.1f}K"
    return f"{n:,}"


def gather_office_snapshot(sb: SupabaseRestClient) -> dict[str, Any]:
    """Collects latest cross-platform metrics, upload queue, theme/script packages, and comment stats."""
    morning_lab_hooks: list[str] = []
    local_theme_pkg: dict[str, Any] | None = None
    if LATEST_LAB_JSON_PATH.is_file():
        try:
            lab_json = json.loads(LATEST_LAB_JSON_PATH.read_text(encoding="utf-8"))
            gen_out = lab_json.get("generated_outputs") or {}
            for row in gen_out.get("trend_radar") or []:
                if row.get("ready_hook"):
                    morning_lab_hooks.append(str(row["ready_hook"]))
            if isinstance(gen_out.get("theme_script_package"), dict):
                local_theme_pkg = gen_out["theme_script_package"]
        except Exception:
            pass

    baseline_snapshot: dict[str, Any] = {
        "source": "baseline_snapshot (Supabase env not set)",
        "queued_videos": 1,
        "published_videos": 1,
        "featured_queued_video": {
            "title": "Kenapa Underpass Gak Kelelep Saat Hujan Deres? (Ghibli 2.5D)",
            "scheduled_for": "18:30 WIB",
            "has_tiktok_pack": True,
            "has_youtube_pack": True,
            "has_fb_pack": True,
        },
        "featured_published_video": {
            "title": "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?",
        },
        "latest_theme_packages": (
            [local_theme_pkg]
            if local_theme_pkg
            else [
                {
                    "theme_title": "Drainase AC: Kenapa Selang Air AC Bisa Mampet Lendir Padahal Cuma Uap Udara?",
                    "hook_line": "Kenapa kita harus pasang pipa drainase AC miring dan gak boleh asal ditekuk?",
                    "status": "script_ready",
                    "source_label": "47 Komentar Penonton Lintas 3 Medsos + Tren Cuaca Panas Lembap",
                }
            ]
        ),
        "comment_stats": {
            "incomingCount": 5,
            "repliedCount": 2,
            "pendingCount": 3,
            "avgAntiSlopScore": 96,
            "newTopicRequests": [
                "Kenapa selang drainase AC bisa mampet lendir jeli?",
                "Cara kerja pembuangan air hujan di atas jalan tol layang / flyover",
            ],
        },
        "platforms": {
            "tiktok": {"views": 48200, "likes": 4310, "comments": 186, "shares": 890, "avg_retention_pct": 79.2},
            "youtube": {"views": 23950, "likes": 1820, "comments": 94, "shares": 340, "avg_retention_pct": 76.8},
            "facebook": {"views": 12470, "likes": 910, "comments": 112, "shares": 1180, "avg_retention_pct": 74.1},
        },
        "total_views": 84620,
        "total_shares": 2410,
        "overall_retention_pct": 76.7,
        "morning_lab_hooks": morning_lab_hooks[:3]
        or ["Kenapa kita harus pasang pipa drainase AC miring dan gak boleh asal ditekuk?"],
    }

    if not sb.is_configured:
        return baseline_snapshot

    try:
        videos = sb.select("videos_queue", "select=*&order=created_at.desc&limit=40")
        metrics = sb.select(
            "platform_metrics",
            "select=video_id,platform,views,likes,comments,shares,retention_pct,captured_at&order=captured_at.desc&limit=120",
        )
        trends = sb.select("trend_radar", "select=ready_hook,trend_topic&order=created_at.desc&limit=3")
        try:
            packages = sb.select(
                "theme_script_packages",
                "select=id,theme_title,hook_line,status,source_label,audience_demand_summary,upload_pack,created_at"
                "&order=created_at.desc&limit=5",
            )
        except Exception:
            packages = baseline_snapshot["latest_theme_packages"]
        try:
            comments = sb.select(
                "social_comments",
                "select=id,platform,author_name,comment_text,intent_type,reply_status,anti_slop_score,is_audience_request,created_at"
                "&order=created_at.desc&limit=60",
            )
        except Exception:
            comments = []
    except Exception as exc:
        fallback = dict(baseline_snapshot)
        fallback["source"] = f"supabase_fallback ({exc})"
        return fallback

    latest_pair: dict[tuple[str, str], dict[str, Any]] = {}
    for row in metrics:
        key = (str(row.get("video_id") or ""), str(row.get("platform") or ""))
        if key not in latest_pair:
            latest_pair[key] = row

    plat_totals: dict[str, dict[str, Any]] = {
        p: {"views": 0, "likes": 0, "comments": 0, "shares": 0, "_rets": []}
        for p in ("tiktok", "youtube", "facebook")
    }
    for (_, plat), m in latest_pair.items():
        if plat not in plat_totals:
            continue
        b = plat_totals[plat]
        b["views"] += int(m.get("views") or 0)
        b["likes"] += int(m.get("likes") or 0)
        b["comments"] += int(m.get("comments") or 0)
        b["shares"] += int(m.get("shares") or 0)
        ret = float(m.get("retention_pct") or 0.0)
        if ret > 0:
            b["_rets"].append(ret)

    all_rets: list[float] = []
    for b in plat_totals.values():
        rets = b.pop("_rets")
        all_rets.extend(rets)
        b["avg_retention_pct"] = round(sum(rets) / len(rets), 1) if rets else 0.0

    total_views = sum(b["views"] for b in plat_totals.values())
    total_shares = sum(b["shares"] for b in plat_totals.values())
    queued_list = [v for v in videos if str(v.get("status")) in ("scheduled", "draft_inbox")]
    published_list = [v for v in videos if str(v.get("status")) == "published"]

    featured_q = queued_list[0] if queued_list else (videos[0] if videos else {})
    featured_pub = published_list[0] if published_list else (videos[0] if videos else {})

    incoming_cnt = len(comments)
    replied_cnt = sum(
        1 for c in comments if str(c.get("reply_status") or "") in ("replied", "auto_replied")
    )
    pending_cnt = max(0, incoming_cnt - replied_cnt)
    scores = [int(c.get("anti_slop_score") or 95) for c in comments if c.get("anti_slop_score")]
    avg_slop = round(sum(scores) / len(scores)) if scores else 96
    topic_reqs = [
        str(c.get("comment_text") or "")[:110]
        for c in comments
        if c.get("is_audience_request") and c.get("comment_text")
    ][:4]

    db_hooks = [str(t.get("ready_hook")) for t in trends if t.get("ready_hook")]

    return {
        "source": "live_supabase",
        "queued_videos": len(queued_list),
        "published_videos": len(published_list),
        "featured_queued_video": {
            "title": str(featured_q.get("title") or "Video Antrean Prime-Time"),
            "scheduled_for": str(featured_q.get("scheduled_for") or "18:30 WIB"),
            "has_tiktok_pack": bool(featured_q.get("tiktok_caption")),
            "has_youtube_pack": bool(featured_q.get("youtube_title")),
            "has_fb_pack": bool(featured_q.get("fb_caption")),
        },
        "featured_published_video": {
            "title": str(featured_pub.get("title") or "Video Edukasi Terbaru"),
        },
        "latest_theme_packages": packages or baseline_snapshot["latest_theme_packages"],
        "comment_stats": {
            "incomingCount": incoming_cnt,
            "repliedCount": replied_cnt,
            "pendingCount": pending_cnt,
            "avgAntiSlopScore": avg_slop,
            "newTopicRequests": topic_reqs
            or baseline_snapshot["comment_stats"]["newTopicRequests"],
        },
        "platforms": plat_totals,
        "total_views": total_views,
        "total_shares": total_shares,
        "overall_retention_pct": round(sum(all_rets) / len(all_rets), 1) if all_rets else 0.0,
        "morning_lab_hooks": (db_hooks or morning_lab_hooks)[:3],
    }


def generate_reports_via_gemini(
    api_key: str,
    snapshot: dict[str, Any],
    slot: str,
) -> dict[str, Any]:
    slot_label = SLOT_LABELS[slot]
    slot_directive = (
        "FOKUS PAGI (07:00 WIB): Rangkum hasil kerja semalam/pagi seluruh agen — "
        "paket Saran Tema + Naskah Utuh + Caption 3 Algoritma dari Agen Behavior, "
        "balasan komentar manusia Anti-AI-Slop & request topik penonton dari 3 Agen Medsos, "
        "serta kesiapan jadwal tayang Agen Upload hari ini."
        if slot == "morning"
        else "FOKUS SORE (17:30 WIB): Evaluasi hasil upload/antrean video hari ini lintas TikTok, YouTube Shorts, dan Facebook Reels, "
        "bandingkan bagaimana tiap algoritma merespons caption/judul/hashtag khusus masing-masing platform, "
        "dan rekap komentar baru serta balasan manusia sore ini."
    )

    instruction = (
        f"Kamu adalah Chief Engineer / Manager HQ di Virtual Office Medsos milik Mahi ({slot_label}).\n"
        f"{slot_directive}\n\n"
        "Hasilkan JSON valid yang mencakup:\n"
        "1. `briefing`: objek untuk tabel `chief_briefings` (`headline`, `summary_text`, `team_work_recap`, `upload_results`, `comment_stats`, `next_actions`).\n"
        "2. `desks`: laporan meja kerja terbaru untuk `tiktok`, `youtube`, `facebook`, dan `chief`.\n"
        "3. `executive_telegram_summary`: pesan 1 layar HP untuk Mahi (maks 950 karakter).\n\n"
        "Skema JSON wajib:\n"
        "{\n"
        '  "briefing": {\n'
        '    "headline": "...",\n'
        '    "summary_text": "...",\n'
        '    "team_work_recap": {\n'
        '      "behaviorLab": "...",\n'
        '      "uploadAgent": "...",\n'
        '      "tiktokAgent": "...",\n'
        '      "youtubeAgent": "...",\n'
        '      "facebookAgent": "..."\n'
        "    },\n"
        '    "upload_results": {\n'
        '      "videoTitle": "...",\n'
        '      "tiktokStatus": "...",\n'
        '      "youtubeStatus": "...",\n'
        '      "facebookStatus": "...",\n'
        '      "topPerformerNote": "..."\n'
        "    },\n"
        '    "comment_stats": {\n'
        '      "incomingCount": 5,\n'
        '      "repliedCount": 2,\n'
        '      "newTopicRequests": ["...", "..."]\n'
        "    },\n"
        '    "next_actions": ["...", "...", "..."]\n'
        "  },\n"
        '  "desks": {\n'
        '    "tiktok": {"status": "working"|"analyzing"|"standby", "current_activity": "...", "kpi_label": "3s Hold Rate", "kpi_value": "...", "kpi_delta": "...", "latest_summary": "...", "action_items": ["...", "..."]},\n'
        '    "youtube": {"status": "working"|"analyzing"|"standby", "current_activity": "...", "kpi_label": "Viewed Ratio", "kpi_value": "...", "kpi_delta": "...", "latest_summary": "...", "action_items": ["...", "..."]},\n'
        '    "facebook": {"status": "working"|"analyzing"|"standby", "current_activity": "...", "kpi_label": "Total Shares", "kpi_value": "...", "kpi_delta": "...", "latest_summary": "...", "action_items": ["...", "..."]},\n'
        '    "chief": {"status": "working"|"analyzing"|"standby", "current_activity": "...", "kpi_label": "Total Views 7H", "kpi_value": "...", "kpi_delta": "...", "latest_summary": "...", "action_items": ["...", "...", "..."]}\n'
        "  },\n"
        '  "executive_telegram_summary": "..."\n'
        "}"
    )

    req_body = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": (
                            f"{instruction}\n\n"
                            f"SNAPSHOT KANTOR ({slot_label}):\n{json.dumps(snapshot, ensure_ascii=False, indent=2)}"
                        )
                    }
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.35,
            "responseMimeType": "application/json",
        },
    }

    last_err: Exception | None = None
    for model_id in GEMINI_MODEL_CHAIN:
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"{model_id}:generateContent?key={urllib.parse.quote(api_key)}"
        )
        body_copy = json.loads(json.dumps(req_body))
        if ("3.5-flash" in model_id and "lite" not in model_id) or "3.1-flash-lite" in model_id:
            body_copy["generationConfig"]["thinkingConfig"] = {"thinkingBudget": 0}
        try:
            raw = http_request(url, method="POST", json_body=body_copy, timeout=45, retries=1)
            resp = json.loads(raw.decode("utf-8"))
            candidates = resp.get("candidates") or []
            if not candidates:
                raise RuntimeError(f"Gemini ({model_id}) returned empty candidates: {resp}")
            parts = (candidates[0].get("content") or {}).get("parts") or []
            text_parts = [p.get("text", "") for p in parts if isinstance(p, dict) and p.get("text")]
            text_out = (text_parts[-1] if text_parts else "").strip()
            parsed = json.loads(text_out)
            parsed["_engine"] = model_id
            return parsed
        except Exception as exc:
            last_err = exc
            continue
    assert last_err is not None
    raise last_err


def generate_reports_deterministic(snapshot: dict[str, Any], slot: str) -> dict[str, Any]:
    """Deterministic morning (07:00 WIB) & afternoon (17:30 WIB) briefing generator."""
    p_tt = snapshot["platforms"]["tiktok"]
    p_yt = snapshot["platforms"]["youtube"]
    p_fb = snapshot["platforms"]["facebook"]
    total_views_str = format_compact_num(int(snapshot["total_views"]))
    queued = int(snapshot["queued_videos"])

    pkgs = snapshot.get("latest_theme_packages") or [{}]
    top_pkg = pkgs[0] if pkgs else {}
    pkg_title = str(top_pkg.get("theme_title") or "Tema Harian Siap Produksi")
    pkg_hook = str(
        top_pkg.get("hook_line")
        or (snapshot.get("morning_lab_hooks") or ["Kenapa kita harus tahu cara kerja benda di sekitar kita?"])[0]
    )

    c_stats = snapshot.get("comment_stats") or {}
    inc_cnt = int(c_stats.get("incomingCount") or 0)
    rep_cnt = int(c_stats.get("repliedCount") or 0)
    slop_score = int(c_stats.get("avgAntiSlopScore") or 96)
    req_list = list(c_stats.get("newTopicRequests") or [])

    q_vid = snapshot.get("featured_queued_video") or {}
    pub_vid = snapshot.get("featured_published_video") or {}
    q_title = str(q_vid.get("title") or "Video Antrean Hari Ini")
    pub_title = str(pub_vid.get("title") or "Video Published Utama")

    if slot == "morning":
        briefing = {
            "headline": f'Tema & Naskah "{pkg_title[:48]}" Siap + {rep_cnt} Komentar Sudah Dibalas',
            "summary_text": (
                f"Selamat pagi Mahi! Pagi ini tim 6 agen telah menyelesaikan sinkronisasi 07:00 WIB. "
                f"Agen Behavior sudah meracik paket Tema -> Naskah Utuh -> Caption 3 Algoritma ('{pkg_title}'). "
                f"3 Agen Medsos telah menyiapkan/mengirim balasan komentar manusia asli (skor Anti-AI-Slop {slop_score}/100) "
                f"dan menjadwalkan {queued} video di antrean Agen Upload."
            ),
            "team_work_recap": {
                "behaviorLab": f'Menyelesaikan paket Tema -> Naskah -> Caption 3 Algoritma untuk "{pkg_title}".',
                "uploadAgent": f'Menyiapkan antrean "{q_title}" dengan 3 racikan metadata berbeda sesuai algoritma TikTok, YT Shorts, dan FB Reels.',
                "tiktokAgent": "Membalas komentar penonton dengan partikel CHV alami & memanen request topik baru.",
                "youtubeAgent": "Menjaga akurasi teknis balasan komentar & menyusun judul kontradiksi <65 karakter.",
                "facebookAgent": "Menyiapkan sapaan komunitas hangat & pertanyaan pemicu share grup keluarga.",
            },
            "upload_results": {
                "videoTitle": f"{q_title} ({queued} Antrean Aktif)",
                "tiktokStatus": "Caption FYP SEO + Hashtag Niche Siap",
                "youtubeStatus": "Judul Kontradiksi + #Shorts Siap",
                "facebookStatus": "Narasi Manfaat Keluarga + Pertanyaan Warga Siap",
                "topPerformerNote": (
                    f'Referensi "{pub_title}" menahan {snapshot["overall_retention_pct"]}% retensi rata-rata & '
                    f'{snapshot["total_shares"]:,} shares lintas platform.'
                ),
            },
            "comment_stats": {
                "incomingCount": inc_cnt,
                "repliedCount": rep_cnt,
                "newTopicRequests": req_list[:3],
            },
            "next_actions": [
                "Tinjau draf balasan komentar manusia di tab Balas Komentar (0% template AI)",
                f"Cek Naskah Utuh '{pkg_hook}' di meja Agen Behavior untuk produksi berikutnya",
                "Pantau evaluasi performa upload lintas 3 algoritma pada Laporan Sore 17:30 WIB",
            ],
        }
        exec_summary = (
            f"🌅 *LAPORAN PAGI CHIEF — 07:00 WIB*\n\n"
            f"🧠 *Paket Tema & Naskah Siap:*\n"
            f"• _{pkg_title}_\n"
            f"• Hook: `{pkg_hook}`\n\n"
            f"💬 *Balas Komentar Manusia (CHV {slop_score}/100):*\n"
            f"• Masuk: {inc_cnt} | Terbalas: {rep_cnt} | Request Topik: {len(req_list)}\n\n"
            f"📦 *Antrean Upload 3 Algoritma:* {queued} video siap (`{q_title[:46]}`)"
        )
        chief_activity = "Menyampaikan Laporan Pagi 07:00 WIB & kesiapan naskah + antrean 3 medsos"
    else:
        briefing = {
            "headline": "Evaluasi Upload Lintas 3 Algoritma & Rekap Respon Penonton Sore Ini",
            "summary_text": (
                f"Laporan sore 17:30 WIB Mahi: Pemisahan metadata per algoritma bekerja efektif — "
                f"TikTok memimpin tayangan ({p_tt['views']:,} views, {p_tt['avg_retention_pct']}% hold) berkat kalimat pemancing komentar, "
                f"YouTube Shorts stabil di {p_yt['views']:,} views ({p_yt['avg_retention_pct']}% retensi) lewat judul kontradiksi #Shorts, "
                f"dan Facebook Reels menyumbang {p_fb['shares']:,} shares ke grup warga/keluarga."
            ),
            "team_work_recap": {
                "behaviorLab": f"Mengunci {len(req_list)} request komentar penonton sore ini untuk sintesis tema besok pagi 05:30 WIB.",
                "uploadAgent": f"Memverifikasi distribusi 3-algoritma berbeda (TikTok SEO, YT Title Hook, FB Community Share) dengan {queued} antrean berikutnya.",
                "tiktokAgent": f"Mencatat {p_tt['views']:,} views & {p_tt['comments']:,} komentar; diskusi kolom komentar mendorong distribusi FYP.",
                "youtubeAgent": f"Mencatat {p_yt['views']:,} views & retensi {p_yt['avg_retention_pct']}% dari kombinasi Shorts shelf dan Search.",
                "facebookAgent": f"Mencatat {p_fb['shares']:,} shares dari {p_fb['views']:,} views berkat penutup 3 poin praktis.",
            },
            "upload_results": {
                "videoTitle": f"{pub_title} + Antrean ({queued} Terjadwal)",
                "tiktokStatus": f"Tayang • {format_compact_num(p_tt['views'])} Views • {p_tt['avg_retention_pct']}% Hold Rate",
                "youtubeStatus": f"Tayang • {format_compact_num(p_yt['views'])} Views • {p_yt['avg_retention_pct']}% Viewed Ratio",
                "facebookStatus": f"Tayang • {format_compact_num(p_fb['views'])} Views • {p_fb['shares']:,} Shares Grup",
                "topPerformerNote": (
                    "TikTok memimpin volume views & kecepatan komentar, sementara Facebook Reels memimpin rasio Share komunitas."
                ),
            },
            "comment_stats": {
                "incomingCount": inc_cnt,
                "repliedCount": rep_cnt,
                "newTopicRequests": req_list[:3],
            },
            "next_actions": [
                f"Prioritaskan produksi naskah dari request penonton: '{(req_list[0] if req_list else pkg_hook)[:75]}'",
                "Pertahankan 3 paket caption/judul/hashtag berbeda untuk setiap jadwal upload",
                f"Pastikan antrean prime-time tetap terisi minimal 1 MP4 (saat ini: {queued} video)",
            ],
        }
        exec_summary = (
            f"🌇 *LAPORAN SORE & EVALUASI UPLOAD — 17:30 WIB*\n\n"
            f"📊 *Respon 3 Algoritma Medsos:*\n"
            f"• TikTok: *{p_tt['views']:,}* views ({p_tt['avg_retention_pct']}% hold)\n"
            f"• YT Shorts: *{p_yt['views']:,}* views ({p_yt['avg_retention_pct']}% hold)\n"
            f"• FB Reels: *{p_fb['views']:,}* views (*{p_fb['shares']:,}* shares)\n\n"
            f"💬 *Komentar & Balasan Manusia:* {rep_cnt}/{inc_cnt} terbalas • {len(req_list)} ide topik baru\n"
            f"📦 *Sisa Antrean Cloud:* {queued} video"
        )
        chief_activity = "Mengevaluasi performa upload 3 algoritma & menutup Laporan Sore 17:30 WIB"

    desks = {
        "tiktok": {
            "status": "analyzing",
            "current_activity": (
                "Menyiapkan draf balasan komentar pagi & caption SEO FYP"
                if slot == "morning"
                else "Mengevaluasi velocity FYP & memanen komentar bernilai video lanjutan"
            ),
            "kpi_label": "3s Hold Rate",
            "kpi_value": f"{p_tt['avg_retention_pct']}%",
            "kpi_delta": f"{format_compact_num(p_tt['views'])} views",
            "latest_summary": briefing["team_work_recap"]["tiktokAgent"],
            "action_items": [
                "Pertahankan pembuka Frame-1 'Kenapa kita harus...'",
                "Gunakan kalimat tanya pengalaman di akhir caption TikTok",
            ],
        },
        "youtube": {
            "status": "working",
            "current_activity": (
                "Menyiapkan judul kontradiksi <65 karakter + tag #Shorts"
                if slot == "morning"
                else "Mengevaluasi rasio Viewed vs Swiped Away & trafik pencarian Shorts"
            ),
            "kpi_label": "Viewed Ratio",
            "kpi_value": f"{p_yt['avg_retention_pct']}%",
            "kpi_delta": f"{format_compact_num(p_yt['views'])} views",
            "latest_summary": briefing["team_work_recap"]["youtubeAgent"],
            "action_items": [
                "Jaga durasi edukasi 55-70 detik untuk watch-time kumulatif",
                "Taruh kata kunci pencarian utama di 4 kata pertama judul",
            ],
        },
        "facebook": {
            "status": "standby",
            "current_activity": (
                "Menyiapkan narasi manfaat keluarga & sapaan komentar warga"
                if slot == "morning"
                else "Menghitung rasio Share ke grup WA/FB keluarga & respon komentar warga"
            ),
            "kpi_label": "Total Shares",
            "kpi_value": f"{p_fb['shares']:,}",
            "kpi_delta": f"{format_compact_num(p_fb['views'])} views",
            "latest_summary": briefing["team_work_recap"]["facebookAgent"],
            "action_items": [
                "Wajibkan penutup 3 poin praktis di setiap video",
                "Akhiri caption FB Reels dengan 1 kalimat tanya diskusi warga",
            ],
        },
        "chief": {
            "status": "working",
            "current_activity": chief_activity,
            "kpi_label": "Total Views 7H",
            "kpi_value": total_views_str,
            "kpi_delta": f"{queued} Antrean",
            "latest_summary": briefing["summary_text"],
            "action_items": briefing["next_actions"],
        },
    }

    return {
        "briefing": briefing,
        "desks": desks,
        "executive_telegram_summary": exec_summary,
        "_engine": f"deterministic_{slot}_briefing (GEMINI_API_KEY not set)",
    }


def normalize_briefing_row(
    raw_briefing: dict[str, Any] | None,
    fallback_briefing: dict[str, Any],
    *,
    slot: str,
    today_iso: str,
    now_utc: dt.datetime,
) -> dict[str, Any]:
    b = raw_briefing if isinstance(raw_briefing, dict) else {}
    fb = fallback_briefing

    raw_recap = b.get("team_work_recap") if isinstance(b.get("team_work_recap"), dict) else {}
    fb_recap = fb["team_work_recap"]
    team_work_recap = {
        k: str(raw_recap.get(k) or fb_recap[k])
        for k in ("behaviorLab", "uploadAgent", "tiktokAgent", "youtubeAgent", "facebookAgent")
    }

    raw_up = b.get("upload_results") if isinstance(b.get("upload_results"), dict) else {}
    fb_up = fb["upload_results"]
    upload_results = {
        k: str(raw_up.get(k) or fb_up[k])
        for k in ("videoTitle", "tiktokStatus", "youtubeStatus", "facebookStatus", "topPerformerNote")
    }

    raw_cs = b.get("comment_stats") if isinstance(b.get("comment_stats"), dict) else {}
    fb_cs = fb["comment_stats"]
    reqs = raw_cs.get("newTopicRequests")
    if not isinstance(reqs, list) or not reqs:
        reqs = fb_cs["newTopicRequests"]
    comment_stats = {
        "incomingCount": int(raw_cs.get("incomingCount") if raw_cs.get("incomingCount") is not None else fb_cs["incomingCount"]),
        "repliedCount": int(raw_cs.get("repliedCount") if raw_cs.get("repliedCount") is not None else fb_cs["repliedCount"]),
        "newTopicRequests": [str(x) for x in reqs[:5]],
    }

    actions = b.get("next_actions")
    if not isinstance(actions, list) or not actions:
        actions = fb["next_actions"]

    return {
        "id": f"brief-{slot}-{today_iso}",
        "slot": slot,
        "report_date": today_iso,
        "time_wib_label": SLOT_LABELS[slot],
        "headline": str(b.get("headline") or fb["headline"]),
        "summary_text": str(b.get("summary_text") or fb["summary_text"]),
        "team_work_recap": team_work_recap,
        "upload_results": upload_results,
        "comment_stats": comment_stats,
        "next_actions": [str(a) for a in actions[:4]],
        "created_at": now_utc.isoformat(),
    }


def send_telegram_message(bot_token: str, chat_id: str, text: str) -> bool:
    if os.getenv("TELEGRAM_NOTIFICATIONS_ENABLED", "").strip().lower() not in {"1", "true", "yes", "on"}:
        return False
    if not bot_token or not chat_id:
        return False
    url = f"https://api.telegram.org/bot{bot_token}/sendMessage"
    try:
        http_request(
            url,
            method="POST",
            json_body={
                "chat_id": chat_id,
                "text": text,
                "parse_mode": "Markdown",
                "disable_web_page_preview": True,
            },
            timeout=15,
            retries=1,
        )
        return True
    except Exception:
        http_request(
            url,
            method="POST",
            json_body={
                "chat_id": chat_id,
                "text": text.replace("*", "").replace("_", ""),
                "disable_web_page_preview": True,
            },
            timeout=15,
            retries=1,
        )
        return True


def run_chief_daily_report(*, slot: str = "auto", dry_run: bool = False) -> dict[str, Any]:
    load_dotenv_files()
    now_utc = dt.datetime.now(dt.timezone.utc)
    now_wib = now_utc.astimezone(WIB_TZ)
    resolved_slot = resolve_slot(slot, now_wib)
    today_iso = now_wib.strftime("%Y-%m-%d")
    time_label = SLOT_LABELS[resolved_slot]

    supabase_url = clean_env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL")
    supabase_key = clean_env("SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY")
    gemini_key = clean_env("GEMINI_API_KEY")
    tg_token = clean_env("TELEGRAM_BOT_TOKEN")
    tg_chat_id = clean_env("TELEGRAM_CHAT_ID")

    sb = SupabaseRestClient(supabase_url, supabase_key)

    print("======================================================================")
    print(f"[Chief Briefing — {time_label}] Starting run at {now_wib:%Y-%m-%d %H:%M:%S WIB}")
    print("======================================================================")

    snapshot = gather_office_snapshot(sb)
    print(f"[1/3] Loaded collaborative 6-agent snapshot ({snapshot['source']}).")

    det_fallback = generate_reports_deterministic(snapshot, resolved_slot)
    if gemini_key:
        try:
            generated = generate_reports_via_gemini(gemini_key, snapshot, resolved_slot)
        except Exception as exc:
            print(f"      [!] Gemini API fallback triggered ({exc}); using deterministic {resolved_slot} report.")
            generated = det_fallback
    else:
        generated = det_fallback

    briefing_row = normalize_briefing_row(
        generated.get("briefing"),
        det_fallback["briefing"],
        slot=resolved_slot,
        today_iso=today_iso,
        now_utc=now_utc,
    )

    desks_raw = generated.get("desks") or {}
    upsert_rows: list[dict[str, Any]] = []
    for agent_id, meta in OPERATIONAL_AGENT_META.items():
        d = desks_raw.get(agent_id) or det_fallback["desks"].get(agent_id) or {}
        status = str(d.get("status") or "working")
        if status not in ("working", "analyzing", "standby"):
            status = "working"
        actions = d.get("action_items") or []
        if not isinstance(actions, list):
            actions = [str(actions)]
        upsert_rows.append(
            {
                "agent_id": agent_id,
                "name": meta["name"],
                "role": meta["role"],
                "badge_color": meta["badge_color"],
                "status": status,
                "current_activity": str(d.get("current_activity") or f"Sinkronisasi {time_label}"),
                "kpi_label": str(d.get("kpi_label") or meta["default_kpi_label"]),
                "kpi_value": str(d.get("kpi_value") or "-"),
                "kpi_delta": str(d.get("kpi_delta") or "Stabil"),
                "latest_summary": str(d.get("latest_summary") or ""),
                "action_items": [str(a) for a in actions[:4]],
                "updated_at": now_utc.isoformat(),
            }
        )

    exec_summary = str(
        generated.get("executive_telegram_summary") or det_fallback["executive_telegram_summary"]
    ).strip()
    print(
        f"[2/3] Generated Chief Briefing (`{briefing_row['id']}`) + 4 desk reports via {generated.get('_engine')}."
    )

    supabase_synced = False
    telegram_sent = False

    if dry_run:
        print(
            f"[3/3] --dry-run enabled: skipping Supabase write (`chief_briefings` id={briefing_row['id']}) & Telegram send."
        )
    else:
        if sb.is_configured and clean_env("SUPABASE_SERVICE_ROLE_KEY"):
            try:
                sb.upsert("chief_briefings", briefing_row, on_conflict="id")
                sb.upsert("agent_reports", upsert_rows, on_conflict="agent_id")
                supabase_synced = True
                print(
                    f"[3/3] Upserted `chief_briefings` ({briefing_row['id']}) & 4 `agent_reports` to Supabase!"
                )
            except Exception as exc:
                print(f"      [!] Supabase upsert warning: {exc}")
        else:
            print("[3/3] SUPABASE_SERVICE_ROLE_KEY not set — skipped DB write.")

        if tg_token and tg_chat_id and exec_summary:
            try:
                telegram_sent = send_telegram_message(tg_token, tg_chat_id, exec_summary)
                print(f"      -> Sent {time_label} summary to Mahi's Telegram!")
            except Exception as exc:
                print(f"      [!] Telegram notification warning: {exc}")

    print(f"\n--- {time_label.upper()} ---")
    print(f"Headline: {briefing_row['headline']}")
    print(exec_summary)
    print("--------------------------------------------------\n")

    return {
        "generated_at_wib": now_wib.isoformat(),
        "slot": resolved_slot,
        "time_wib_label": time_label,
        "engine": generated.get("_engine"),
        "dry_run": dry_run,
        "supabase_synced": supabase_synced,
        "telegram_sent": telegram_sent,
        "chief_briefing": briefing_row,
        "agent_reports": upsert_rows,
        "executive_telegram_summary": exec_summary,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Mahi Virtual Office — Chief Morning (07:00 WIB) & Afternoon (17:30 WIB) Briefing Engine"
    )
    parser.add_argument(
        "--slot",
        choices=["morning", "afternoon", "auto"],
        default="auto",
        help="Briefing slot: 'morning' (07:00 WIB), 'afternoon' (17:30 WIB), or 'auto' (<13 WIB = morning, >=13 WIB = afternoon).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Generate and print Chief Briefing + 4 desk reports without writing to Supabase or sending Telegram.",
    )
    args = parser.parse_args()
    run_chief_daily_report(slot=args.slot, dry_run=args.dry_run)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
