import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { VideoPostSummary } from "@/lib/types";

interface QueuePostBody {
  title?: unknown;
  hookLine?: unknown;
  caption?: unknown;
  scheduledFor?: unknown;
  storagePath?: unknown;
}

interface InsertedVideoRow {
  id: string;
  title: string;
  hook_line: string | null;
  status: string | null;
  scheduled_for: string | null;
}

function getWriteClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  const hasValidServiceRole =
    Boolean(url) &&
    !url.includes("your-project.supabase.co") &&
    Boolean(serviceKey) &&
    serviceKey !== "your-service-role-key";

  if (hasValidServiceRole) {
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  if (isSupabaseConfigured && supabase) {
    return supabase;
  }

  return null;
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

export async function POST(request: Request) {
  let body: QueuePostBody;
  try {
    body = (await request.json()) as QueuePostBody;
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
  const hookLine =
    rawHook || `KENAPA KITA HARUS TAHU: ${title.toUpperCase()}?`;
  const caption =
    typeof body.caption === "string" ? body.caption.trim() : "";
  const scheduledFor = resolveScheduledIso(body.scheduledFor);
  const storagePath =
    typeof body.storagePath === "string" && body.storagePath.trim().length > 0
      ? body.storagePath.trim()
      : `videos-queue/${Date.now()}-9x16.mp4`;

  const client = getWriteClient();

  // Mode Demo (ketika env Supabase belum disambungkan)
  if (!client) {
    const demoVideo: VideoPostSummary = {
      id: `vid-demo-${Date.now().toString(36)}`,
      title,
      hookLine,
      publishedAt: formatWibLabel(scheduledFor),
      status: "scheduled",
      scheduledFor,
      metrics: createZeroMetrics(),
    };

    return NextResponse.json(
      {
        ok: true,
        mode: "demo" as const,
        isLiveSupabase: false,
        message:
          "Berhasil ditambahkan ke simulasi antrean (Mode Demo). Sambungkan Supabase sesuai SETUP_GRATIS_RP0.md untuk penyimpanan Cloud permanen.",
        video: demoVideo,
      },
      { status: 201 }
    );
  }

  // Mode Live Supabase
  const { data, error } = await client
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

  if (error || !data) {
    return NextResponse.json(
      {
        ok: false,
        mode: "live" as const,
        isLiveSupabase: true,
        error:
          error?.message ||
          "Gagal menyimpan ke tabel videos_queue. Pastikan supabase/schema.sql sudah dijalankan di SQL Editor.",
      },
      { status: 500 }
    );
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
    metrics: createZeroMetrics(),
  };

  return NextResponse.json(
    {
      ok: true,
      mode: "live" as const,
      isLiveSupabase: true,
      message:
        "Video berhasil masuk antrean Supabase Cloud! GitHub Actions akan mempublikasikan otomatis sesuai jadwal.",
      video: liveVideo,
    },
    { status: 201 }
  );
}
