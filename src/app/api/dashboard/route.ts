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
  DashboardPayload,
  PlatformId,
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

function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === "string" ? item : String(item)))
      .filter((item) => item.trim().length > 0);
  }
  return [];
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

    const isAllEmpty =
      agentRows.length === 0 &&
      videoRows.length === 0 &&
      playbookRows.length === 0 &&
      trendRows.length === 0;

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
        currentActivity: row.current_activity || "Standby menunggu siklus cron berikutnya",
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

    // 3. Map Videos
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
        matchingAgent?.latestSummary && matchingAgent.latestSummary.length <= 110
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
    };

    return NextResponse.json(payload);
  } catch {
    return NextResponse.json(SEED_DASHBOARD_DATA);
  }
}
