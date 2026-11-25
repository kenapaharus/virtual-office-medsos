import { NextResponse } from "next/server";
import {
  generateHumanCommentReply,
  generateThemeScriptPackage,
  sanitizeAndScoreHumanReply,
} from "@/lib/antiSlopEngine";
import { getSupabaseWriteClient, SEED_DASHBOARD_DATA } from "@/lib/supabase";
import type {
  CommentIntentType,
  CommentReplyStatus,
  PlatformId,
  SocialCommentItem,
  ThemeScriptPackage,
} from "@/lib/types";

export const dynamic = "force-dynamic";

interface CommentActionBody {
  action?: unknown;
  // create_and_draft
  platform?: unknown;
  authorName?: unknown;
  commentText?: unknown;
  videoId?: unknown;
  videoTitle?: unknown;
  externalCommentId?: unknown;
  // regenerate / send_reply
  commentId?: unknown;
  replyText?: unknown;
  replyStatus?: unknown;
}

interface DbSocialCommentRow {
  id: string;
  video_id: string;
  video_title: string;
  platform: string;
  external_comment_id: string | null;
  author_name: string;
  comment_text: string;
  intent_type: string;
  draft_reply: string;
  final_reply: string | null;
  anti_slop_score: number;
  anti_slop_notes: string;
  reply_status: string;
  is_audience_request: boolean;
  created_at: string;
  replied_at: string | null;
}

function normalizePlatform(raw: unknown): PlatformId {
  if (raw === "youtube" || raw === "facebook" || raw === "tiktok") {
    return raw;
  }
  return "tiktok";
}

function normalizeIntent(raw: string): CommentIntentType {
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

function normalizeReplyStatus(raw: string): CommentReplyStatus {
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

function mapDbCommentRow(row: DbSocialCommentRow): SocialCommentItem {
  return {
    id: row.id,
    videoId: row.video_id,
    videoTitle: row.video_title,
    platform: normalizePlatform(row.platform),
    ...(row.external_comment_id
      ? { externalCommentId: row.external_comment_id }
      : {}),
    authorName: row.author_name,
    commentText: row.comment_text,
    intentType: normalizeIntent(row.intent_type),
    draftReply: row.draft_reply,
    ...(row.final_reply ? { finalReply: row.final_reply } : {}),
    antiSlopScore: Number(row.anti_slop_score ?? 95),
    antiSlopNotes: row.anti_slop_notes,
    replyStatus: normalizeReplyStatus(row.reply_status),
    isAudienceRequest: Boolean(row.is_audience_request),
    createdAt: row.created_at,
    ...(row.replied_at ? { repliedAt: row.replied_at } : {}),
  };
}

async function resolveYoutubeAccessToken(): Promise<string | null> {
  const directToken = (process.env.YOUTUBE_ACCESS_TOKEN || "").trim();
  if (directToken && directToken !== "your-youtube-access-token") {
    return directToken;
  }

  const refreshToken = (process.env.YOUTUBE_REFRESH_TOKEN || "").trim();
  const clientId = (process.env.YOUTUBE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.YOUTUBE_CLIENT_SECRET || "").trim();

  if (!refreshToken || !clientId || !clientSecret) {
    return null;
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (!tokenRes.ok) return null;
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    return tokenJson.access_token || null;
  } catch {
    return null;
  }
}

async function dispatchOfficialPlatformReply(params: {
  platform: PlatformId;
  externalCommentId?: string;
  videoId?: string;
  replyText: string;
}): Promise<{ dispatched: boolean; note: string }> {
  const extId = (params.externalCommentId || "").trim();
  if (!extId) {
    return {
      dispatched: false,
      note: "Mode Smart Reply 1-Klik aktif (external_comment_id belum terhubung ke post live).",
    };
  }

  if (params.platform === "youtube") {
    const accessToken = await resolveYoutubeAccessToken();
    if (!accessToken) {
      return {
        dispatched: false,
        note: "Kredensial YOUTUBE_REFRESH_TOKEN belum diset; balasan disiapkan untuk 1-Klik Studio.",
      };
    }

    try {
      const res = await fetch(
        "https://www.googleapis.com/youtube/v3/comments?part=snippet",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            snippet: {
              parentId: extId,
              textOriginal: params.replyText,
            },
          }),
          signal: AbortSignal.timeout(8000),
        }
      );

      if (res.ok) {
        return {
          dispatched: true,
          note: "Terkirim langsung ke kolom komentar YouTube Shorts via YouTube Data API v3.",
        };
      }
    } catch {
      // Jatuh ke fallback aman di bawah
    }

    return {
      dispatched: false,
      note: "YouTube API tidak merespons sukses; balasan disimpan sebagai siap tempel.",
    };
  }

  if (params.platform === "facebook") {
    const fbToken = (process.env.FB_PAGE_ACCESS_TOKEN || "").trim();
    if (!fbToken || fbToken === "your-fb-page-access-token") {
      return {
        dispatched: false,
        note: "FB_PAGE_ACCESS_TOKEN belum diset; balasan disiapkan untuk 1-Klik Meta Suite.",
      };
    }

    try {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(extId)}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: params.replyText,
            access_token: fbToken,
          }),
          signal: AbortSignal.timeout(8000),
        }
      );

      if (res.ok) {
        return {
          dispatched: true,
          note: "Terkirim langsung ke Facebook Reels via Meta Graph API v21.0.",
        };
      }
    } catch {
      // Jatuh ke fallback aman
    }

    return {
      dispatched: false,
      note: "Meta Graph API belum mengizinkan kirim langsung; balasan disimpan sebagai siap tempel.",
    };
  }

  // TikTok Business API
  const ttToken = (process.env.TIKTOK_BUSINESS_TOKEN || "").trim();
  if (!ttToken || ttToken === "your-tiktok-business-token") {
    return {
      dispatched: false,
      note: "Akun kreator TikTok tanpa Business Token menggunakan mode Smart Reply 1-Klik.",
    };
  }

  try {
    const res = await fetch(
      "https://business-api.tiktok.com/open_api/v1.3/business/comment/reply/create/",
      {
        method: "POST",
        headers: {
          "Access-Token": ttToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          comment_id: extId,
          text: params.replyText,
          ...(process.env.TIKTOK_BUSINESS_ID
            ? { business_id: process.env.TIKTOK_BUSINESS_ID }
            : {}),
          ...(params.videoId ? { item_id: params.videoId } : {}),
        }),
        signal: AbortSignal.timeout(8000),
      }
    );

    if (res.ok) {
      return {
        dispatched: true,
        note: "Terkirim langsung ke komentar TikTok via TikTok Business API.",
      };
    }
  } catch {
    // Jatuh ke fallback aman
  }

  return {
    dispatched: false,
    note: "TikTok Business API tidak aktif untuk item ini; balasan disimpan siap tempel.",
  };
}

export async function POST(request: Request) {
  let body: CommentActionBody;
  try {
    body = (await request.json()) as CommentActionBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format request JSON tidak valid." },
      { status: 400 }
    );
  }

  const action =
    typeof body.action === "string" ? body.action.trim() : "create_and_draft";
  const client = getSupabaseWriteClient();

  // =========================================================================
  // 1. CREATE_AND_DRAFT
  // =========================================================================
  if (action === "create_and_draft") {
    const commentText =
      typeof body.commentText === "string" ? body.commentText.trim() : "";
    if (!commentText) {
      return NextResponse.json(
        { ok: false, error: "Isi komentar (commentText) wajib diisi." },
        { status: 400 }
      );
    }

    const platform = normalizePlatform(body.platform);
    const authorName =
      typeof body.authorName === "string" && body.authorName.trim()
        ? body.authorName.trim()
        : platform === "facebook"
          ? "Warga Penonton"
          : "@penonton_baru";
    const videoId =
      typeof body.videoId === "string" && body.videoId.trim()
        ? body.videoId.trim()
        : "vid-ac-drain-002";
    const videoTitle =
      typeof body.videoTitle === "string" && body.videoTitle.trim()
        ? body.videoTitle.trim()
        : "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?";
    const externalCommentId =
      typeof body.externalCommentId === "string" &&
      body.externalCommentId.trim()
        ? body.externalCommentId.trim()
        : undefined;

    const generated = await generateHumanCommentReply({
      platform,
      videoTitle,
      authorName,
      commentText,
    });

    const nowIso = new Date().toISOString();
    const commentId = `cmt-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 6)}`;

    const commentItem: SocialCommentItem = {
      id: commentId,
      videoId,
      videoTitle,
      platform,
      ...(externalCommentId ? { externalCommentId } : {}),
      authorName,
      commentText,
      intentType: generated.intentType,
      draftReply: generated.draftReply,
      antiSlopScore: generated.antiSlopScore,
      antiSlopNotes: generated.antiSlopNotes,
      replyStatus: "pending_review",
      isAudienceRequest: generated.isAudienceRequest,
      createdAt: nowIso,
    };

    if (client) {
      await client.from("social_comments").insert({
        id: commentItem.id,
        video_id: commentItem.videoId,
        video_title: commentItem.videoTitle,
        platform: commentItem.platform,
        external_comment_id: externalCommentId ?? null,
        author_name: commentItem.authorName,
        comment_text: commentItem.commentText,
        intent_type: commentItem.intentType,
        draft_reply: commentItem.draftReply,
        anti_slop_score: commentItem.antiSlopScore,
        anti_slop_notes: commentItem.antiSlopNotes,
        reply_status: commentItem.replyStatus,
        is_audience_request: commentItem.isAudienceRequest,
        created_at: commentItem.createdAt,
      });
    }

    // Jika komentar merupakan request topik baru dari penonton, langsung kirim ke meja Behavior Lab!
    let createdThemePackage: ThemeScriptPackage | undefined;
    if (generated.isAudienceRequest) {
      const themeTopic = generated.suggestedThemeTitle || commentText;
      createdThemePackage = await generateThemeScriptPackage({
        topicOrTheme: themeTopic,
        sourceLabel: `Request Komentar ${platform.toUpperCase()} (${authorName})`,
        existingCommentsContext: [commentText],
        status: "suggested_theme",
      });

      if (client && createdThemePackage) {
        await client.from("theme_script_packages").insert({
          id: createdThemePackage.id,
          theme_title: createdThemePackage.themeTitle,
          hook_line: createdThemePackage.hookLine,
          status: createdThemePackage.status,
          source_label: createdThemePackage.sourceLabel,
          audience_demand_summary: createdThemePackage.audienceDemandSummary,
          three_platform_signals: createdThemePackage.threePlatformSignals,
          psychological_angle: createdThemePackage.psychologicalAngle,
          script_scenes: createdThemePackage.scriptScenes,
          full_voiceover_text: createdThemePackage.fullVoiceoverText,
          upload_pack: createdThemePackage.uploadPack,
          created_at: createdThemePackage.createdAt,
        });
      }
    }

    return NextResponse.json({
      ok: true,
      comment: commentItem,
      ...(createdThemePackage ? { createdThemePackage } : {}),
    });
  }

  // =========================================================================
  // 2. REGENERATE
  // =========================================================================
  if (action === "regenerate") {
    const commentId =
      typeof body.commentId === "string" ? body.commentId.trim() : "";
    if (!commentId) {
      return NextResponse.json(
        { ok: false, error: "commentId wajib diisi untuk regenerate." },
        { status: 400 }
      );
    }

    let targetComment: SocialCommentItem | null = null;

    if (client) {
      const { data } = await client
        .from("social_comments")
        .select("*")
        .eq("id", commentId)
        .maybeSingle();
      if (data) {
        targetComment = mapDbCommentRow(data as DbSocialCommentRow);
      }
    }

    if (!targetComment) {
      targetComment =
        SEED_DASHBOARD_DATA.comments.find((c) => c.id === commentId) || null;
    }

    if (!targetComment) {
      return NextResponse.json(
        { ok: false, error: `Komentar ${commentId} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const regenerated = await generateHumanCommentReply({
      platform: targetComment.platform,
      videoTitle: targetComment.videoTitle,
      authorName: targetComment.authorName,
      commentText: targetComment.commentText,
    });

    const updatedComment: SocialCommentItem = {
      ...targetComment,
      intentType: regenerated.intentType,
      draftReply: regenerated.draftReply,
      antiSlopScore: regenerated.antiSlopScore,
      antiSlopNotes: regenerated.antiSlopNotes,
      isAudienceRequest: regenerated.isAudienceRequest,
      replyStatus: "pending_review",
    };

    if (client) {
      await client
        .from("social_comments")
        .update({
          intent_type: updatedComment.intentType,
          draft_reply: updatedComment.draftReply,
          anti_slop_score: updatedComment.antiSlopScore,
          anti_slop_notes: updatedComment.antiSlopNotes,
          is_audience_request: updatedComment.isAudienceRequest,
          reply_status: "pending_review",
        })
        .eq("id", commentId);
    }

    return NextResponse.json({
      ok: true,
      comment: updatedComment,
    });
  }

  // =========================================================================
  // 3. SEND_REPLY
  // =========================================================================
  if (action === "send_reply") {
    const commentId =
      typeof body.commentId === "string" ? body.commentId.trim() : "";
    if (!commentId) {
      return NextResponse.json(
        { ok: false, error: "commentId wajib diisi untuk send_reply." },
        { status: 400 }
      );
    }

    let existingComment: SocialCommentItem | null = null;

    if (client) {
      const { data } = await client
        .from("social_comments")
        .select("*")
        .eq("id", commentId)
        .maybeSingle();
      if (data) {
        existingComment = mapDbCommentRow(data as DbSocialCommentRow);
      }
    }

    if (!existingComment) {
      existingComment =
        SEED_DASHBOARD_DATA.comments.find((c) => c.id === commentId) || null;
    }

    if (!existingComment) {
      return NextResponse.json(
        { ok: false, error: `Komentar ${commentId} tidak ditemukan.` },
        { status: 404 }
      );
    }

    const candidateText =
      typeof body.replyText === "string" && body.replyText.trim()
        ? body.replyText.trim()
        : existingComment.draftReply;

    const sanitized = sanitizeAndScoreHumanReply(
      candidateText,
      existingComment.platform,
      existingComment.commentText
    );

    const dispatchResult = await dispatchOfficialPlatformReply({
      platform: existingComment.platform,
      externalCommentId: existingComment.externalCommentId,
      videoId: existingComment.videoId,
      replyText: sanitized.cleanReply,
    });

    const requestedStatus =
      body.replyStatus === "copied" || body.replyStatus === "replied"
        ? (body.replyStatus as CommentReplyStatus)
        : null;

    const nextStatus: CommentReplyStatus =
      requestedStatus || (dispatchResult.dispatched ? "replied" : "copied");
    const repliedAt = new Date().toISOString();

    const updatedComment: SocialCommentItem = {
      ...existingComment,
      draftReply: sanitized.cleanReply,
      finalReply: sanitized.cleanReply,
      antiSlopScore: sanitized.antiSlopScore,
      antiSlopNotes: sanitized.antiSlopNotes,
      replyStatus: nextStatus,
      repliedAt,
    };

    if (client) {
      await client
        .from("social_comments")
        .update({
          draft_reply: sanitized.cleanReply,
          final_reply: sanitized.cleanReply,
          anti_slop_score: sanitized.antiSlopScore,
          anti_slop_notes: sanitized.antiSlopNotes,
          reply_status: nextStatus,
          replied_at: repliedAt,
        })
        .eq("id", commentId);
    }

    return NextResponse.json({
      ok: true,
      dispatchedLive: dispatchResult.dispatched,
      deliveryNote: dispatchResult.note,
      comment: updatedComment,
    });
  }

  // =========================================================================
  // 4. AUTO_REPLY_ALL (anti_slop_score >= 88)
  // =========================================================================
  if (action === "auto_reply_all") {
    const repliedAt = new Date().toISOString();

    if (!client) {
      const demoEligible = SEED_DASHBOARD_DATA.comments
        .filter(
          (c) => c.replyStatus === "pending_review" && c.antiSlopScore >= 88
        )
        .map((c) => ({
          ...c,
          finalReply: c.draftReply,
          replyStatus: "auto_replied" as const,
          repliedAt,
        }));

      return NextResponse.json({
        ok: true,
        updatedCount: demoEligible.length,
        comments: demoEligible,
      });
    }

    const { data: pendingRows, error: fetchError } = await client
      .from("social_comments")
      .select("*")
      .eq("reply_status", "pending_review")
      .gte("anti_slop_score", 88);

    if (fetchError) {
      return NextResponse.json(
        { ok: false, error: fetchError.message },
        { status: 500 }
      );
    }

    const rows = (pendingRows ?? []) as DbSocialCommentRow[];
    const updatedItems: SocialCommentItem[] = [];

    for (const row of rows) {
      const mapped = mapDbCommentRow(row);
      const sanitized = sanitizeAndScoreHumanReply(
        mapped.draftReply,
        mapped.platform,
        mapped.commentText
      );

      if (mapped.externalCommentId) {
        await dispatchOfficialPlatformReply({
          platform: mapped.platform,
          externalCommentId: mapped.externalCommentId,
          videoId: mapped.videoId,
          replyText: sanitized.cleanReply,
        });
      }

      await client
        .from("social_comments")
        .update({
          final_reply: sanitized.cleanReply,
          reply_status: "auto_replied",
          replied_at: repliedAt,
        })
        .eq("id", mapped.id);

      updatedItems.push({
        ...mapped,
        finalReply: sanitized.cleanReply,
        replyStatus: "auto_replied",
        repliedAt,
      });
    }

    return NextResponse.json({
      ok: true,
      updatedCount: updatedItems.length,
      comments: updatedItems,
    });
  }

  return NextResponse.json(
    {
      ok: false,
      error: `Action "${action}" tidak dikenali. Gunakan create_and_draft, regenerate, send_reply, atau auto_reply_all.`,
    },
    { status: 400 }
  );
}
