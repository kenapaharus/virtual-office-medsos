import { NextResponse } from "next/server";
import { fetchLiveLabSnapshot } from "@/lib/liveLabEngine";
import {
  isSupabaseConfigured,
  SEED_DASHBOARD_DATA,
  supabase,
} from "@/lib/supabase";
import type {
  AgentDesk,
  AgentId,
  BehaviorPlaybookRule,
  ChiefBriefingItem,
  CommentIntentType,
  CommentReplyStatus,
  DashboardPayload,
  PlatformAlgorithmPack,
  PlatformId,
  ScriptSceneBeat,
  SocialCommentItem,
  ThemeScriptPackage,
  TrendIdea,
  VideoPostSummary,
} from "@/lib/types";

export const dynamic = "force-dynamic";

interface DbVideoRow {
  id: string;
  title: string;
  hook_line: string | null;
  caption: string | null;
  storage_path: string | null;
  status: string | null;
  scheduled_for: string | null;
  tiktok_id: string | null;
  youtube_id: string | null;
  fb_id: string | null;
  script_text?: string | null;
  tiktok_caption?: string | null;
  tiktok_hashtags?: string | null;
  youtube_title?: string | null;
  youtube_description?: string | null;
  youtube_hashtags?: string | null;
  fb_caption?: string | null;
  fb_hashtags?: string | null;
  algorithm_notes?: unknown;
  created_at: string | null;
}

interface DbMetricRow {
  id: string;
  video_id: string;
  platform: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  retention_pct: number | string | null;
  followers_delta: number | null;
  captured_at: string | null;
}

interface DbAgentRow {
  agent_id: string;
  name: string;
  role: string;
  badge_color: string | null;
  status: string | null;
  current_activity: string | null;
  kpi_label: string | null;
  kpi_value: string | null;
  kpi_delta: string | null;
  latest_summary: string | null;
  action_items: unknown;
  updated_at: string | null;
}

interface DbPlaybookRow {
  id: string;
  principle_name: string;
  psychology_mechanism: string;
  empirical_finding: string;
  win_rate_lift: string | null;
  confidence_score: number | null;
  paper_citation: unknown;
  status: string | null;
  updated_at: string | null;
}

interface DbTrendRow {
  id: string;
  trend_topic: string;
  source: string | null;
  velocity_label: string | null;
  behavior_angle: string | null;
  ready_hook: string | null;
  outline_beats: unknown;
  created_at: string | null;
}

interface DbThemePackageRow {
  id: string;
  theme_title: string;
  hook_line: string;
  status: string | null;
  source_label: string | null;
  audience_demand_summary: string | null;
  three_platform_signals: unknown;
  psychological_angle: string | null;
  script_scenes: unknown;
  full_voiceover_text: string | null;
  upload_pack: unknown;
  created_at: string | null;
}

interface DbSocialCommentRow {
  id: string;
  video_id: string;
  video_title: string | null;
  platform: string;
  external_comment_id: string | null;
  author_name: string | null;
  comment_text: string;
  intent_type: string | null;
  draft_reply: string | null;
  final_reply: string | null;
  anti_slop_score: number | null;
  anti_slop_notes: string | null;
  reply_status: string | null;
  is_audience_request: boolean | null;
  created_at: string | null;
  replied_at: string | null;
}

interface DbChiefBriefingRow {
  id: string;
  slot: string;
  report_date: string | null;
  time_wib_label: string | null;
  headline: string;
  summary_text: string;
  team_work_recap: unknown;
  upload_results: unknown;
  comment_stats: unknown;
  next_actions: unknown;
  created_at: string | null;
}

const AGENT_ORDER: AgentId[] = [
  "chief",
  "tiktok",
  "youtube",
  "facebook",
  "behavior_lab",
];

const PLATFORMS: PlatformId[] = ["tiktok", "youtube", "facebook"];

function isAgentId(val: string): val is AgentId {
  return (AGENT_ORDER as string[]).includes(val);
}

function isPlatformId(val: string): val is PlatformId {
  return (PLATFORMS as string[]).includes(val);
}

function normalizeAgentStatus(
  raw: string | null
): "working" | "analyzing" | "standby" {
  if (raw === "working" || raw === "analyzing" || raw === "standby") {
    return raw;
  }
  return "standby";
}

function normalizeVideoStatus(
  raw: string | null
): "published" | "scheduled" | "draft_inbox" {
  if (raw === "published" || raw === "draft_inbox") {
    return raw;
  }
  return "scheduled";
}

function normalizePlaybookStatus(
  raw: string | null
): "proven_winner" | "testing" | "retired" {
  if (
    raw === "proven_winner" ||
    raw === "testing" ||
    raw === "retired"
  ) {
    return raw;
  }
  return "testing";
}

function normalizeTrendSource(
  raw: string | null
): "Google Trends ID" | "YouTube Trending ID" | "Wikipedia ID" {
  if (
    raw === "Google Trends ID" ||
    raw === "YouTube Trending ID" ||
    raw === "Wikipedia ID"
  ) {
    return raw;
  }
  if (raw?.toLowerCase().includes("youtube")) {
    return "YouTube Trending ID";
  }
  if (raw?.toLowerCase().includes("wiki")) {
    return "Wikipedia ID";
  }
  return "Google Trends ID";
}

function normalizeThemeStatus(
  raw: string | null
): ThemeScriptPackage["status"] {
  if (
    raw === "suggested_theme" ||
    raw === "script_ready" ||
    raw === "queued_to_upload"
  ) {
    return raw;
  }
  return "script_ready";
}

function normalizeCommentIntent(raw: string | null): CommentIntentType {
  if (
    raw === "question" ||
    raw === "praise" ||
    raw === "debate" ||
    raw === "topic_request"
  ) {
    return raw;
  }
  return "question";
}

function normalizeCommentReplyStatus(raw: string | null): CommentReplyStatus {
  if (
    raw === "pending_review" ||
    raw === "auto_replied" ||
    raw === "replied" ||
    raw === "copied"
  ) {
    return raw;
  }
  return "pending_review";
}

function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === "string" ? item : String(item)))
      .filter((item) => item.trim().length > 0);
  }
  if (typeof raw === "string" && raw.trim().length > 0) {
    return raw
      .split(/[\s,]+/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function parseHashtagString(raw: string | null | undefined, fallback: string[]): string[] {
  if (!raw || !raw.trim()) return fallback;
  const tags = raw
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => (t.startsWith("#") ? t : `#${t}`));
  return tags.length > 0 ? tags : fallback;
}

function parseUploadPackJson(
  raw: unknown,
  fallbackTitle: string
): PlatformAlgorithmPack {
  const obj =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const tt =
    obj.tiktok && typeof obj.tiktok === "object"
      ? (obj.tiktok as Record<string, unknown>)
      : {};
  const yt =
    obj.youtube && typeof obj.youtube === "object"
      ? (obj.youtube as Record<string, unknown>)
      : {};
  const fb =
    obj.facebook && typeof obj.facebook === "object"
      ? (obj.facebook as Record<string, unknown>)
      : {};

  return {
    tiktok: {
      caption:
        typeof tt.caption === "string" && tt.caption.trim()
          ? tt.caption
          : `Kenapa kita harus tahu cara kerja ${fallbackTitle}?`,
      hashtags:
        parseStringArray(tt.hashtags).length > 0
          ? parseStringArray(tt.hashtags)
          : ["#kenapakitaharus", "#sainsseharihari", "#carakerja"],
      searchKeywords:
        parseStringArray(tt.searchKeywords).length > 0
          ? parseStringArray(tt.searchKeywords)
          : [`cara kerja ${fallbackTitle.toLowerCase().slice(0, 32)}`],
      algorithmFitNote:
        typeof tt.algorithmFitNote === "string" && tt.algorithmFitNote.trim()
          ? tt.algorithmFitNote
          : "Optimasi TikTok Search SEO + pemicu interaksi komentar awal.",
    },
    youtube: {
      title:
        typeof yt.title === "string" && yt.title.trim()
          ? yt.title
          : `${fallbackTitle.slice(0, 52)} #Shorts`,
      description:
        typeof yt.description === "string" && yt.description.trim()
          ? yt.description
          : `Penjelasan mekanisme ${fallbackTitle} dalam 60 detik.`,
      hashtags:
        parseStringArray(yt.hashtags).length > 0
          ? parseStringArray(yt.hashtags)
          : ["#Shorts", "#SainsSehariHari", "#CaraKerja"],
      algorithmFitNote:
        typeof yt.algorithmFitNote === "string" && yt.algorithmFitNote.trim()
          ? yt.algorithmFitNote
          : "Judul kontradiksi <65 karakter untuk menjaga Viewed vs Swiped Away.",
    },
    facebook: {
      caption:
        typeof fb.caption === "string" && fb.caption.trim()
          ? fb.caption
          : `Penjelasan praktis di balik "${fallbackTitle}" untuk dibagikan ke keluarga.`,
      hashtags:
        parseStringArray(fb.hashtags).length > 0
          ? parseStringArray(fb.hashtags)
          : ["#InfoBermanfaat", "#EdukasiKeluarga", "#KenapaKitaHarus"],
      shareTriggerQuestion:
        typeof fb.shareTriggerQuestion === "string" &&
        fb.shareTriggerQuestion.trim()
          ? fb.shareTriggerQuestion
          : "Pernah mengalami hal serupa di sekitar rumah?",
      algorithmFitNote:
        typeof fb.algorithmFitNote === "string" && fb.algorithmFitNote.trim()
          ? fb.algorithmFitNote
          : "Format manfaat praktis mendorong share ke grup keluarga & warga.",
    },
  };
}

function mapVideoRowUploadPack(v: DbVideoRow): PlatformAlgorithmPack | undefined {
  const notes =
    v.algorithm_notes && typeof v.algorithm_notes === "object"
      ? (v.algorithm_notes as Record<string, unknown>)
      : {};

  if (notes.uploadPack && typeof notes.uploadPack === "object") {
    return parseUploadPackJson(notes.uploadPack, v.title);
  }

  if (notes.tiktok && notes.youtube && notes.facebook) {
    return parseUploadPackJson(notes, v.title);
  }

  const hasPerPlatformCols = Boolean(
    (v.tiktok_caption && v.tiktok_caption.trim()) ||
      (v.youtube_title && v.youtube_title.trim()) ||
      (v.fb_caption && v.fb_caption.trim())
  );

  if (!hasPerPlatformCols) {
    return undefined;
  }

  const ttKeywords = parseStringArray(notes.tiktokSearchKeywords);
  return {
    tiktok: {
      caption: v.tiktok_caption?.trim() || v.caption?.trim() || v.title,
      hashtags: parseHashtagString(v.tiktok_hashtags, [
        "#kenapakitaharus",
        "#sainsseharihari",
        "#carakerja",
      ]),
      searchKeywords:
        ttKeywords.length > 0
          ? ttKeywords
          : [`cara kerja ${v.title.toLowerCase().slice(0, 32)}`],
      algorithmFitNote:
        typeof notes.tiktokAlgorithmFitNote === "string" &&
        notes.tiktokAlgorithmFitNote.trim()
          ? notes.tiktokAlgorithmFitNote
          : "Caption pemicu penasaran + kata kunci TikTok Search SEO.",
    },
    youtube: {
      title:
        v.youtube_title?.trim() || `${v.title.slice(0, 52).trim()} #Shorts`,
      description:
        v.youtube_description?.trim() ||
        v.caption?.trim() ||
        `Simak penjelasan ${v.title} dalam 60 detik.`,
      hashtags: parseHashtagString(v.youtube_hashtags, [
        "#Shorts",
        "#SainsSehariHari",
        "#CaraKerja",
      ]),
      algorithmFitNote:
        typeof notes.youtubeAlgorithmFitNote === "string" &&
        notes.youtubeAlgorithmFitNote.trim()
          ? notes.youtubeAlgorithmFitNote
          : "Judul <65 karakter + #Shorts untuk mengoptimalkan Viewed Ratio.",
    },
    facebook: {
      caption: v.fb_caption?.trim() || v.caption?.trim() || v.title,
      hashtags: parseHashtagString(v.fb_hashtags, [
        "#InfoBermanfaat",
        "#EdukasiWarga",
        "#KenapaKitaHarus",
      ]),
      shareTriggerQuestion:
        typeof notes.fbShareTriggerQuestion === "string" &&
        notes.fbShareTriggerQuestion.trim()
          ? notes.fbShareTriggerQuestion
          : "Pernah ngalamin kejadian serupa di sekitar rumah?",
      algorithmFitNote:
        typeof notes.fbAlgorithmFitNote === "string" &&
        notes.fbAlgorithmFitNote.trim()
          ? notes.fbAlgorithmFitNote
          : "Narasi manfaat praktis harian untuk mendorong share grup keluarga.",
    },
  };
}

function parseScriptScenes(raw: unknown): ScriptSceneBeat[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((scene, idx) => ({
      timeRange:
        typeof scene.timeRange === "string" && scene.timeRange.trim()
          ? scene.timeRange
          : ["0–3s", "4–18s", "19–42s", "43–60s"][idx] || "0–60s",
      voiceoverLine:
        typeof scene.voiceoverLine === "string" ? scene.voiceoverLine : "",
      visualDirection:
        typeof scene.visualDirection === "string" ? scene.visualDirection : "",
      retentionTrigger:
        typeof scene.retentionTrigger === "string" ? scene.retentionTrigger : "",
    }))
    .filter((s) => s.voiceoverLine.length > 0);
}

function formatRelativeId(iso: string | null): string {
  if (!iso) return "Baru saja";
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return iso;

  const diffMinutes = Math.round((Date.now() - ts) / 60000);
  if (diffMinutes <= 1) return "Baru saja (Supabase Live)";
  if (diffMinutes < 60) return `${diffMinutes} menit lalu (Supabase Live)`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} jam lalu (Supabase Live)`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} hari lalu`;
}

function formatScheduledWib(iso: string | null): string {
  if (!iso) return "Menunggu jadwal tayang";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;

  const formatted = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);

  return `Terjadwal ${formatted} WIB`;
}

function buildPostUrl(
  platform: PlatformId,
  video: DbVideoRow
): string | undefined {
  if (platform === "tiktok" && video.tiktok_id) {
    return video.tiktok_id.startsWith("http")
      ? video.tiktok_id
      : undefined;
  }
  if (platform === "youtube" && video.youtube_id) {
    return video.youtube_id.startsWith("http")
      ? video.youtube_id
      : `https://youtube.com/shorts/${video.youtube_id}`;
  }
  if (platform === "facebook" && video.fb_id) {
    return video.fb_id.startsWith("http")
      ? video.fb_id
      : `https://facebook.com/reel/${video.fb_id}`;
  }
  return undefined;
}

export async function GET() {
  if (!isSupabaseConfigured || !supabase) {
    const liveLab = await fetchLiveLabSnapshot(false);
    const mergedPlaybook = liveLab.latestRule
      ? [
          liveLab.latestRule,
          ...SEED_DASHBOARD_DATA.playbook.filter(
            (r) =>
              r.paperCitation.doiOrUrl !==
              liveLab.latestRule?.paperCitation.doiOrUrl
          ),
        ]
      : SEED_DASHBOARD_DATA.playbook;

    const mergedAgents = SEED_DASHBOARD_DATA.agents.map((ag) =>
      ag.id === "behavior_lab"
        ? {
            ...ag,
            lastRunAt: "Live Auto-Radar (Google Trends ID + OpenAlex)",
            latestSummary: liveLab.labSummary || ag.latestSummary,
          }
        : ag
    );

    return NextResponse.json({
      ...SEED_DASHBOARD_DATA,
      updatedAt: liveLab.fetchedAt,
      agents: mergedAgents,
      trends: liveLab.trends,
      playbook: mergedPlaybook,
    });
  }

  try {
    const [
      agentsRes,
      videosRes,
      metricsRes,
      playbookRes,
      trendsRes,
      themePackagesRes,
      commentsRes,
      chiefBriefingsRes,
    ] = await Promise.all([
      supabase
        .from("agent_reports")
        .select("*")
        .order("updated_at", { ascending: false }),
      supabase
        .from("videos_queue")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30),
      supabase
        .from("platform_metrics")
        .select("*")
        .order("captured_at", { ascending: false })
        .limit(200),
      supabase
        .from("agent_brain_playbook")
        .select("*")
        .order("confidence_score", { ascending: false }),
      supabase
        .from("trend_radar")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(15),
      supabase
        .from("theme_script_packages")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("social_comments")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("chief_briefings")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

    if (
      agentsRes.error &&
      videosRes.error &&
      metricsRes.error &&
      playbookRes.error &&
      trendsRes.error
    ) {
      return NextResponse.json(SEED_DASHBOARD_DATA);
    }

    const agentRows = (agentsRes.data ?? []) as DbAgentRow[];
    const videoRows = (videosRes.data ?? []) as DbVideoRow[];
    const metricRows = (metricsRes.data ?? []) as DbMetricRow[];
    const playbookRows = (playbookRes.data ?? []) as DbPlaybookRow[];
    const trendRows = (trendsRes.data ?? []) as DbTrendRow[];
    const themeRows = (themePackagesRes.data ?? []) as DbThemePackageRow[];
    const commentRows = (commentsRes.data ?? []) as DbSocialCommentRow[];
    const briefingRows = (chiefBriefingsRes.data ?? []) as DbChiefBriefingRow[];

    const isAllEmpty =
      agentRows.length === 0 &&
      videoRows.length === 0 &&
      playbookRows.length === 0 &&
      trendRows.length === 0 &&
      themeRows.length === 0 &&
      commentRows.length === 0 &&
      briefingRows.length === 0;

    if (isAllEmpty) {
      return NextResponse.json(SEED_DASHBOARD_DATA);
    }

    // 1. Map Agents (deduplicated by agent_id & sorted in canonical desk order)
    const seenAgents = new Map<AgentId, AgentDesk>();
    for (const row of agentRows) {
      if (!isAgentId(row.agent_id) || seenAgents.has(row.agent_id)) {
        continue;
      }
      seenAgents.set(row.agent_id, {
        id: row.agent_id,
        name: row.name,
        role: row.role,
        badgeColor: row.badge_color || "#FFE45E",
        status: normalizeAgentStatus(row.status),
        currentActivity:
          row.current_activity || "Standby menunggu siklus cron berikutnya",
        lastRunAt: formatRelativeId(row.updated_at),
        kpiLabel: row.kpi_label || "Status",
        kpiValue: row.kpi_value || "Aktif",
        kpiDelta: row.kpi_delta || "Live",
        latestSummary: row.latest_summary || "",
        actionItems: parseStringArray(row.action_items),
      });
    }

    const agents: AgentDesk[] =
      seenAgents.size > 0
        ? AGENT_ORDER.map(
            (id) =>
              seenAgents.get(id) ??
              SEED_DASHBOARD_DATA.agents.find((a) => a.id === id)!
          )
        : SEED_DASHBOARD_DATA.agents;

    // 2. Index latest metrics per (video_id, platform)
    const latestMetricsByKey = new Map<string, DbMetricRow>();
    for (const m of metricRows) {
      if (!isPlatformId(m.platform)) continue;
      const key = `${m.video_id}::${m.platform}`;
      if (!latestMetricsByKey.has(key)) {
        latestMetricsByKey.set(key, m);
      }
    }

    // 3. Map Videos + per-platform uploadPack
    const videos: VideoPostSummary[] =
      videoRows.length > 0
        ? videoRows.map((v) => {
            const normalizedStatus = normalizeVideoStatus(v.status);
            const perPlatform = {} as VideoPostSummary["metrics"];

            for (const platform of PLATFORMS) {
              const m = latestMetricsByKey.get(`${v.id}::${platform}`);
              const url = buildPostUrl(platform, v);
              const retNum =
                typeof m?.retention_pct === "string"
                  ? parseFloat(m.retention_pct)
                  : Number(m?.retention_pct ?? 0);

              perPlatform[platform] = {
                views: Number(m?.views ?? 0),
                likes: Number(m?.likes ?? 0),
                comments: Number(m?.comments ?? 0),
                shares: Number(m?.shares ?? 0),
                retentionPct: Number.isFinite(retNum)
                  ? Math.round(retNum * 10) / 10
                  : 0,
                ...(url ? { url } : {}),
              };
            }

            const uploadPack = mapVideoRowUploadPack(v);
            const scriptText =
              typeof v.script_text === "string" && v.script_text.trim()
                ? v.script_text.trim()
                : undefined;

            return {
              id: v.id,
              title: v.title,
              hookLine: v.hook_line || "",
              publishedAt:
                normalizedStatus === "scheduled"
                  ? formatScheduledWib(v.scheduled_for)
                  : formatRelativeId(v.created_at),
              status: normalizedStatus,
              ...(v.scheduled_for ? { scheduledFor: v.scheduled_for } : {}),
              ...(scriptText ? { scriptText } : {}),
              ...(uploadPack ? { uploadPack } : {}),
              metrics: perPlatform,
            };
          })
        : SEED_DASHBOARD_DATA.videos;

    // 4. Compute Platform Breakdown & Totals from latest metrics
    const platformBreakdown = {} as DashboardPayload["platformBreakdown"];
    let totalViews = 0;
    let totalShares = 0;
    const allActiveRetentions: number[] = [];

    for (const platform of PLATFORMS) {
      let platViews = 0;
      let platFollowers = 0;
      const platRetentions: number[] = [];

      for (const m of latestMetricsByKey.values()) {
        if (m.platform !== platform) continue;
        const views = Number(m.views ?? 0);
        const followers = Number(m.followers_delta ?? 0);
        const ret =
          typeof m.retention_pct === "string"
            ? parseFloat(m.retention_pct)
            : Number(m.retention_pct ?? 0);

        platViews += views;
        platFollowers += followers;
        totalViews += views;
        totalShares += Number(m.shares ?? 0);

        if (Number.isFinite(ret) && ret > 0) {
          platRetentions.push(ret);
          allActiveRetentions.push(ret);
        }
      }

      const avgPlatRet =
        platRetentions.length > 0
          ? Math.round(
              (platRetentions.reduce((sum, val) => sum + val, 0) /
                platRetentions.length) *
                10
            ) / 10
          : SEED_DASHBOARD_DATA.platformBreakdown[platform].avgRetentionPct;

      const matchingAgent = seenAgents.get(platform);
      const topNote =
        matchingAgent?.latestSummary &&
        matchingAgent.latestSummary.length <= 110
          ? matchingAgent.latestSummary
          : SEED_DASHBOARD_DATA.platformBreakdown[platform].topMetricNote;

      platformBreakdown[platform] = {
        views: platViews,
        followersDelta: platFollowers,
        avgRetentionPct: avgPlatRet,
        topMetricNote: topNote,
      };
    }

    const avgRetentionPct =
      allActiveRetentions.length > 0
        ? Math.round(
            (allActiveRetentions.reduce((sum, val) => sum + val, 0) /
              allActiveRetentions.length) *
              10
          ) / 10
        : SEED_DASHBOARD_DATA.totals.avgRetentionPct;

    const queuedVideos = videos.filter(
      (v) => v.status === "scheduled" || v.status === "draft_inbox"
    ).length;

    // 5. Map Playbook Rules
    const playbook: BehaviorPlaybookRule[] =
      playbookRows.length > 0
        ? playbookRows.map((r) => {
            const rawCit =
              r.paper_citation && typeof r.paper_citation === "object"
                ? (r.paper_citation as Record<string, unknown>)
                : {};

            return {
              id: r.id,
              principleName: r.principle_name,
              psychologyMechanism: r.psychology_mechanism,
              empiricalFinding: r.empirical_finding,
              winRateLift: r.win_rate_lift || "+15% Hold Rate",
              confidenceScore: Number(r.confidence_score ?? 85),
              paperCitation: {
                title:
                  typeof rawCit.title === "string"
                    ? rawCit.title
                    : "Peer-Reviewed Behavioral Study",
                authors:
                  typeof rawCit.authors === "string"
                    ? rawCit.authors
                    : "Research Authors",
                year:
                  typeof rawCit.year === "number"
                    ? rawCit.year
                    : Number(rawCit.year) || 2020,
                journal:
                  typeof rawCit.journal === "string"
                    ? rawCit.journal
                    : "Academic Journal",
                doiOrUrl:
                  typeof rawCit.doiOrUrl === "string"
                    ? rawCit.doiOrUrl
                    : "https://scholar.google.com",
              },
              status: normalizePlaybookStatus(r.status),
            };
          })
        : SEED_DASHBOARD_DATA.playbook;

    // 6. Map Trend Radar
    const trends: TrendIdea[] =
      trendRows.length > 0
        ? trendRows.map((t) => ({
            id: t.id,
            trendTopic: t.trend_topic,
            source: normalizeTrendSource(t.source),
            velocityLabel: t.velocity_label || "Tren Aktif Hari Ini",
            behaviorAngle: t.behavior_angle || "",
            readyHook: t.ready_hook || "",
            outlineBeats: parseStringArray(t.outline_beats),
          }))
        : SEED_DASHBOARD_DATA.trends;

    // 7. Map Theme -> Script -> 3-Algorithm Packages
    const themePackages: ThemeScriptPackage[] =
      themeRows.length > 0
        ? themeRows.map((p) => {
            const rawSignals =
              p.three_platform_signals &&
              typeof p.three_platform_signals === "object"
                ? (p.three_platform_signals as Record<string, unknown>)
                : {};

            return {
              id: p.id,
              themeTitle: p.theme_title,
              hookLine: p.hook_line,
              status: normalizeThemeStatus(p.status),
              sourceLabel: p.source_label || "Riset 3 Medsos + Komentar Penonton",
              audienceDemandSummary: p.audience_demand_summary || "",
              threePlatformSignals: {
                tiktok:
                  typeof rawSignals.tiktok === "string"
                    ? rawSignals.tiktok
                    : "",
                youtube:
                  typeof rawSignals.youtube === "string"
                    ? rawSignals.youtube
                    : "",
                facebook:
                  typeof rawSignals.facebook === "string"
                    ? rawSignals.facebook
                    : "",
              },
              psychologicalAngle: p.psychological_angle || "",
              scriptScenes: parseScriptScenes(p.script_scenes),
              fullVoiceoverText: p.full_voiceover_text || "",
              uploadPack: parseUploadPackJson(p.upload_pack, p.theme_title),
              createdAt: p.created_at || new Date().toISOString(),
            };
          })
        : SEED_DASHBOARD_DATA.themePackages;

    // 8. Map Social Comments (Anti-AI-Slop Inbox)
    const comments: SocialCommentItem[] =
      commentRows.length > 0
        ? commentRows.map((c) => ({
            id: c.id,
            videoId: c.video_id,
            videoTitle: c.video_title || "",
            platform: isPlatformId(c.platform) ? c.platform : "tiktok",
            ...(c.external_comment_id
              ? { externalCommentId: c.external_comment_id }
              : {}),
            authorName: c.author_name || "@penonton",
            commentText: c.comment_text,
            intentType: normalizeCommentIntent(c.intent_type),
            draftReply: c.draft_reply || "",
            ...(c.final_reply ? { finalReply: c.final_reply } : {}),
            antiSlopScore: Number(c.anti_slop_score ?? 95),
            antiSlopNotes:
              c.anti_slop_notes ||
              "CHV Liebrecht et al. (2021) • 0% template AI Jakesch et al. (2023)",
            replyStatus: normalizeCommentReplyStatus(c.reply_status),
            isAudienceRequest: Boolean(c.is_audience_request),
            createdAt: c.created_at || new Date().toISOString(),
            ...(c.replied_at ? { repliedAt: c.replied_at } : {}),
          }))
        : SEED_DASHBOARD_DATA.comments;

    // 9. Map Chief Briefings (07:00 WIB & 17:30 WIB)
    const chiefBriefings: ChiefBriefingItem[] =
      briefingRows.length > 0
        ? briefingRows.map((b) => {
            const recap =
              b.team_work_recap && typeof b.team_work_recap === "object"
                ? (b.team_work_recap as Record<string, unknown>)
                : {};
            const results =
              b.upload_results && typeof b.upload_results === "object"
                ? (b.upload_results as Record<string, unknown>)
                : {};
            const stats =
              b.comment_stats && typeof b.comment_stats === "object"
                ? (b.comment_stats as Record<string, unknown>)
                : {};
            const slot = b.slot === "afternoon" ? "afternoon" : "morning";

            return {
              id: b.id,
              slot,
              reportDate:
                b.report_date || new Date().toISOString().slice(0, 10),
              timeWibLabel:
                b.time_wib_label ||
                (slot === "morning"
                  ? "07:00 WIB • Laporan Pagi Tim"
                  : "17:30 WIB • Laporan Sore & Evaluasi Upload"),
              headline: b.headline,
              summaryText: b.summary_text,
              teamWorkRecap: {
                behaviorLab:
                  typeof recap.behaviorLab === "string"
                    ? recap.behaviorLab
                    : "",
                uploadAgent:
                  typeof recap.uploadAgent === "string"
                    ? recap.uploadAgent
                    : "",
                tiktokAgent:
                  typeof recap.tiktokAgent === "string"
                    ? recap.tiktokAgent
                    : "",
                youtubeAgent:
                  typeof recap.youtubeAgent === "string"
                    ? recap.youtubeAgent
                    : "",
                facebookAgent:
                  typeof recap.facebookAgent === "string"
                    ? recap.facebookAgent
                    : "",
              },
              uploadResults: {
                videoTitle:
                  typeof results.videoTitle === "string"
                    ? results.videoTitle
                    : "",
                tiktokStatus:
                  typeof results.tiktokStatus === "string"
                    ? results.tiktokStatus
                    : "",
                youtubeStatus:
                  typeof results.youtubeStatus === "string"
                    ? results.youtubeStatus
                    : "",
                facebookStatus:
                  typeof results.facebookStatus === "string"
                    ? results.facebookStatus
                    : "",
                topPerformerNote:
                  typeof results.topPerformerNote === "string"
                    ? results.topPerformerNote
                    : "",
              },
              commentStats: {
                incomingCount: Number(stats.incomingCount ?? comments.length),
                repliedCount: Number(
                  stats.repliedCount ??
                    comments.filter((c) => c.replyStatus !== "pending_review")
                      .length
                ),
                newTopicRequests: parseStringArray(stats.newTopicRequests),
              },
              nextActions: parseStringArray(b.next_actions),
              createdAt: b.created_at || new Date().toISOString(),
            };
          })
        : SEED_DASHBOARD_DATA.chiefBriefings;

    const payload: DashboardPayload = {
      isLiveSupabase: true,
      updatedAt: new Date().toISOString(),
      totals: {
        views7d: totalViews,
        viewsDeltaPct: SEED_DASHBOARD_DATA.totals.viewsDeltaPct,
        avgRetentionPct,
        totalShares7d: totalShares,
        queuedVideos,
      },
      platformBreakdown,
      agents,
      videos,
      playbook,
      trends,
      themePackages,
      comments,
      chiefBriefings,
    };

    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(SEED_DASHBOARD_DATA);
  }
}
