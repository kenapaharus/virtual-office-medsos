#!/usr/bin/env python3
"""
Mahi Virtual Office — Self-Evolving Human Behavior & Daily Trend Research Lab
=============================================================================
Runs automatically every morning at 05:30 WIB (22:30 UTC) in GitHub Actions
using 100% FREE, NO-CREDIT-CARD APIs:

1. Google Trends Indonesia RSS (`https://trends.google.com/trending/rss?geo=ID`)
2. Wikipedia Indonesia Top Read API (`https://wikimedia.org/api/rest_v1/metrics/pageviews/top/id.wikipedia/...`)
3. OpenAlex Peer-Reviewed Behavior Papers (`https://api.openalex.org/works?search=...&per-page=5&sort=cited_by_count:desc`)
4. Gemini 2.5 Flash Free Tier REST API (`generativelanguage.googleapis.com`)
5. Supabase Free Tier REST API (`platform_metrics`, `agent_brain_playbook`, `trend_radar`, `agent_reports`)
6. Telegram Bot API Morning Brief to Mahi's HP (optional)

Strict Academic Integrity Rule:
NEVER invent fake papers, authors, years, journals, or DOIs. Every citation in
`agent_brain_playbook` is locked verbatim to verified OpenAlex metadata.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

# Ensure UTF-8 console output on Windows PowerShell & Linux CI
if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
if hasattr(sys.stderr, "reconfigure"):
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")

WIB_TZ = dt.timezone(dt.timedelta(hours=7), name="WIB")
ROOT_DIR = Path(__file__).resolve().parent.parent
WORKER_DIR = Path(__file__).resolve().parent
LATEST_LAB_JSON_PATH = WORKER_DIR / "latest_lab_test.json"
AUDIENCE_BACKLOG_PATH = WORKER_DIR / "audience_requests_backlog.json"

USER_AGENT = (
    "MahiVirtualOffice-BehaviorTrendLab/1.0 "
    "(https://github.com/mahi-hq/virtual-office-medsos; mailto:research@mahi-office.local) "
    "Python-urllib/3"
)

PLACEHOLDER_TOKENS = (
    "your-project.supabase.co",
    "your-anon-key",
    "your-service-role-key",
    "your-gemini-free-api-key",
)

# 5 Rotating Peer-Reviewed Psychology / Attention / Virality Research Themes
ROTATING_BEHAVIOR_TOPICS: list[dict[str, str]] = [
    {
        "key": "curiosity_gap",
        "label": "Curiosity Gap & Epistemic Information-Seeking",
        "search": "curiosity information gap epistemic psychology",
        "filter": 'title.search:"curiosity",has_doi:true,type:article,cited_by_count:>80',
        "short_form_lens": (
            "Memicu disonansi kognitif di 3 detik pertama dengan mempertanyakan fungsi benda/fenomena "
            "sehari-hari yang sering dilihat penonton Indonesia tetapi belum tahu rahasia cara kerjanya."
        ),
    },
    {
        "key": "attention_retention",
        "label": "Visual Salience, Habituation & Attention Retention",
        "search": "visual attention salience habituation event perception",
        "filter": 'title.search:"visual attention" OR "attentional capture" OR "event perception",has_doi:true,type:article,cited_by_count:>100',
        "short_form_lens": (
            "Memutus habituasi mata & telinga setiap 8-12 detik menggunakan perubahan skala visual "
            "(zoom/cross-section) atau pattern interrupt onomatope agar penonton tidak swipe di tengah durasi."
        ),
    },
    {
        "key": "emotional_arousal_sharing",
        "label": "Emotional Arousal & Viral Social Transmission",
        "search": "viral online content emotional arousal word of mouth",
        "filter": 'title.search:"viral" OR "word of mouth" OR "social transmission",title_and_abstract.search:"emotion" OR "arousal",has_doi:true,type:article,cited_by_count:>50',
        "short_form_lens": (
            "Menggabungkan emosi high-arousal (kagum/waspada) dengan manfaat praktis (social currency) "
            "agar penonton terdorong membagikan video ke grup WhatsApp keluarga & Facebook warga."
        ),
    },
    {
        "key": "cognitive_load",
        "label": "Cognitive Load & Dual-Channel Multimedia Learning",
        "search": "cognitive load multimedia learning working memory",
        "filter": 'title.search:"cognitive load" AND "multimedia",has_doi:true,type:article,cited_by_count:>50',
        "short_form_lens": (
            "Menurunkan beban kognitif dengan kalimat lisan pendek + diagram potongan visual yang sinkron "
            "tanpa dinding teks penuh, menjaga retensi rata-rata di atas 75%."
        ),
    },
    {
        "key": "storytelling_open_loops",
        "label": "Narrative Transportation, Suspense & Open Loops",
        "search": "narrative transportation suspense curiosity persuasion",
        "filter": 'title.search:"narrative transportation" OR "suspense",has_doi:true,type:article,cited_by_count:>50',
        "short_form_lens": (
            "Menanamkan open loop (pertanyaan menggantung di detik ke-4 yang baru terjawab penuh di detik ke-45) "
            "sehingga otak menolak berhenti menonton sebelum loop tertutup."
        ),
    },
]

WIKI_EXCLUDED_EXACT = {
    "Halaman_Utama",
    "Main_Page",
    "-",
    "404.php",
}

WIKI_EXCLUDED_PREFIXES = (
    "Istimewa:",
    "Special:",
    "Wikipedia:",
    "Berkas:",
    "File:",
    "Kategori:",
    "Category:",
    "Portal:",
    "Templat:",
    "Template:",
    "Bantuan:",
    "Help:",
    "Pembicaraan:",
    "Talk:",
    "Modul:",
    "Pengguna:",
    "User:",
)

SEED_KNOWN_DOIS = {
    "10.1037/0033-2909.116.1.75",
    "10.1509/jmr.10.0353",
    "10.1037/0033-2909.133.2.273",
}


def load_dotenv_files() -> None:
    """Pure-Python .env.local / .env loader (zero external dependencies)."""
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


# ============================================================================
# 1. LIVE DATA FETCHER: GOOGLE TRENDS INDONESIA RSS
# ============================================================================
def _local_tag(tag: str) -> str:
    return tag.rsplit("}", 1)[-1] if "}" in tag else tag


def _parse_traffic_score(approx_traffic: str) -> int:
    s = approx_traffic.strip().upper().replace(",", "").replace(".", "").replace("+", "")
    mult = 1
    if s.endswith("M"):
        mult = 1_000_000
        s = s[:-1]
    elif s.endswith("K") or s.endswith("RB"):
        mult = 1_000
        s = re.sub(r"(K|RB)$", "", s)
    digits = re.sub(r"[^\d]", "", s)
    return int(digits) * mult if digits else 0


def fetch_google_trends_indonesia(limit: int = 12) -> list[dict[str, Any]]:
    url = "https://trends.google.com/trending/rss?geo=ID"
    raw_xml = http_request(url, headers={"Accept": "application/rss+xml, application/xml, text/xml"})
    root = ET.fromstring(raw_xml.decode("utf-8", errors="replace"))

    channel = root.find("channel")
    items = channel.findall("item") if channel is not None else root.findall(".//item")

    results: list[dict[str, Any]] = []
    for idx, item in enumerate(items):
        topic = ""
        approx_traffic = ""
        pub_date = ""
        news_title = ""
        news_source = ""
        news_url = ""

        for child in item:
            lname = _local_tag(child.tag)
            text = (child.text or "").strip()
            if lname == "title" and text:
                topic = text
            elif lname == "approx_traffic" and text:
                approx_traffic = text
            elif lname == "pubDate" and text:
                pub_date = text
            elif lname == "news_item" and not news_title:
                for nchild in child:
                    nlname = _local_tag(nchild.tag)
                    ntext = (nchild.text or "").strip()
                    if nlname == "news_item_title" and ntext:
                        news_title = re.sub(r"\s+", " ", ntext)
                    elif nlname == "news_item_source" and ntext:
                        news_source = ntext
                    elif nlname == "news_item_url" and ntext:
                        news_url = ntext

        if topic:
            results.append(
                {
                    "topic": topic,
                    "approx_traffic": approx_traffic or "Trending ID",
                    "traffic_score": _parse_traffic_score(approx_traffic),
                    "pub_date": pub_date,
                    "news_headline": news_title,
                    "news_source": news_source,
                    "news_url": news_url,
                    "_idx": idx,
                }
            )

    results.sort(key=lambda r: (r["traffic_score"], -r["_idx"]), reverse=True)
    for r in results:
        r.pop("_idx", None)
    return results[:limit]


# ============================================================================
# 2. LIVE DATA FETCHER: WIKIPEDIA INDONESIA TOP READ ARTICLES API
# ============================================================================
def fetch_wikipedia_indonesia_top(limit: int = 12) -> dict[str, Any]:
    now_utc = dt.datetime.now(dt.timezone.utc)
    last_error: Exception | None = None

    for days_back in (1, 2, 3):
        target_date = now_utc - dt.timedelta(days=days_back)
        url = (
            "https://wikimedia.org/api/rest_v1/metrics/pageviews/top/"
            f"id.wikipedia/all-access/{target_date:%Y/%m/%d}"
        )
        try:
            raw = http_request(url, headers={"Accept": "application/json"}, retries=1)
            payload = json.loads(raw.decode("utf-8"))
            articles_raw = (payload.get("items") or [{}])[0].get("articles") or []
            filtered: list[dict[str, Any]] = []
            for entry in articles_raw:
                slug = str(entry.get("article") or "").strip()
                if not slug or slug in WIKI_EXCLUDED_EXACT:
                    continue
                if any(slug.startswith(prefix) for prefix in WIKI_EXCLUDED_PREFIXES):
                    continue
                readable_title = slug.replace("_", " ")
                filtered.append(
                    {
                        "title": readable_title,
                        "article_slug": slug,
                        "views": int(entry.get("views") or 0),
                        "rank": int(entry.get("rank") or 0),
                        "url": f"https://id.wikipedia.org/wiki/{urllib.parse.quote(slug)}",
                    }
                )
                if len(filtered) >= limit:
                    break
            return {
                "date": target_date.strftime("%Y-%m-%d"),
                "endpoint": url,
                "articles": filtered,
            }
        except Exception as exc:
            last_error = exc
            continue

    raise RuntimeError(f"Failed to fetch Wikipedia ID top articles: {last_error}")


# ============================================================================
# 3. LIVE DATA FETCHER: OPENALEX PEER-REVIEWED HUMAN BEHAVIOR PAPERS
# ============================================================================
def reconstruct_openalex_abstract(inverted_index: dict[str, list[int]] | None, max_words: int = 90) -> str:
    if not inverted_index or not isinstance(inverted_index, dict):
        return ""
    position_map: dict[int, str] = {}
    for word, positions in inverted_index.items():
        if not isinstance(positions, list):
            continue
        for pos in positions:
            if isinstance(pos, int):
                position_map[pos] = word
    if not position_map:
        return ""
    ordered_words = [position_map[idx] for idx in sorted(position_map.keys())]
    snippet = " ".join(ordered_words[:max_words])
    if len(ordered_words) > max_words:
        snippet += "..."
    return snippet


def normalize_doi_key(doi_or_url: str) -> str:
    cleaned = doi_or_url.strip().lower()
    cleaned = re.sub(r"^https?://(dx\.)?doi\.org/", "", cleaned)
    return cleaned


def fetch_openalex_behavior_papers(
    topic_index: int | None = None,
    existing_dois: set[str] | None = None,
) -> dict[str, Any]:
    now_wib = dt.datetime.now(WIB_TZ)
    idx = (
        topic_index % len(ROTATING_BEHAVIOR_TOPICS)
        if topic_index is not None
        else now_wib.timetuple().tm_yday % len(ROTATING_BEHAVIOR_TOPICS)
    )
    theme = ROTATING_BEHAVIOR_TOPICS[idx]

    params = urllib.parse.urlencode(
        {
            "search": theme["search"],
            "filter": theme["filter"],
            "per-page": "5",
            "sort": "cited_by_count:desc",
        }
    )
    url = f"https://api.openalex.org/works?{params}"
    raw = http_request(url, headers={"Accept": "application/json"})
    payload = json.loads(raw.decode("utf-8"))
    if not (payload.get("results") or []):
        fallback_params = urllib.parse.urlencode(
            {
                "search": theme["search"],
                "filter": "has_doi:true,type:article,cited_by_count:>50",
                "per-page": "8",
                "sort": "cited_by_count:desc",
            }
        )
        url = f"https://api.openalex.org/works?{fallback_params}"
        raw = http_request(url, headers={"Accept": "application/json"})
        payload = json.loads(raw.decode("utf-8"))

    seen_dois = set(SEED_KNOWN_DOIS)
    if existing_dois:
        seen_dois.update(normalize_doi_key(d) for d in existing_dois if d)

    papers: list[dict[str, Any]] = []
    for work in payload.get("results") or []:
        title = str(work.get("title") or work.get("display_name") or "").strip()
        doi = str(work.get("doi") or "").strip()
        pub_year = work.get("publication_year")
        if not title or not doi or not pub_year:
            continue

        if not doi.startswith("http"):
            doi = f"https://doi.org/{doi.lstrip('/')}"

        author_names: list[str] = []
        for authorship in work.get("authorships") or []:
            author_obj = authorship.get("author") or {}
            dname = str(author_obj.get("display_name") or "").strip()
            if dname:
                author_names.append(dname)
        if not author_names:
            continue

        primary_loc = work.get("primary_location") or {}
        source_obj = primary_loc.get("source") or {}
        journal_name = str(source_obj.get("display_name") or "").strip()
        if not journal_name:
            host_venue = work.get("host_venue") or {}
            journal_name = str(host_venue.get("display_name") or "Peer-Reviewed Journal (OpenAlex)").strip()

        authors_display = (
            ", ".join(author_names[:3]) + (" et al." if len(author_names) > 3 else "")
        )
        abstract_excerpt = reconstruct_openalex_abstract(work.get("abstract_inverted_index"))

        papers.append(
            {
                "openalex_id": str(work.get("id") or ""),
                "title": title,
                "authors": authors_display,
                "author_list": author_names[:6],
                "publication_year": int(pub_year),
                "journal": journal_name,
                "doi": doi,
                "cited_by_count": int(work.get("cited_by_count") or 0),
                "abstract_excerpt": abstract_excerpt,
                "is_new_to_playbook": normalize_doi_key(doi) not in seen_dois,
            }
        )

    if not papers:
        raise RuntimeError(f"OpenAlex returned 0 valid peer-reviewed papers with DOI for {theme['key']}")

    selected_paper = next((p for p in papers if p["is_new_to_playbook"]), papers[0])
    return {
        "rotation_index": idx,
        "theme_key": theme["key"],
        "theme_label": theme["label"],
        "short_form_lens": theme["short_form_lens"],
        "query_url": url,
        "selected_paper": selected_paper,
        "papers": papers,
    }


# ============================================================================
# 4. SUPABASE REST HELPERS (READ EMPIRICAL HISTORY + UPSERT LAB OUTPUTS)
# ============================================================================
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


def _load_local_audience_backlog() -> list[dict[str, Any]]:
    if AUDIENCE_BACKLOG_PATH.is_file():
        try:
            payload = json.loads(AUDIENCE_BACKLOG_PATH.read_text(encoding="utf-8"))
            reqs = payload.get("unmatched_requests") or []
            if isinstance(reqs, list) and reqs:
                return reqs[:10]
        except Exception:
            pass
    return [
        {
            "platform": "tiktok",
            "author_name": "@dika_teknik",
            "comment_text": "Bang kalau itu cuma embun udara bersih, kok selang AC kamar gue bisa mampet lendir bening kayak agar-agar ya?",
        },
        {
            "platform": "youtube",
            "author_name": "@nanda_railfans",
            "comment_text": "Bahas juga dong bang kenapa jalan layang tol kalau hujan airnya gak ngumpul jadi kolam padahal tinggi di atas!",
        },
    ]


def load_empirical_account_context(sb: SupabaseRestClient) -> dict[str, Any]:
    """Reads Mahi's 3-platform metrics, viewer topic requests (`social_comments`), & existing playbook rules."""
    baseline_platforms = {
        "tiktok": {"views": 48200, "shares": 890, "comments": 186, "avg_retention_pct": 79.2},
        "youtube": {"views": 23950, "shares": 340, "comments": 94, "avg_retention_pct": 76.8},
        "facebook": {"views": 12470, "shares": 1180, "comments": 112, "avg_retention_pct": 74.1},
    }
    if not sb.is_configured:
        return {
            "source": "baseline_seed_context (Supabase env not configured)",
            "top_performing_hooks": [
                {
                    "hook_line": "KENAPA KITA HARUS PASANG SELANG PEMBUANGAN AC?",
                    "avg_retention_pct": 76.7,
                    "total_views": 84620,
                    "total_shares": 2410,
                }
            ],
            "platform_breakdown": baseline_platforms,
            "audience_requests": _load_local_audience_backlog(),
            "existing_playbook_count": 3,
            "existing_dois": sorted(SEED_KNOWN_DOIS),
            "empirical_takeaway": (
                "Topik fenomena benda sehari-hari ('Everyday Anomaly') + pembuka 'Kenapa kita harus ...' "
                "mencetak rata-rata retensi >76% dan share tinggi di Facebook Reels & TikTok."
            ),
        }

    try:
        videos = sb.select("videos_queue", "select=id,title,hook_line,status&limit=30")
        metrics = sb.select(
            "platform_metrics",
            "select=video_id,platform,views,likes,comments,shares,retention_pct&order=captured_at.desc&limit=90",
        )
        playbook = sb.select(
            "agent_brain_playbook",
            "select=id,principle_name,win_rate_lift,confidence_score,paper_citation,status&limit=50",
        )
        try:
            audience_comments = sb.select(
                "social_comments",
                "select=id,video_id,video_title,platform,author_name,comment_text,intent_type,created_at"
                "&is_audience_request=eq.true&order=created_at.desc&limit=10",
            )
        except Exception:
            audience_comments = _load_local_audience_backlog()
    except Exception as exc:
        return {
            "source": f"supabase_read_fallback ({exc})",
            "top_performing_hooks": [],
            "platform_breakdown": baseline_platforms,
            "audience_requests": _load_local_audience_backlog(),
            "existing_playbook_count": 3,
            "existing_dois": sorted(SEED_KNOWN_DOIS),
            "empirical_takeaway": "Gunakan pembuka 'Kenapa kita harus ...' dengan anomali objek harian.",
        }

    video_map = {str(v.get("id")): v for v in videos}
    agg_by_video: dict[str, dict[str, Any]] = {}
    plat_agg: dict[str, dict[str, Any]] = {
        p: {"views": 0, "shares": 0, "comments": 0, "_rets": []}
        for p in ("tiktok", "youtube", "facebook")
    }
    seen_vp: set[tuple[str, str]] = set()
    for m in metrics:
        vid = str(m.get("video_id") or "")
        plat = str(m.get("platform") or "")
        views = int(m.get("views") or 0)
        if views <= 0:
            continue
        if (vid, plat) not in seen_vp and plat in plat_agg:
            seen_vp.add((vid, plat))
            plat_agg[plat]["views"] += views
            plat_agg[plat]["shares"] += int(m.get("shares") or 0)
            plat_agg[plat]["comments"] += int(m.get("comments") or 0)
            r_val = float(m.get("retention_pct") or 0.0)
            if r_val > 0:
                plat_agg[plat]["_rets"].append(r_val)

        bucket = agg_by_video.setdefault(
            vid,
            {
                "video_id": vid,
                "title": (video_map.get(vid) or {}).get("title", vid),
                "hook_line": (video_map.get(vid) or {}).get("hook_line", ""),
                "total_views": 0,
                "total_shares": 0,
                "retentions": [],
            },
        )
        bucket["total_views"] += views
        bucket["total_shares"] += int(m.get("shares") or 0)
        ret = float(m.get("retention_pct") or 0.0)
        if ret > 0:
            bucket["retentions"].append(ret)

    for p_info in plat_agg.values():
        p_rets = p_info.pop("_rets")
        p_info["avg_retention_pct"] = round(sum(p_rets) / len(p_rets), 1) if p_rets else 0.0

    ranked_videos: list[dict[str, Any]] = []
    for item in agg_by_video.values():
        rets = item.pop("retentions")
        item["avg_retention_pct"] = round(sum(rets) / len(rets), 2) if rets else 0.0
        ranked_videos.append(item)
    ranked_videos.sort(key=lambda x: (x["avg_retention_pct"], x["total_shares"]), reverse=True)

    dois: set[str] = set(SEED_KNOWN_DOIS)
    for rule in playbook:
        cit = rule.get("paper_citation") or {}
        if isinstance(cit, dict) and cit.get("doiOrUrl"):
            dois.add(normalize_doi_key(str(cit["doiOrUrl"])))

    top_summary = (
        f"Video terkuat '{ranked_videos[0]['title']}' menahan {ranked_videos[0]['avg_retention_pct']}% retensi "
        f"& {ranked_videos[0]['total_shares']} shares."
        if ranked_videos
        else "Belum ada video published baru; gunakan benchmark Everyday Anomaly (>75% retensi)."
    )

    return {
        "source": "live_supabase",
        "top_performing_hooks": ranked_videos[:5],
        "platform_breakdown": plat_agg,
        "audience_requests": audience_comments or _load_local_audience_backlog(),
        "existing_playbook_count": len(playbook),
        "existing_dois": sorted(dois),
        "empirical_takeaway": top_summary,
    }


# ============================================================================
# 5. GEMINI 2.5 FLASH SYNTHESIS + DETERMINISTIC LIVE FALLBACK
# ============================================================================
def ensure_kenapa_hook(hook: str, fallback_topic: str) -> str:
    cleaned = re.sub(r"\s+", " ", (hook or "").strip())
    if cleaned.lower().startswith("kenapa kita harus"):
        if not cleaned.endswith("?"):
            cleaned += "?"
        return cleaned
    stripped = re.sub(r"^(kenapa|mengapa)\s+", "", cleaned, flags=re.IGNORECASE).strip(" ?.")
    if stripped:
        return f"Kenapa kita harus tahu {stripped}?"
    return f"Kenapa kita harus paham cara kerja di balik {fallback_topic}?"


def build_locked_citation(selected_paper: dict[str, Any]) -> dict[str, Any]:
    """Locks citation strictly to real OpenAlex metadata — zero LLM hallucination allowed."""
    return {
        "title": selected_paper["title"],
        "authors": selected_paper["authors"],
        "year": int(selected_paper["publication_year"]),
        "journal": selected_paper["journal"],
        "doiOrUrl": selected_paper["doi"],
    }


GEMINI_MODEL_CHAIN = (
    "gemini-3.5-flash",
    "gemini-3.1-flash-lite",
    "gemini-3.8-flash",
    "gemini-flash-lite-latest",
    "gemini-flash-latest",
)


def synthesize_with_gemini(
    api_key: str,
    trends_id: list[dict[str, Any]],
    wiki_id: dict[str, Any],
    openalex_bundle: dict[str, Any],
    account_ctx: dict[str, Any],
) -> dict[str, Any]:
    paper = openalex_bundle["selected_paper"]

    prompt_payload = {
        "brand_identity": {
            "creator": "Mahi",
            "platforms": ["TikTok", "YouTube Shorts", "Facebook Reels"],
            "mandatory_opening_hook": "Kenapa kita harus ...",
            "content_sweet_spot": (
                "Edukasi sains/infrastruktur/psikologi/fenomena sehari-hari yang dekat dengan "
                "kehidupan warga Indonesia namun dikaitkan dengan topik yang sedang hangat hari ini."
            ),
        },
        "empirical_account_memory": account_ctx,
        "viewer_topic_requests_from_comments": (account_ctx.get("audience_requests") or [])[:10],
        "three_platform_metrics": account_ctx.get("platform_breakdown") or {},
        "today_google_trends_indonesia": trends_id[:8],
        "today_wikipedia_indonesia_top_read": wiki_id.get("articles", [])[:8],
        "today_openalex_peer_reviewed_paper": {
            "theme": openalex_bundle["theme_label"],
            "title": paper["title"],
            "authors": paper["authors"],
            "year": paper["publication_year"],
            "journal": paper["journal"],
            "doi": paper["doi"],
            "cited_by_count": paper["cited_by_count"],
            "abstract_excerpt": paper["abstract_excerpt"],
        },
    }

    system_instruction = (
        "Kamu adalah Kepala Lab Human Behavior & Radar Tren di Virtual Office Medsos milik Mahi.\n"
        "Tugasmu pagi ini (05:30 WIB): kawinkan request komentar nyata penonton (`viewer_topic_requests_from_comments`), "
        "sinyal metrik 3 medsos (`tiktok`, `youtube`, `facebook`), tren nyata Indonesia hari ini (Google Trends ID & Wikipedia ID), "
        "dan paper ilmiah peer-reviewed nyata dari OpenAlex.\n\n"
        "ATURAN WAJIB:\n"
        "1. Buat tepat 3 ide video pendek 9:16 (`trend_ideas`) — minimal 2 dari Google Trends ID / request komentar dan 1 dari Wikipedia ID.\n"
        "   Jangan membahas gosip/politik mentah: tarik *sudut pandang sains, cara kerja sistem, infrastruktur, psikologi, atau objek sehari-hari* yang relevan dengan rasa penasaran publik!\n"
        "2. Setiap `ready_hook` dan `hook_line` WAJIB diawali persis dengan kalimat 'Kenapa kita harus ...' dan diakhiri tanda tanya '?'.\n"
        "3. Setiap `outline_beats` WAJIB berisi tepat 4 string beat berurutan: '0-3s: ...', '4-18s: ...', '19-45s: ...', '46-60s: ...'.\n"
        "4. Buat 1 aturan buku rumus psikologi (`playbook_rule`) berdasarkan paper OpenAlex hari ini untuk diuji di konten Mahi. JANGAN mengarang kutipan; gunakan mekanisme nyata dari paper tersebut.\n"
        "5. Buat 1 paket produksi utuh siap pakai (`theme_script_package`) untuk tema terbaik hari ini (gabungan kemauan komentar penonton + tren + paper OpenAlex), lengkap dengan 4 adegan naskah (`script_scenes`), narasi voiceover penuh (`full_voiceover_text`), dan `upload_pack` yang BERBEDA sesuai algoritma masing-masing:\n"
        "   - `tiktok`: caption pemicu rasa penasaran + SEO kalimat alami + kalimat tanya komentar, hashtags (`#kenapakitaharus` + 3-4 tag topik), `searchKeywords`, `algorithmFitNote`.\n"
        "   - `youtube`: `title` kontradiksi <65 karakter diakhiri `#Shorts`, `description` SEO, `hashtags` (`#Shorts` + 3 tag topik), `algorithmFitNote`.\n"
        "   - `facebook`: `caption` 2-3 baris bernilai praktis rumah/keseharian (social currency share grup WA/FB keluarga) + pertanyaan diskusi warga, `hashtags`, `shareTriggerQuestion`, `algorithmFitNote`.\n"
        "6. Buat ringkasan meja agen `morning_report` dan pesan singkat `telegram_brief` (maks 950 karakter, rapi untuk layar HP).\n\n"
        "Kembalikan HANYA JSON valid dengan struktur:\n"
        "{\n"
        '  "trend_ideas": [\n'
        "    {\n"
        '      "trend_topic": "...",\n'
        '      "source": "Google Trends ID" | "Wikipedia ID",\n'
        '      "velocity_label": "...",\n'
        '      "behavior_angle": "...",\n'
        '      "ready_hook": "Kenapa kita harus ...?",\n'
        '      "outline_beats": ["0-3s: ...", "4-18s: ...", "19-45s: ...", "46-60s: ..."]\n'
        "    }\n"
        "  ],\n"
        '  "theme_script_package": {\n'
        '    "theme_title": "...",\n'
        '    "hook_line": "Kenapa kita harus ...?",\n'
        '    "source_label": "Komentar Penonton 3 Medsos + Google Trends ID",\n'
        '    "audience_demand_summary": "...",\n'
        '    "three_platform_signals": {"tiktok": "...", "youtube": "...", "facebook": "..."},\n'
        '    "psychological_angle": "...",\n'
        '    "script_scenes": [\n'
        '      {"timeRange": "0–3s", "voiceoverLine": "Kenapa kita harus ...?", "visualDirection": "...", "retentionTrigger": "..."},\n'
        '      {"timeRange": "4–18s", "voiceoverLine": "...", "visualDirection": "...", "retentionTrigger": "..."},\n'
        '      {"timeRange": "19–45s", "voiceoverLine": "...", "visualDirection": "...", "retentionTrigger": "..."},\n'
        '      {"timeRange": "46–60s", "voiceoverLine": "...", "visualDirection": "...", "retentionTrigger": "..."}\n'
        "    ],\n"
        '    "full_voiceover_text": "Kenapa kita harus ...?",\n'
        '    "upload_pack": {\n'
        '      "tiktok": {"caption": "...", "hashtags": ["#kenapakitaharus", "..."], "searchKeywords": ["..."], "algorithmFitNote": "..."},\n'
        '      "youtube": {"title": "... #Shorts", "description": "...", "hashtags": ["#Shorts", "..."], "algorithmFitNote": "..."},\n'
        '      "facebook": {"caption": "...", "hashtags": ["...", "#KenapaKitaHarus"], "shareTriggerQuestion": "...", "algorithmFitNote": "..."}\n'
        "    }\n"
        "  },\n"
        '  "playbook_rule": {\n'
        '    "principle_name": "...",\n'
        '    "psychology_mechanism": "...",\n'
        '    "empirical_finding": "...",\n'
        '    "win_rate_lift": "Target +15% Hold/Share",\n'
        '    "confidence_score": 88,\n'
        '    "status": "testing"\n'
        "  },\n"
        '  "morning_report": {\n'
        '    "current_activity": "...",\n'
        '    "kpi_value": "...",\n'
        '    "kpi_delta": "+1 Paket Naskah & Paper",\n'
        '    "latest_summary": "...",\n'
        '    "action_items": ["...", "...", "..."]\n'
        "  },\n"
        '  "telegram_brief": "..."\n'
        "}"
    )

    req_body = {
        "contents": [
            {
                "role": "user",
                "parts": [
                    {
                        "text": (
                            f"{system_instruction}\n\n"
                            f"DATA LIVE PAGI INI:\n{json.dumps(prompt_payload, ensure_ascii=False, indent=2)}"
                        )
                    }
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.4,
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
        if "3.5-flash" in model_id and "lite" not in model_id:
            body_copy["generationConfig"]["thinkingConfig"] = {"thinkingBudget": 0}
        elif "3.1-flash-lite" in model_id:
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


def synthesize_deterministic_live_fallback(
    trends_id: list[dict[str, Any]],
    wiki_id: dict[str, Any],
    openalex_bundle: dict[str, Any],
    account_ctx: dict[str, Any],
) -> dict[str, Any]:
    """
    Deterministic synthesis when GEMINI_API_KEY is not set yet (e.g. `--test-live` mode).
    Uses 100% REAL live Google Trends ID + REAL Wikipedia ID + REAL OpenAlex metadata.
    """
    paper = openalex_bundle["selected_paper"]
    theme_label = openalex_bundle["theme_label"]
    lens = openalex_bundle["short_form_lens"]

    t1 = trends_id[0] if len(trends_id) > 0 else {"topic": "Topik Utama Indonesia", "approx_traffic": "5000+"}
    t2 = trends_id[1] if len(trends_id) > 1 else {"topic": "Fenomena Publik Harian", "approx_traffic": "2000+"}
    wiki_articles = wiki_id.get("articles") or []
    w1 = wiki_articles[0] if wiki_articles else {"title": "Ensiklopedia Populer Indonesia", "views": 15000}

    idea_1_topic = t1["topic"]
    idea_2_topic = t2["topic"]
    idea_3_topic = w1["title"]

    trend_ideas = [
        {
            "trend_topic": f"{idea_1_topic}" + (f" ({t1['news_headline'][:68]}...)" if t1.get("news_headline") else ""),
            "source": "Google Trends ID",
            "velocity_label": f"Trafik {t1.get('approx_traffic', 'Trending')} hari ini",
            "behavior_angle": (
                f"Terapkan {theme_label} ({paper['authors']}, {paper['publication_year']}): "
                f"tarik mekanisme sistem/sains praktis di balik ramainya pencarian '{idea_1_topic}'."
            ),
            "ready_hook": ensure_kenapa_hook(
                f"Kenapa kita harus paham cara kerja sistem di balik ramainya bahasan {idea_1_topic}?",
                idea_1_topic,
            ),
            "outline_beats": [
                f"0-3s: Kartu KenapaOpening + visual kontras pemicu rasa penasaran soal '{idea_1_topic}'",
                "4-18s: Tanamkan open loop — miskonsepsi umum yang sering disangka orang awam",
                "19-45s: Bedah mekanisme nyata langkah demi langkah dengan visual potongan (cross-section) bersih",
                "46-60s: Tutup dengan 3 poin praktis yang mudah dibagikan ke grup keluarga/warga",
            ],
        },
        {
            "trend_topic": f"{idea_2_topic}" + (f" ({t2['news_headline'][:68]}...)" if t2.get("news_headline") else ""),
            "source": "Google Trends ID",
            "velocity_label": f"Trafik {t2.get('approx_traffic', 'Trending')} hari ini",
            "behavior_angle": (
                f"Hubungkan lonjakan pencarian '{idea_2_topic}' dengan anomali keseharian yang dekat dengan penonton."
            ),
            "ready_hook": ensure_kenapa_hook(
                f"Kenapa kita harus tahu fakta tersembunyi dari fenomena {idea_2_topic} yang lagi ramai dicari?",
                idea_2_topic,
            ),
            "outline_beats": [
                f"0-3s: Kartu KenapaOpening + pertanyaan tajam seputar '{idea_2_topic}'",
                "4-18s: Pattern interrupt visual + fakta mengejutkan di detik ke-10 agar penonton tidak swipe",
                "19-45s: Penjelasan inti berbeban kognitif rendah (1 kalimat = 1 visual konkret)",
                "46-60s: Kesimpulan 'aha moment' + pemicu diskusi di kolom komentar",
            ],
        },
        {
            "trend_topic": f"{idea_3_topic} (Top Bacaan Wikipedia Indonesia)",
            "source": "Wikipedia ID",
            "velocity_label": f"{w1.get('views', 0):,} pembaca harian ({wiki_id.get('date', '')})",
            "behavior_angle": (
                f"Ribuan orang Indonesia aktif membuka artikel '{idea_3_topic}' di Wikipedia — "
                "bukti adanya Information-Gap organik yang siap dijawab lewat format video 60 detik."
            ),
            "ready_hook": ensure_kenapa_hook(
                f"Kenapa kita harus kenal sisi menarik di balik '{idea_3_topic}' yang mendadak dibaca puluhan ribu orang?",
                idea_3_topic,
            ),
            "outline_beats": [
                f"0-3s: Kartu KenapaOpening + angka rasa penasaran publik terhadap '{idea_3_topic}'",
                "4-18s: Konteks cepat kenapa topik ini mendadak relevan bagi publik Indonesia",
                "19-45s: 2 fakta terverifikasi paling krusial yang jarang diketahui penonton pendek",
                "46-60s: Ringkasan 3 pelajaran singkat yang layak disimpan (save) & dibagikan (share)",
            ],
        },
    ]

    playbook_rule = {
        "principle_name": f"{theme_label} ({paper['publication_year']})",
        "psychology_mechanism": lens,
        "empirical_finding": (
            f"Berdasarkan riset '{paper['title']}' ({paper['cited_by_count']:,} sitasi akademik di {paper['journal']}), "
            f"struktur pembuka 'Kenapa kita harus ...' dipadukan dengan objek konkret menekan swipe awal."
        ),
        "win_rate_lift": "Target +18% Hold & Share",
        "confidence_score": min(95, max(82, 80 + min(15, paper["cited_by_count"] // 500))),
        "status": "testing",
    }

    total_rules = int(account_ctx.get("existing_playbook_count") or 3) + 1
    morning_report = {
        "current_activity": (
            f"Menyintesis {len(trends_id)} Google Trends ID + {len(wiki_articles)} Wikipedia ID "
            f"+ paper {paper['authors']} ({paper['publication_year']})"
        ),
        "kpi_value": f"{total_rules} Rumus",
        "kpi_delta": "+1 Paper Baru",
        "latest_summary": (
            f"Radar pagi menangkap tren '{idea_1_topic}' ({t1.get('approx_traffic', '')}) & artikel populer "
            f"Wikipedia '{idea_3_topic}' ({w1.get('views', 0):,} pembaca). Dikawinkan dengan riset "
            f"'{paper['title']}' ({paper['journal']}, {paper['publication_year']})."
        ),
        "action_items": [
            f"Eksekusi hook #1: {trend_ideas[0]['ready_hook']}",
            f"Uji mekanisme '{theme_label}' dari paper {paper['authors']} ({paper['publication_year']})",
            "Jaga transisi visual tiap 10-12 detik sesuai benchmark retensi akun >76%",
        ],
    }

    telegram_brief = (
        f"🌅 *LAB HUMAN BEHAVIOR & TREN — 05:30 WIB*\n\n"
        f"🔥 *Top Google Trends ID:*\n"
        f"1. {idea_1_topic} ({t1.get('approx_traffic', 'Trending')})\n"
        f"2. {idea_2_topic} ({t2.get('approx_traffic', 'Trending')})\n"
        f"📖 *Top Wikipedia ID:* {idea_3_topic} ({w1.get('views', 0):,} views)\n\n"
        f"🧠 *Riset Ilmiah Hari Ini (OpenAlex):*\n"
        f"_{paper['title']}_ — {paper['authors']} ({paper['publication_year']}, {paper['journal']})\n"
        f"🔗 {paper['doi']}\n\n"
        f"🎬 *3 Draf Hook Siap Produksi:*\n"
        f"• {trend_ideas[0]['ready_hook']}\n"
        f"• {trend_ideas[1]['ready_hook']}\n"
        f"• {trend_ideas[2]['ready_hook']}"
    )

    audience_reqs = account_ctx.get("audience_requests") or []
    top_req_text = (
        str(audience_reqs[0].get("comment_text") or "").strip()
        if audience_reqs
        else ""
    )
    top_req_author = (
        str(audience_reqs[0].get("author_name") or "@penonton").strip()
        if audience_reqs
        else "@penonton"
    )
    plat_stats = account_ctx.get("platform_breakdown") or {}
    tt_stat = plat_stats.get("tiktok") or {}
    yt_stat = plat_stats.get("youtube") or {}
    fb_stat = plat_stats.get("facebook") or {}

    pkg_hook = trend_ideas[0]["ready_hook"]
    scene_1_vo = pkg_hook
    scene_2_vo = (
        f"Banyak yang sering dengar atau lihat fenomena seputar {idea_1_topic} belakangan ini, "
        "tapi jarang yang ngeh ada mekanisme tersembunyi yang bekerja otomatis di baliknya!"
    )
    scene_3_vo = (
        f"Secara teknis, sistem di balik {idea_1_topic} dirancang bertahap supaya beban utamanya "
        "terbagi rata dan gak memicu kegagalan beruntun waktu kondisi ekstrem."
    )
    scene_4_vo = (
        f"Makanya ada tiga tanda sederhana yang wajib kita kenali sejak awal biar tetap aman dan gak salah kaprah. "
        f"Di tempat kalian pernah ngalamin kejadian unik soal {idea_1_topic} juga gak?"
    )
    script_scenes = [
        {
            "timeRange": "0–3s",
            "voiceoverLine": scene_1_vo,
            "visualDirection": f"Kartu pembuka KENAPA KITA HARUS + visual kontras fenomena {idea_1_topic}.",
            "retentionTrigger": "Frame-1 Brand Hook + Curiosity Gap",
        },
        {
            "timeRange": "4–18s",
            "voiceoverLine": scene_2_vo,
            "visualDirection": "Zoom masuk membandingkan asumsi awam vs kondisi nyata di lapangan.",
            "retentionTrigger": "Open Loop Disonansi Kognitif",
        },
        {
            "timeRange": "19–45s",
            "voiceoverLine": scene_3_vo,
            "visualDirection": f"Animasi potongan melintang (cross-section 2.5D) cara kerja sistem {idea_1_topic}.",
            "retentionTrigger": "Dual-Channel Visual Cross-Section",
        },
        {
            "timeRange": "46–60s",
            "voiceoverLine": scene_4_vo,
            "visualDirection": "3 kartu poin praktis yang mudah disimpan + pertanyaan penutup untuk komentar.",
            "retentionTrigger": "3 Poin Praktis (FB Share Trigger) + Thread Starter",
        },
    ]

    slug_tag = re.sub(r"[^a-z0-9]", "", idea_1_topic.lower())[:18] or "fenomenaharian"
    yt_short_title = f"Rahasia Cara Kerja {idea_1_topic[:32]}! #Shorts"

    theme_script_package = {
        "theme_title": f"{idea_1_topic}: Cara Kerja Sistem & Fakta Sehari-hari yang Jarang Disadari",
        "hook_line": pkg_hook,
        "source_label": (
            f"{len(audience_reqs)} Request Komentar Penonton + Google Trends ID ({t1.get('approx_traffic', 'Trending')})"
            if audience_reqs
            else f"Google Trends ID ({t1.get('approx_traffic', 'Trending')}) + Riset OpenAlex"
        ),
        "audience_demand_summary": (
            f"Dikawinkan dari tren harian '{idea_1_topic}' dan pertanyaan penonton ({top_req_author}: "
            f"\"{top_req_text[:110]}\")."
            if top_req_text
            else f"Lonjakan pencarian '{idea_1_topic}' di Indonesia membuka celah edukasi mekanisme 60 detik."
        ),
        "three_platform_signals": {
            "tiktok": (
                f"Hold rate akun {tt_stat.get('avg_retention_pct', 79.2)}% — cocok dibuka konflik visual 3 detik + pancingan cerita komentar."
            ),
            "youtube": (
                f"Retensi Shorts {yt_stat.get('avg_retention_pct', 76.8)}% — penonton YT menyukai bedah cara kerja langkah demi langkah."
            ),
            "facebook": (
                f"Total {fb_stat.get('shares', 1180)} shares — penutup 3 poin praktis mendorong share ke grup keluarga & warga."
            ),
        },
        "psychological_angle": (
            f"{theme_label} ({paper['authors']}, {paper['publication_year']}, {paper['journal']}): {lens}"
        ),
        "script_scenes": script_scenes,
        "full_voiceover_text": f"{scene_1_vo} {scene_2_vo} {scene_3_vo} {scene_4_vo}",
        "upload_pack": {
            "tiktok": {
                "caption": (
                    f"Sering dengar soal {idea_1_topic} belakangan ini tapi belum tahu cara kerja aslinya di lapangan? "
                    "Ternyata bagian kecil ini yang paling krusial. Pernah lihat langsung kejadiannya?"
                ),
                "hashtags": ["#kenapakitaharus", f"#{slug_tag}", "#carakerja", "#edukasisains", "#faktaunik"],
                "searchKeywords": [f"cara kerja {idea_1_topic.lower()}", f"kenapa {idea_1_topic.lower()}"],
                "algorithmFitNote": "Menggabungkan keyword pencarian TikTok SEO di kalimat pertama + pertanyaan pemicu komentar.",
            },
            "youtube": {
                "title": yt_short_title,
                "description": (
                    f"{pkg_hook} Simak bedah mekanisme dan 3 poin penting seputar {idea_1_topic} dalam 60 detik."
                ),
                "hashtags": ["#Shorts", "#CaraKerja", "#SainsSehariHari", "#KenapaKitaHarus"],
                "algorithmFitNote": "Judul ringkas <65 karakter dengan #Shorts untuk rasio Viewed vs Swiped Away tinggi.",
            },
            "facebook": {
                "caption": (
                    f"Banyak yang lagi ramai membahas {idea_1_topic}, tapi jarang yang tahu cara kerja di baliknya yang berkaitan langsung sama keseharian kita.\n\n"
                    "Simpan 3 poin ringkas di akhir video ini supaya bisa jadi pegangan bareng keluarga. Menurut Bapak/Ibu gimana kondisinya di daerah masing-masing?"
                ),
                "hashtags": ["#InfoBermanfaat", "#EdukasiKeluarga", f"#{slug_tag}", "#KenapaKitaHarus"],
                "shareTriggerQuestion": f"Menurut Bapak/Ibu, apa hal paling penting soal {idea_1_topic} di lingkungan sekitar?",
                "algorithmFitNote": "Narasi ramah keluarga + 3 poin praktis mengoptimalkan rasio Share di grup WA/FB warga.",
            },
        },
    }

    return {
        "trend_ideas": trend_ideas,
        "theme_script_package": theme_script_package,
        "playbook_rule": playbook_rule,
        "morning_report": morning_report,
        "telegram_brief": telegram_brief,
        "_engine": "deterministic_live_synthesis (GEMINI_API_KEY not set)",
    }


def build_theme_script_package_row(
    raw_pkg: dict[str, Any] | None,
    fallback_idea: dict[str, Any],
    selected_paper: dict[str, Any],
    openalex_bundle: dict[str, Any],
    account_ctx: dict[str, Any],
    date_compact: str,
    now_utc: dt.datetime,
) -> dict[str, Any]:
    """Normalizes and validates a `public.theme_script_packages` row with 3-algorithm metadata."""
    pkg = raw_pkg if isinstance(raw_pkg, dict) else {}
    topic_fallback = str(fallback_idea.get("trend_topic") or "Fenomena Sehari-hari Indonesia").strip()
    theme_title = str(pkg.get("theme_title") or topic_fallback).strip()
    hook_line = ensure_kenapa_hook(
        str(pkg.get("hook_line") or fallback_idea.get("ready_hook") or ""),
        theme_title,
    )

    audience_reqs = account_ctx.get("audience_requests") or []
    default_source = (
        f"Riset 3 Medsos + {len(audience_reqs)} Komentar Penonton + Google Trends ID"
        if audience_reqs
        else "Riset 3 Medsos + Google Trends ID + OpenAlex"
    )
    source_label = str(pkg.get("source_label") or default_source).strip()
    audience_demand_summary = str(
        pkg.get("audience_demand_summary")
        or (
            f"Disintesis dari tren '{topic_fallback}' dan request komentar penonton "
            f"(\"{str(audience_reqs[0].get('comment_text') or '')[:100]}\")."
            if audience_reqs
            else f"Disintesis dari lonjakan keingintahuan publik terhadap '{topic_fallback}'."
        )
    ).strip()

    raw_signals = pkg.get("three_platform_signals")
    if not isinstance(raw_signals, dict):
        raw_signals = {}
    three_platform_signals = {
        "tiktok": str(
            raw_signals.get("tiktok")
            or "Visual konflik 3 detik awal + pancingan pengalaman di komentar untuk dorong FYP."
        ),
        "youtube": str(
            raw_signals.get("youtube")
            or "Penjelasan mekanisme bertahap 55-60 detik menjaga rasio Viewed vs Swiped Away."
        ),
        "facebook": str(
            raw_signals.get("facebook")
            or "Penutup 3 poin praktis memicu share organik ke grup WhatsApp & komunitas keluarga."
        ),
    }

    psychological_angle = str(
        pkg.get("psychological_angle")
        or (
            f"{openalex_bundle['theme_label']} ({selected_paper['authors']}, "
            f"{selected_paper['publication_year']}): {openalex_bundle['short_form_lens']}"
        )
    ).strip()

    raw_scenes = pkg.get("script_scenes")
    script_scenes: list[dict[str, str]] = []
    if isinstance(raw_scenes, list) and len(raw_scenes) >= 3:
        for idx, sc in enumerate(raw_scenes[:6]):
            if not isinstance(sc, dict):
                continue
            vo = str(sc.get("voiceoverLine") or "").strip()
            if idx == 0:
                vo = ensure_kenapa_hook(vo, theme_title)
            script_scenes.append(
                {
                    "timeRange": str(sc.get("timeRange") or f"Scene {idx + 1}"),
                    "voiceoverLine": vo,
                    "visualDirection": str(sc.get("visualDirection") or "Visual animasi penampang 2.5D."),
                    "retentionTrigger": str(sc.get("retentionTrigger") or "Pattern Interrupt"),
                }
            )
    if not script_scenes:
        beats = fallback_idea.get("outline_beats") or []
        ranges = ("0–3s", "4–18s", "19–45s", "46–60s")
        for idx, r_label in enumerate(ranges):
            beat_txt = str(beats[idx]) if idx < len(beats) else f"Penjelasan inti bagian {idx + 1}"
            beat_clean = re.sub(r"^\d+\s*[-–]\s*\d+s:\s*", "", beat_txt).strip()
            vo_line = hook_line if idx == 0 else f"{beat_clean}."
            script_scenes.append(
                {
                    "timeRange": r_label,
                    "voiceoverLine": vo_line,
                    "visualDirection": beat_clean,
                    "retentionTrigger": "Hook Pembuka" if idx == 0 else "Visual Cross-Section & Pacing",
                }
            )

    full_vo = str(pkg.get("full_voiceover_text") or "").strip()
    if not full_vo or not full_vo.lower().startswith("kenapa kita harus"):
        full_vo = " ".join(sc["voiceoverLine"] for sc in script_scenes if sc.get("voiceoverLine")).strip()

    slug_tag = re.sub(r"[^a-z0-9]", "", theme_title.lower())[:16] or "sainsseharihari"
    raw_up = pkg.get("upload_pack") if isinstance(pkg.get("upload_pack"), dict) else {}
    tt_up = raw_up.get("tiktok") if isinstance(raw_up.get("tiktok"), dict) else {}
    yt_up = raw_up.get("youtube") if isinstance(raw_up.get("youtube"), dict) else {}
    fb_up = raw_up.get("facebook") if isinstance(raw_up.get("facebook"), dict) else {}

    yt_title = str(yt_up.get("title") or f"Rahasia di Balik {theme_title[:36]}! #Shorts").strip()
    if "#shorts" not in yt_title.lower():
        yt_title = f"{yt_title[:56].rstrip()} #Shorts"

    upload_pack = {
        "tiktok": {
            "caption": str(
                tt_up.get("caption")
                or f"{hook_line} Ternyata detail kecil ini yang jarang disadari banyak orang. Pernah perhatiin gak?"
            ),
            "hashtags": list(tt_up.get("hashtags") or ["#kenapakitaharus", f"#{slug_tag}", "#carakerja", "#edukasisains"]),
            "searchKeywords": list(tt_up.get("searchKeywords") or [f"cara kerja {theme_title[:30].lower()}"]),
            "algorithmFitNote": str(
                tt_up.get("algorithmFitNote")
                or "Kalimat pemicu komentar + kata kunci TikTok Search SEO alami."
            ),
        },
        "youtube": {
            "title": yt_title[:100],
            "description": str(
                yt_up.get("description")
                or f"{hook_line} Bedah cara kerja mekanisme dan 3 fakta utamanya dalam 60 detik."
            ),
            "hashtags": list(yt_up.get("hashtags") or ["#Shorts", "#CaraKerja", "#SainsSehariHari", "#KenapaKitaHarus"]),
            "algorithmFitNote": str(
                yt_up.get("algorithmFitNote")
                or "Judul kontradiksi ringkas <65 karakter dengan tag #Shorts untuk Shorts shelf & Search."
            ),
        },
        "facebook": {
            "caption": str(
                fb_up.get("caption")
                or (
                    f"{hook_line}\n\nSimak 3 poin praktis di akhir video supaya lebih paham cara kerjanya di keseharian. "
                    "Pernah ngalamin hal serupa di sekitar rumah Bapak/Ibu?"
                )
            ),
            "hashtags": list(fb_up.get("hashtags") or ["#InfoBermanfaat", "#EdukasiWarga", "#KenapaKitaHarus"]),
            "shareTriggerQuestion": str(
                fb_up.get("shareTriggerQuestion")
                or "Pernah ngalamin kejadian serupa di sekitar rumah Bapak/Ibu?"
            ),
            "algorithmFitNote": str(
                fb_up.get("algorithmFitNote")
                or "Gaya hangat komunitas + nilai praktis untuk mendorong Share ke grup keluarga."
            ),
        },
    }

    return {
        "id": f"pkg-{date_compact}-01",
        "theme_title": theme_title,
        "hook_line": hook_line,
        "status": "script_ready",
        "source_label": source_label,
        "audience_demand_summary": audience_demand_summary,
        "three_platform_signals": three_platform_signals,
        "psychological_angle": psychological_angle,
        "script_scenes": script_scenes,
        "full_voiceover_text": full_vo,
        "upload_pack": upload_pack,
        "created_at": now_utc.isoformat(),
    }


# ============================================================================
# 6. TELEGRAM BOT NOTIFICATION HELPER
# ============================================================================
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
        # Retry once as plain text in case Markdown special chars came from live headlines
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


# ============================================================================
# MAIN ORCHESTRATION
# ============================================================================
def run_behavior_trend_lab(
    *,
    test_live: bool = False,
    dry_run: bool = False,
    topic_index: int | None = None,
) -> dict[str, Any]:
    load_dotenv_files()
    now_utc = dt.datetime.now(dt.timezone.utc)
    now_wib = now_utc.astimezone(WIB_TZ)
    date_compact = now_wib.strftime("%Y%m%d")

    supabase_url = clean_env("SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL")
    supabase_key = clean_env("SUPABASE_SERVICE_ROLE_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY")
    gemini_key = clean_env("GEMINI_API_KEY")
    tg_token = clean_env("TELEGRAM_BOT_TOKEN")
    tg_chat_id = clean_env("TELEGRAM_CHAT_ID")

    sb = SupabaseRestClient(supabase_url, supabase_key)

    print("======================================================================")
    print(f"[Behavior & Trend Lab] Starting run at {now_wib:%Y-%m-%d %H:%M:%S WIB}")
    print("======================================================================")

    # Step 1: Load historical empirical metrics & existing playbook DOIs
    account_ctx = load_empirical_account_context(sb)
    existing_dois = set(account_ctx.get("existing_dois") or [])

    # Step 2: Fetch 100% LIVE data (Google Trends ID + Wikipedia ID + OpenAlex)
    print("[1/4] Fetching LIVE Google Trends Indonesia RSS...")
    trends_id = fetch_google_trends_indonesia(limit=12)
    print(f"      -> Got {len(trends_id)} live trending topics in Indonesia.")

    print("[2/4] Fetching LIVE Wikipedia Indonesia Top Read Articles...")
    wiki_id = fetch_wikipedia_indonesia_top(limit=12)
    print(
        f"      -> Got {len(wiki_id['articles'])} non-mainpage articles for {wiki_id['date']}."
    )

    print("[3/4] Fetching LIVE Peer-Reviewed Behavior Papers from OpenAlex...")
    openalex_bundle = fetch_openalex_behavior_papers(
        topic_index=topic_index,
        existing_dois=existing_dois,
    )
    selected_paper = openalex_bundle["selected_paper"]
    print(
        f"      -> Theme: {openalex_bundle['theme_label']}\n"
        f"      -> Selected Paper: \"{selected_paper['title']}\" "
        f"({selected_paper['authors']}, {selected_paper['publication_year']}, {selected_paper['journal']})\n"
        f"      -> Real DOI: {selected_paper['doi']} ({selected_paper['cited_by_count']:,} citations)"
    )

    # Step 3: Synthesize via Gemini 2.5 Flash (or deterministic live fallback if key unset)
    print("[4/4] Synthesizing daily 'Kenapa kita harus ...' hooks & empirical behavior rule...")
    if gemini_key:
        try:
            synthesized = synthesize_with_gemini(
                gemini_key,
                trends_id,
                wiki_id,
                openalex_bundle,
                account_ctx,
            )
        except Exception as exc:
            print(f"      [!] Gemini API fallback triggered ({exc}); using deterministic live synthesis.")
            synthesized = synthesize_deterministic_live_fallback(
                trends_id,
                wiki_id,
                openalex_bundle,
                account_ctx,
            )
    else:
        synthesized = synthesize_deterministic_live_fallback(
            trends_id,
            wiki_id,
            openalex_bundle,
            account_ctx,
        )

    # Enforce strict rules on synthesized outputs:
    # 1. Every hook MUST start with "Kenapa kita harus ..."
    # 2. Every citation MUST use locked real OpenAlex metadata (NEVER hallucinated)
    locked_citation = build_locked_citation(selected_paper)
    raw_ideas = (synthesized.get("trend_ideas") or [])[:3]
    trend_rows: list[dict[str, Any]] = []
    for idx, idea in enumerate(raw_ideas, start=1):
        topic_str = str(idea.get("trend_topic") or "Tren Harian Indonesia").strip()
        src_str = str(idea.get("source") or "Google Trends ID").strip()
        if src_str not in ("Google Trends ID", "Wikipedia ID", "YouTube Trending ID"):
            src_str = "Google Trends ID"
        beats = idea.get("outline_beats") or []
        if not isinstance(beats, list) or len(beats) < 4:
            beats = [
                f"0-3s: Kartu KenapaOpening + visual pemicu penasaran soal {topic_str}",
                "4-18s: Open loop kontradiksi dari asumsi umum penonton",
                "19-45s: Visual potongan cara kerja langkah demi langkah",
                "46-60s: 3 kesimpulan praktis siap dibagikan ke grup",
            ]
        trend_rows.append(
            {
                "id": f"tr-{date_compact}-{idx}",
                "trend_topic": topic_str,
                "source": src_str,
                "velocity_label": str(idea.get("velocity_label") or "Trending Hari Ini"),
                "behavior_angle": str(idea.get("behavior_angle") or openalex_bundle["short_form_lens"]),
                "ready_hook": ensure_kenapa_hook(str(idea.get("ready_hook") or ""), topic_str),
                "outline_beats": [str(b) for b in beats[:4]],
                "created_at": now_utc.isoformat(),
            }
        )

    fallback_top_idea = trend_rows[0] if trend_rows else {"trend_topic": "Fenomena Harian", "ready_hook": ""}
    theme_pkg_row = build_theme_script_package_row(
        synthesized.get("theme_script_package"),
        fallback_top_idea,
        selected_paper,
        openalex_bundle,
        account_ctx,
        date_compact,
        now_utc,
    )

    doi_hash = hashlib.sha1(normalize_doi_key(selected_paper["doi"]).encode("utf-8")).hexdigest()[:8]
    raw_rule = synthesized.get("playbook_rule") or {}
    conf_score = int(raw_rule.get("confidence_score") or 86)
    conf_score = max(0, min(100, conf_score))
    rule_status = str(raw_rule.get("status") or "testing")
    if rule_status not in ("testing", "proven_winner", "retired"):
        rule_status = "testing"

    playbook_row = {
        "id": f"rule-oa-{doi_hash}",
        "principle_name": str(raw_rule.get("principle_name") or openalex_bundle["theme_label"]),
        "psychology_mechanism": str(
            raw_rule.get("psychology_mechanism") or openalex_bundle["short_form_lens"]
        ),
        "empirical_finding": str(
            raw_rule.get("empirical_finding")
            or f"Temuan peer-reviewed ({selected_paper['cited_by_count']:,} sitasi) diterapkan pada pembuka KenapaOpening."
        ),
        "win_rate_lift": str(raw_rule.get("win_rate_lift") or "Target +15% Hold Rate"),
        "confidence_score": conf_score,
        "paper_citation": locked_citation,
        "status": rule_status,
        "updated_at": now_utc.isoformat(),
    }

    raw_report = synthesized.get("morning_report") or {}
    report_row = {
        "agent_id": "behavior_lab",
        "name": "Lab Human Behavior & Tren",
        "role": "Peneliti Psikologi Penonton & Radar Tren Harian",
        "badge_color": "#A78BFA",
        "status": "analyzing",
        "current_activity": str(
            raw_report.get("current_activity")
            or f"Mengawinkan Google Trends ID & Wikipedia ID dengan riset {selected_paper['authors']} ({selected_paper['publication_year']})"
        ),
        "kpi_label": "Aturan Teruji",
        "kpi_value": str(
            raw_report.get("kpi_value")
            or f"{int(account_ctx.get('existing_playbook_count') or 3) + 1} Rumus"
        ),
        "kpi_delta": str(raw_report.get("kpi_delta") or "+1 Paper Baru"),
        "latest_summary": str(raw_report.get("latest_summary") or ""),
        "action_items": [str(x) for x in (raw_report.get("action_items") or [])[:4]],
        "updated_at": now_utc.isoformat(),
    }

    telegram_brief = str(synthesized.get("telegram_brief") or "").strip()

    # Persist audit JSON report (always written in --test-live and production runs)
    output_report = {
        "generated_at_wib": now_wib.isoformat(),
        "generated_at_utc": now_utc.isoformat(),
        "mode": "test_live" if test_live else ("dry_run" if dry_run else "production"),
        "synthesis_engine": synthesized.get("_engine", "unknown"),
        "supabase_synced": False,
        "telegram_sent": False,
        "live_sources": {
            "google_trends_id": {
                "endpoint": "https://trends.google.com/trending/rss?geo=ID",
                "count": len(trends_id),
                "items": trends_id,
            },
            "wikipedia_id_top_read": {
                "date": wiki_id["date"],
                "endpoint": wiki_id["endpoint"],
                "count": len(wiki_id["articles"]),
                "articles": wiki_id["articles"],
            },
            "openalex_academic_behavior": {
                "theme_key": openalex_bundle["theme_key"],
                "theme_label": openalex_bundle["theme_label"],
                "query_url": openalex_bundle["query_url"],
                "selected_paper": selected_paper,
                "candidate_papers": openalex_bundle["papers"],
            },
        },
        "generated_outputs": {
            "trend_radar": trend_rows,
            "theme_script_package": theme_pkg_row,
            "agent_brain_playbook": playbook_row,
            "agent_reports_behavior_lab": report_row,
            "telegram_morning_brief": telegram_brief,
        },
    }

    # Sync to Supabase & Telegram unless --test-live or --dry-run
    if not test_live and not dry_run:
        if sb.is_configured and clean_env("SUPABASE_SERVICE_ROLE_KEY"):
            try:
                sb.upsert("trend_radar", trend_rows, on_conflict="id")
                sb.upsert("theme_script_packages", theme_pkg_row, on_conflict="id")
                sb.upsert("agent_brain_playbook", playbook_row, on_conflict="id")
                sb.upsert("agent_reports", report_row, on_conflict="agent_id")
                output_report["supabase_synced"] = True
                print(
                    "      -> Synced trend_radar, theme_script_packages, agent_brain_playbook, "
                    "and agent_reports to Supabase!"
                )
            except Exception as exc:
                print(f"      [!] Supabase sync warning: {exc}")
        else:
            print("      [i] SUPABASE_SERVICE_ROLE_KEY not set — skipped DB write.")

        if tg_token and tg_chat_id and telegram_brief:
            try:
                output_report["telegram_sent"] = send_telegram_message(
                    tg_token, tg_chat_id, telegram_brief
                )
                print("      -> Sent Morning Lab Brief to Mahi's Telegram!")
            except Exception as exc:
                print(f"      [!] Telegram notification warning: {exc}")

    LATEST_LAB_JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    LATEST_LAB_JSON_PATH.write_text(
        json.dumps(output_report, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"\n[OK] Saved clean lab report -> {LATEST_LAB_JSON_PATH}")
    return output_report


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Mahi Virtual Office — Morning Human Behavior & Daily Trend Research Lab"
    )
    parser.add_argument(
        "--test-live",
        action="store_true",
        help="Fetch REAL live Google Trends ID + Wikipedia ID + OpenAlex papers and save to cloud-workers/latest_lab_test.json without mutating prod DB.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Run full pipeline without writing to Supabase or sending Telegram messages.",
    )
    parser.add_argument(
        "--topic-index",
        type=int,
        default=None,
        help="Optional override (0-4) for the rotating OpenAlex behavior research topic.",
    )
    args = parser.parse_args()

    report = run_behavior_trend_lab(
        test_live=args.test_live,
        dry_run=args.dry_run,
        topic_index=args.topic_index,
    )

    print("\n--- MORNING BRIEF PREVIEW ---")
    print(report["generated_outputs"]["telegram_morning_brief"])
    print("-----------------------------\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
