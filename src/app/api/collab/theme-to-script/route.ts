import { NextResponse } from "next/server";
import { generateThemeScriptPackage } from "@/lib/antiSlopEngine";
import { getSupabaseWriteClient } from "@/lib/supabase";

export const dynamic = "force-dynamic";

interface ThemeToScriptBody {
  topic?: unknown;
  themeTitle?: unknown;
  topicOrTheme?: unknown;
  sourceLabel?: unknown;
  existingCommentsContext?: unknown;
}

export async function POST(request: Request) {
  let body: ThemeToScriptBody;
  try {
    body = (await request.json()) as ThemeToScriptBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format request JSON tidak valid." },
      { status: 400 }
    );
  }

  const rawTopic =
    (typeof body.topic === "string" && body.topic.trim()) ||
    (typeof body.themeTitle === "string" && body.themeTitle.trim()) ||
    (typeof body.topicOrTheme === "string" && body.topicOrTheme.trim()) ||
    "";

  if (!rawTopic) {
    return NextResponse.json(
      { ok: false, error: "Topik atau tema (topic) wajib diisi." },
      { status: 400 }
    );
  }

  const sourceLabel =
    typeof body.sourceLabel === "string" && body.sourceLabel.trim()
      ? body.sourceLabel.trim()
      : "Kolaborasi Riset Lab Behavior + 3 Agen Medsos";

  let commentsContext: string[] = Array.isArray(body.existingCommentsContext)
    ? body.existingCommentsContext
        .map((item) => (typeof item === "string" ? item.trim() : ""))
        .filter(Boolean)
    : [];

  const client = getSupabaseWriteClient();

  // Jika belum ada konteks komentar dari klien, tarik komentar request penonton terbaru dari DB
  if (client && commentsContext.length === 0) {
    const { data: recentComments } = await client
      .from("social_comments")
      .select("comment_text")
      .order("is_audience_request", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5);

    if (Array.isArray(recentComments)) {
      commentsContext = recentComments
        .map((row) =>
          typeof row.comment_text === "string" ? row.comment_text.trim() : ""
        )
        .filter(Boolean);
    }
  }

  const pkg = await generateThemeScriptPackage({
    topicOrTheme: rawTopic,
    sourceLabel,
    existingCommentsContext: commentsContext,
    status: "script_ready",
  });

  let savedToSupabase = false;
  if (client) {
    const { error } = await client.from("theme_script_packages").upsert(
      {
        id: pkg.id,
        theme_title: pkg.themeTitle,
        hook_line: pkg.hookLine,
        status: pkg.status,
        source_label: pkg.sourceLabel,
        audience_demand_summary: pkg.audienceDemandSummary,
        three_platform_signals: pkg.threePlatformSignals,
        psychological_angle: pkg.psychologicalAngle,
        script_scenes: pkg.scriptScenes,
        full_voiceover_text: pkg.fullVoiceoverText,
        upload_pack: pkg.uploadPack,
        created_at: pkg.createdAt,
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
    package: pkg,
  });
}
