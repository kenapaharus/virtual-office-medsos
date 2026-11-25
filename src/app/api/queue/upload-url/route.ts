import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !serviceKey || url.includes("your-project.supabase.co")) {
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export async function GET() {
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ ok: true, files: [] });
  }

  const { data } = await sb.storage.from("videos-queue").list("", {
    limit: 25,
    sortBy: { column: "created_at", order: "desc" },
  });

  const files = (data ?? [])
    .filter((f) => f.name && !f.name.startsWith("."))
    .map((f) => ({
      name: f.name,
      storagePath: `videos-queue/${f.name}`,
      createdAt: f.created_at || "",
    }));

  return NextResponse.json({ ok: true, files });
}

export async function POST(request: Request) {
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json(
      { ok: false, error: "Supabase Storage belum terkonfigurasi." },
      { status: 400 }
    );
  }

  let body: { fileName?: string };
  try {
    body = (await request.json()) as { fileName?: string };
  } catch {
    body = {};
  }

  const safeName = (body.fileName || "video-9x16.mp4")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const objectKey = `${Date.now()}-${safeName || "video-9x16.mp4"}`;

  const { data, error } = await sb.storage
    .from("videos-queue")
    .createSignedUploadUrl(objectKey);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { ok: false, error: error?.message || "Gagal membuat link upload cloud." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    signedUrl: data.signedUrl,
    token: data.token,
    objectKey,
    storagePath: `videos-queue/${objectKey}`,
  });
}
