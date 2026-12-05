import { NextResponse } from "next/server";
import {
  ensureKenapaHookLine,
  generateCollaborativeUploadPack,
} from "@/lib/antiSlopEngine";
import {
  getSupabaseWriteClient,
  QUEUE_STORAGE_BUCKET,
} from "@/lib/supabase";
import type { PlatformAlgorithmPack, VideoPostSummary } from "@/lib/types";

interface QueuePostBody {
  title?: unknown;
  hookLine?: unknown;
  caption?: unknown;
  scriptText?: unknown;
  uploadPack?: unknown;
  scheduledFor?: unknown;
  storagePath?: unknown;
  packageId?: unknown;
}

interface InsertedVideoRow {
  id: string;
  title: string;
  hook_line: string | null;
  status: string | null;
  scheduled_for: string | null;
}

function isCompleteUploadPack(raw: unknown): raw is PlatformAlgorithmPack {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Record<string, unknown>;
  const tt = candidate.tiktok as Record<string, unknown> | undefined;
  const yt = candidate.youtube as Record<string, unknown> | undefined;
  const fb = candidate.facebook as Record<string, unknown> | undefined;

  return (
    typeof tt?.caption === "string" &&
    Array.isArray(tt?.hashtags) &&
    Array.isArray(tt?.searchKeywords) &&
    typeof yt?.title === "string" &&
    typeof yt?.description === "string" &&
    Array.isArray(yt?.hashtags) &&
    typeof fb?.caption === "string" &&
    Array.isArray(fb?.hashtags) &&
    typeof fb?.shareTriggerQuestion === "string"
  );
}

function resolveScheduledIso(raw: unknown): string {
  if (typeof raw === "string" && raw.trim().length > 0) {
    const parsed = new Date(raw.trim());
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }
  // Default: Prime-time 18:30 WIB hari ini (atau besok jika sudah lewat)
  const now = new Date();
  const target = new Date(now);
  target.setUTCHours(11, 30, 0, 0); // 11:30 UTC == 18:30 WIB
  if (target.getTime() <= now.getTime()) {
    target.setUTCDate(target.getUTCDate() + 1);
  }
  return target.toISOString();
}

function formatWibLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Terjadwal di Cloud Queue";
  const formatted = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
  return `Terjadwal ${formatted} WIB`;
}

function createZeroMetrics(): VideoPostSummary["metrics"] {
  return {
    tiktok: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
    youtube: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
    facebook: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
  };
}

function resolveStoragePath(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1024) return null;
  // Izinkan URL eksternal (mis. hasil render cloud), tapi tolak path traversal.
  if (!/^https?:\/\//i.test(trimmed) && trimmed.includes("..")) return null;
  return trimmed;
}

export async function POST(request: Request) {
  let body: QueuePostBody;
  try {
    const parsed: unknown = await request.json();
    body =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as QueuePostBody)
        : {};
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format request JSON tidak valid." },
      { status: 400 }
    );
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title) {
    return NextResponse.json(
      { ok: false, error: "Judul video (title) wajib diisi." },
      { status: 400 }
    );
  }

  const rawHook = typeof body.hookLine === "string" ? body.hookLine.trim() : "";
  const hookLine = rawHook
    ? ensureKenapaHookLine(rawHook, title)
    : ensureKenapaHookLine("", title);
  const rawCaption =
    typeof body.caption === "string" ? body.caption.trim() : "";
  const scriptText =
    typeof body.scriptText === "string" ? body.scriptText.trim() : "";
  const packageId =
    typeof body.packageId === "string" ? body.packageId.trim() : "";

  // Jika uploadPack belum dikirim pemanggil, kolaborasi otomatis lintas 3 Agen Platform!
  const uploadPack: PlatformAlgorithmPack = isCompleteUploadPack(
    body.uploadPack
  )
    ? body.uploadPack
    : await generateCollaborativeUploadPack({
        title,
        hookLine,
        scriptText: scriptText || rawCaption,
      });

  const caption = rawCaption || uploadPack.tiktok.caption;
  const scheduledFor = resolveScheduledIso(body.scheduledFor);

  const providedStoragePath = resolveStoragePath(body.storagePath);
  if (
    typeof body.storagePath === "string" &&
    body.storagePath.trim().length > 0 &&
    !providedStoragePath
  ) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "storagePath tidak valid. Gunakan path bucket seperti videos-queue/nama-file.mp4 atau URL http(s) yang benar.",
      },
      { status: 400 }
    );
  }

  const storagePath =
    providedStoragePath ||
    `${QUEUE_STORAGE_BUCKET}/${Date.now()}-9x16.mp4`;

  const client = getSupabaseWriteClient();

  // Mode Demo (ketika env Supabase belum disambungkan)
  if (!client) {
    const demoVideo: VideoPostSummary = {
      id: `vid-demo-${Date.now().toString(36)}`,
      title,
      hookLine,
      publishedAt: formatWibLabel(scheduledFor),
      status: "scheduled",
      scheduledFor,
      ...(scriptText ? { scriptText } : {}),
      uploadPack,
      metrics: createZeroMetrics(),
    };

    return NextResponse.json(
      {
        ok: true,
        mode: "demo" as const,
        isLiveSupabase: false,
        message:
          "Berhasil ditambahkan ke simulasi antrean lengkap dengan Paket Caption 3 Algoritma (TikTok, YT Shorts, FB Reels).",
        video: demoVideo,
        uploadPack,
      },
      { status: 201 }
    );
  }

  // Mode Live Supabase — simpan seluruh kolom metadata 3 algoritma ke videos_queue
  const tiktokHashtagsStr = uploadPack.tiktok.hashtags.join(" ");
  const youtubeHashtagsStr = uploadPack.youtube.hashtags.join(" ");
  const fbHashtagsStr = uploadPack.facebook.hashtags.join(" ");
  const algorithmNotesPayload = {
    tiktokSearchKeywords: uploadPack.tiktok.searchKeywords,
    tiktokAlgorithmFitNote: uploadPack.tiktok.algorithmFitNote,
    youtubeAlgorithmFitNote: uploadPack.youtube.algorithmFitNote,
    fbShareTriggerQuestion: uploadPack.facebook.shareTriggerQuestion,
    fbAlgorithmFitNote: uploadPack.facebook.algorithmFitNote,
    uploadPack,
  };

  let { data, error } = await client
    .from("videos_queue")
    .insert({
      title,
      hook_line: hookLine,
      caption,
      storage_path: storagePath,
      status: "scheduled",
      scheduled_for: scheduledFor,
      script_text: scriptText,
      tiktok_caption: uploadPack.tiktok.caption,
      tiktok_hashtags: tiktokHashtagsStr,
      youtube_title: uploadPack.youtube.title,
      youtube_description: uploadPack.youtube.description,
      youtube_hashtags: youtubeHashtagsStr,
      fb_caption: uploadPack.facebook.caption,
      fb_hashtags: fbHashtagsStr,
      algorithm_notes: algorithmNotesPayload,
    })
    .select("id, title, hook_line, status, scheduled_for")
    .single();

  // Fallback kompatibilitas jika skema lama belum di-upgrade kolomnya
  if (
    error &&
    /column .* does not exist|schema cache/i.test(error.message || "")
  ) {
    const retryRes = await client
      .from("videos_queue")
      .insert({
        title,
        hook_line: hookLine,
        caption,
        storage_path: storagePath,
        status: "scheduled",
        scheduled_for: scheduledFor,
      })
      .select("id, title, hook_line, status, scheduled_for")
      .single();
    data = retryRes.data;
    error = retryRes.error;
  }

  if (error || !data) {
    return NextResponse.json(
      {
        ok: false,
        mode: "live" as const,
        isLiveSupabase: true,
        error: `Gagal menyimpan ke tabel videos_queue: ${
          error?.message || "penyebab tidak diketahui"
        }. Pastikan supabase/schema.sql sudah dijalankan di SQL Editor Supabase.`,
      },
      { status: 500 }
    );
  }

  if (packageId) {
    await client
      .from("theme_script_packages")
      .update({ status: "queued_to_upload" })
      .eq("id", packageId);
  }

  const inserted = data as InsertedVideoRow;
  const scheduledIso = inserted.scheduled_for || scheduledFor;

  const liveVideo: VideoPostSummary = {
    id: inserted.id,
    title: inserted.title,
    hookLine: inserted.hook_line || hookLine,
    publishedAt: formatWibLabel(scheduledIso),
    status: "scheduled",
    scheduledFor: scheduledIso,
    ...(scriptText ? { scriptText } : {}),
    uploadPack,
    metrics: createZeroMetrics(),
  };

  return NextResponse.json(
    {
      ok: true,
      mode: "live" as const,
      isLiveSupabase: true,
      message:
        "Video berhasil masuk antrean Supabase Cloud lengkap dengan metadata khusus TikTok, YouTube Shorts, dan Facebook Reels!",
      video: liveVideo,
      uploadPack,
    },
    { status: 201 }
  );
}
