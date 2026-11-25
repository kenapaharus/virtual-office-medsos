import { NextResponse } from "next/server";
import {
  type DashboardBriefingContext,
  generateChiefBriefing,
} from "@/lib/antiSlopEngine";
import { getSupabaseWriteClient, SEED_DASHBOARD_DATA } from "@/lib/supabase";

export const dynamic = "force-dynamic";

interface ChiefBriefingBody {
  slot?: unknown;
}

export async function POST(request: Request) {
  let body: ChiefBriefingBody = {};
  try {
    body = (await request.json()) as ChiefBriefingBody;
  } catch {
    // Default ke morning jika body kosong
  }

  const slot: "morning" | "afternoon" =
    body.slot === "afternoon" ? "afternoon" : "morning";

  const client = getSupabaseWriteClient();
  let summaryContext: DashboardBriefingContext = {
    scheduledVideoTitle:
      SEED_DASHBOARD_DATA.videos.find((v) => v.status === "scheduled")?.title,
    publishedVideoTitle:
      SEED_DASHBOARD_DATA.videos.find((v) => v.status === "published")?.title,
    queuedCount: SEED_DASHBOARD_DATA.totals.queuedVideos,
    totalViews7d: SEED_DASHBOARD_DATA.totals.views7d,
    avgRetentionPct: SEED_DASHBOARD_DATA.totals.avgRetentionPct,
    totalShares7d: SEED_DASHBOARD_DATA.totals.totalShares7d,
    tiktokViews: SEED_DASHBOARD_DATA.platformBreakdown.tiktok.views,
    tiktokRetentionPct:
      SEED_DASHBOARD_DATA.platformBreakdown.tiktok.avgRetentionPct,
    youtubeViews: SEED_DASHBOARD_DATA.platformBreakdown.youtube.views,
    youtubeRetentionPct:
      SEED_DASHBOARD_DATA.platformBreakdown.youtube.avgRetentionPct,
    facebookViews: SEED_DASHBOARD_DATA.platformBreakdown.facebook.views,
    facebookShares: 1180,
    readyThemeTitles: SEED_DASHBOARD_DATA.themePackages.map(
      (pkg) => pkg.themeTitle
    ),
    incomingCommentsCount: SEED_DASHBOARD_DATA.comments.length,
    repliedCommentsCount: SEED_DASHBOARD_DATA.comments.filter(
      (c) => c.replyStatus !== "pending_review"
    ).length,
    newTopicRequests: SEED_DASHBOARD_DATA.comments
      .filter((c) => c.isAudienceRequest)
      .map((c) => c.commentText),
  };

  if (client) {
    const [videosRes, metricsRes, themesRes, commentsRes] = await Promise.all([
      client
        .from("videos_queue")
        .select("id, title, status")
        .order("created_at", { ascending: false })
        .limit(20),
      client
        .from("platform_metrics")
        .select("video_id, platform, views, shares, retention_pct")
        .order("captured_at", { ascending: false })
        .limit(60),
      client
        .from("theme_script_packages")
        .select("theme_title, status")
        .order("created_at", { ascending: false })
        .limit(10),
      client
        .from("social_comments")
        .select("comment_text, reply_status, is_audience_request")
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    if (Array.isArray(videosRes.data) && videosRes.data.length > 0) {
      const scheduled = videosRes.data.find((v) => v.status === "scheduled");
      const published = videosRes.data.find((v) => v.status === "published");
      summaryContext = {
        ...summaryContext,
        ...(scheduled?.title ? { scheduledVideoTitle: scheduled.title } : {}),
        ...(published?.title ? { publishedVideoTitle: published.title } : {}),
        queuedCount: videosRes.data.filter(
          (v) => v.status === "scheduled" || v.status === "draft_inbox"
        ).length,
      };
    }

    if (Array.isArray(metricsRes.data) && metricsRes.data.length > 0) {
      const seen = new Set<string>();
      let totalViews = 0;
      let totalShares = 0;
      let ttViews = 0;
      let ytViews = 0;
      let fbViews = 0;
      let fbShares = 0;
      const retentions: number[] = [];

      for (const m of metricsRes.data) {
        const key = `${m.video_id}::${m.platform}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const views = Number(m.views ?? 0);
        const shares = Number(m.shares ?? 0);
        const ret = Number(m.retention_pct ?? 0);

        totalViews += views;
        totalShares += shares;
        if (ret > 0) retentions.push(ret);

        if (m.platform === "tiktok") ttViews += views;
        if (m.platform === "youtube") ytViews += views;
        if (m.platform === "facebook") {
          fbViews += views;
          fbShares += shares;
        }
      }

      if (totalViews > 0) {
        summaryContext = {
          ...summaryContext,
          totalViews7d: totalViews,
          totalShares7d: totalShares,
          tiktokViews: ttViews,
          youtubeViews: ytViews,
          facebookViews: fbViews,
          facebookShares: fbShares,
          ...(retentions.length > 0
            ? {
                avgRetentionPct:
                  Math.round(
                    (retentions.reduce((a, b) => a + b, 0) / retentions.length) *
                      10
                  ) / 10,
              }
            : {}),
        };
      }
    }

    if (Array.isArray(themesRes.data) && themesRes.data.length > 0) {
      summaryContext = {
        ...summaryContext,
        readyThemeTitles: themesRes.data
          .map((t) => String(t.theme_title || "").trim())
          .filter(Boolean),
      };
    }

    if (Array.isArray(commentsRes.data) && commentsRes.data.length > 0) {
      summaryContext = {
        ...summaryContext,
        incomingCommentsCount: commentsRes.data.length,
        repliedCommentsCount: commentsRes.data.filter(
          (c) => c.reply_status && c.reply_status !== "pending_review"
        ).length,
        newTopicRequests: commentsRes.data
          .filter((c) => Boolean(c.is_audience_request))
          .map((c) => String(c.comment_text || "").trim())
          .filter(Boolean)
          .slice(0, 5),
      };
    }
  }

  const briefing = await generateChiefBriefing({
    slot,
    dashboardSummary: summaryContext,
  });

  let savedToSupabase = false;
  if (client) {
    const { error } = await client.from("chief_briefings").upsert(
      {
        id: briefing.id,
        slot: briefing.slot,
        report_date: briefing.reportDate,
        time_wib_label: briefing.timeWibLabel,
        headline: briefing.headline,
        summary_text: briefing.summaryText,
        team_work_recap: briefing.teamWorkRecap,
        upload_results: briefing.uploadResults,
        comment_stats: briefing.commentStats,
        next_actions: briefing.nextActions,
        created_at: briefing.createdAt,
      },
      { onConflict: "id" }
    );

    if (!error) {
      savedToSupabase = true;
    }
  }

  return NextResponse.json({
    ok: true,
    isLiveSupabase: savedToSupabase,
    briefing,
  });
}
