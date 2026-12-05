import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import {
  QUEUE_MAX_UPLOAD_BYTES,
  QUEUE_STORAGE_BUCKET,
} from "@/lib/supabase";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const BUCKET = QUEUE_STORAGE_BUCKET;
const MAX_UPLOAD_BYTES = QUEUE_MAX_UPLOAD_BYTES;
const MAX_FILE_NAME_LENGTH = 96;
const BUCKET_CACHE_MS = 5 * 60 * 1000;

type EnsureBucketResult =
  | { ok: true; created: boolean }
  | { ok: false; error: string };

interface UploadUrlBody {
  fileName?: unknown;
  fileSize?: unknown;
  size?: unknown;
}

function getServiceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (
    !url ||
    !serviceKey ||
    url.includes("your-project.supabase.co") ||
    serviceKey === "your-service-role-key"
  ) {
    return null;
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function errorMessage(error: unknown): string {
  if (!error) return "";
  if (typeof error === "string") return error;
  if (typeof error === "object" && "message" in error) {
    return String((error as { message?: unknown }).message || "");
  }
  return String(error);
}

function errorStatusCode(error: unknown): number {
  if (error && typeof error === "object" && "statusCode" in error) {
    const status = Number((error as { statusCode?: unknown }).statusCode);
    return Number.isFinite(status) ? status : 0;
  }
  return 0;
}

function isMissingBucketError(error: unknown): boolean {
  const message = errorMessage(error).toLowerCase();
  return (
    errorStatusCode(error) === 404 ||
    message.includes("bucket not found") ||
    message.includes("related resource does not exist") ||
    (message.includes("bucket") && message.includes("does not exist"))
  );
}

function formatMegabytes(bytes: number): string {
  return (bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "");
}

function sanitizeFileName(raw: string): string {
  const fallback = "video-9x16.mp4";
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-._]+|[-._]+$/g, "");

  if (!cleaned) return fallback;

  const dotIndex = cleaned.lastIndexOf(".");
  const hasExtension = dotIndex > 0 && cleaned.length - dotIndex <= 9;
  const base = (hasExtension ? cleaned.slice(0, dotIndex) : cleaned).slice(
    0,
    MAX_FILE_NAME_LENGTH
  );
  const extension = hasExtension ? cleaned.slice(dotIndex) : ".mp4";

  return `${base || "video"}${extension}`;
}

function buildObjectKey(fileName: string): string {
  const suffix = Math.random().toString(36).slice(2, 10);
  return `${Date.now()}-${suffix}-${fileName}`;
}

async function ensureBucketNow(
  sb: SupabaseClient
): Promise<EnsureBucketResult> {
  try {
    const existing = await sb.storage.getBucket(BUCKET);

    if (!existing.error && existing.data) {
      const currentLimit = existing.data.file_size_limit;
      const limitIsSafe =
        typeof currentLimit === "number" &&
        currentLimit > 0 &&
        currentLimit <= MAX_UPLOAD_BYTES;

      if (!limitIsSafe) {
        // Samakan limit bucket lama (null/terlalu besar) ke 50 MB.
        // Kalau gagal, upload tetap boleh jalan; pengecekan ukuran tetap
        // dilakukan di route ini saat pemanggil mengirim fileSize.
        await sb.storage.updateBucket(BUCKET, {
          public: false,
          fileSizeLimit: MAX_UPLOAD_BYTES,
        });
      }
      return { ok: true, created: false };
    }

    if (existing.error && !isMissingBucketError(existing.error)) {
      return {
        ok: false,
        error: `Gagal memeriksa bucket "${BUCKET}": ${
          errorMessage(existing.error) || "penyebab tidak diketahui"
        }.`,
      };
    }

    const created = await sb.storage.createBucket(BUCKET, {
      public: false,
      fileSizeLimit: MAX_UPLOAD_BYTES,
    });

    if (created.error) {
      const message = errorMessage(created.error).toLowerCase();
      const alreadyExists =
        errorStatusCode(created.error) === 409 ||
        message.includes("already exists") ||
        message.includes("duplicate");

      if (alreadyExists) {
        return { ok: true, created: false };
      }

      return {
        ok: false,
        error: `Gagal membuat bucket "${BUCKET}" otomatis: ${
          errorMessage(created.error) || "penyebab tidak diketahui"
        }. Jalankan supabase/schema.sql di SQL Editor Supabase lalu coba lagi.`,
      };
    }

    return { ok: true, created: true };
  } catch (error) {
    return {
      ok: false,
      error: `Gagal menyiapkan bucket "${BUCKET}": ${
        errorMessage(error) || "koneksi ke Supabase Storage terputus"
      }.`,
    };
  }
}

let bucketVerifiedAt = 0;
let bucketInFlight: Promise<EnsureBucketResult> | null = null;

async function ensureBucket(
  sb: SupabaseClient,
  force = false
): Promise<EnsureBucketResult> {
  const now = Date.now();
  if (
    !force &&
    bucketVerifiedAt > 0 &&
    now - bucketVerifiedAt < BUCKET_CACHE_MS
  ) {
    return { ok: true, created: false };
  }

  if (!force && bucketInFlight) {
    return bucketInFlight;
  }

  const task = ensureBucketNow(sb);
  if (!force) {
    bucketInFlight = task;
  }

  try {
    const result = await task;
    if (result.ok) {
      bucketVerifiedAt = Date.now();
    }
    return result;
  } finally {
    if (bucketInFlight === task) {
      bucketInFlight = null;
    }
  }
}

async function createSignedUpload(
  sb: SupabaseClient,
  objectKey: string
) {
  let result = await sb.storage.from(BUCKET).createSignedUploadUrl(objectKey);

  // Bucket bisa saja dihapus saat server sudah berjalan: pastikan ulang
  // lalu coba sekali lagi sebelum menyerah.
  if (result.error && isMissingBucketError(result.error)) {
    const ensured = await ensureBucket(sb, true);
    if (ensured.ok) {
      result = await sb.storage.from(BUCKET).createSignedUploadUrl(objectKey);
    }
  }

  return result;
}

export async function GET() {
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ ok: true, files: [] });
  }

  const ensured = await ensureBucket(sb);
  if (!ensured.ok) {
    return NextResponse.json(
      { ok: false, files: [], error: ensured.error },
      { status: 500 }
    );
  }

  const listOptions = {
    limit: 25,
    sortBy: { column: "created_at" as const, order: "desc" as const },
  };

  let listed = await sb.storage.from(BUCKET).list("", listOptions);

  if (listed.error && isMissingBucketError(listed.error)) {
    const retryEnsure = await ensureBucket(sb, true);
    if (retryEnsure.ok) {
      listed = await sb.storage.from(BUCKET).list("", listOptions);
    }
  }

  if (listed.error) {
    return NextResponse.json(
      {
        ok: false,
        files: [],
        error: `Gagal membaca daftar video di bucket "${BUCKET}": ${
          errorMessage(listed.error) || "penyebab tidak diketahui"
        }.`,
      },
      { status: 500 }
    );
  }

  const files = (listed.data ?? [])
    .filter((file) => Boolean(file.name) && !file.name.startsWith("."))
    .map((file) => ({
      name: file.name,
      storagePath: `${BUCKET}/${file.name}`,
      createdAt: file.created_at || "",
    }));

  return NextResponse.json({ ok: true, files });
}

export async function POST(request: Request) {
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Supabase Storage belum terkonfigurasi. Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di .env.local.",
      },
      { status: 400 }
    );
  }

  let body: UploadUrlBody;
  try {
    const parsed: unknown = await request.json();
    body =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as UploadUrlBody)
        : {};
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format request JSON tidak valid." },
      { status: 400 }
    );
  }

  const rawSize = body.fileSize ?? body.size;
  const fileSize =
    typeof rawSize === "number"
      ? rawSize
      : typeof rawSize === "string" && rawSize.trim() !== ""
        ? Number(rawSize)
        : null;

  if (fileSize !== null && (!Number.isFinite(fileSize) || fileSize < 0)) {
    return NextResponse.json(
      { ok: false, error: "Ukuran file (fileSize) tidak valid." },
      { status: 400 }
    );
  }

  if (fileSize !== null && fileSize > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      {
        ok: false,
        error: `Ukuran file ${formatMegabytes(
          fileSize
        )} MB melebihi batas 50 MB. Kompres video ke maksimal 50 MB (idealnya <= 49 MB) lalu coba lagi.`,
      },
      { status: 413 }
    );
  }

  const safeName = sanitizeFileName(
    typeof body.fileName === "string" ? body.fileName : ""
  );
  const objectKey = buildObjectKey(safeName);

  const ensured = await ensureBucket(sb);
  if (!ensured.ok) {
    return NextResponse.json(
      { ok: false, error: ensured.error },
      { status: 500 }
    );
  }

  const { data, error } = await createSignedUpload(sb, objectKey);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      {
        ok: false,
        error: `Gagal membuat link upload ke Supabase Storage: ${
          errorMessage(error) || "signed URL kosong"
        }. Pastikan bucket "${BUCKET}" ada dan SUPABASE_SERVICE_ROLE_KEY valid.`,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    signedUrl: data.signedUrl,
    token: data.token,
    objectKey,
    storagePath: `${BUCKET}/${objectKey}`,
  });
}
