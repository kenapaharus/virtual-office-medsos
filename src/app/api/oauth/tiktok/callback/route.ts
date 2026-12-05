import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  if (!url || !key || url.includes("your-project.supabase.co")) {
    return null;
  }
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function maskPreview(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "(kosong)";
  if (trimmed.length <= 8) return "*".repeat(trimmed.length);
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)} (len=${trimmed.length})`;
}

function renderHtml(title: string, body: string, status = 200): NextResponse {
  const html = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0b1120; color: #e2e8f0; margin: 0; padding: 32px 16px; }
    .card { max-width: 560px; margin: 0 auto; background: #111a2e; border: 1px solid #1e293b; border-radius: 16px; padding: 24px; }
    h1 { font-size: 20px; margin: 0 0 12px; color: #f8fafc; }
    p { font-size: 14px; line-height: 1.6; color: #cbd5e1; margin: 0 0 10px; }
    code { background: #0f172a; padding: 2px 6px; border-radius: 6px; color: #7dd3fc; font-size: 13px; }
    .ok { color: #6ee7b7; }
    .err { color: #fca5a5; }
    a { color: #fde047; font-weight: 700; text-decoration: none; }
  </style>
</head>
<body>
  <div class="card">
    ${body}
  </div>
</body>
</html>`;
  return new NextResponse(html, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function resolveRedirectUri(request: NextRequest): string {
  const proto =
    request.headers.get("x-forwarded-proto") ||
    request.nextUrl.protocol.replace(":", "") ||
    "https";
  const host =
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    request.nextUrl.host;
  return `${proto}://${host}/api/oauth/tiktok/callback`;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const oauthError = (params.get("error") || "").trim();
  const errorDesc = (params.get("error_description") || "").trim();
  const code = (params.get("code") || "").trim();
  const state = (params.get("state") || "").trim();

  if (oauthError) {
    return renderHtml(
      "TikTok OAuth Dibatalkan",
      `<h1 class="err">TikTok OAuth Gagal</h1>
      <p>Kode error: <code>${escapeHtml(oauthError)}</code></p>
      ${errorDesc ? `<p>Keterangan: ${escapeHtml(errorDesc)}</p>` : ""}
      <p><a href="/api/oauth/tiktok/start">Coba hubungkan ulang</a></p>`,
      400
    );
  }

  if (!code) {
    return renderHtml(
      "Kode OAuth Tidak Ditemukan",
      `<h1 class="err">Authorization Code Tidak Ada</h1>
      <p>Callback tidak menerima parameter <code>code</code> dari TikTok.</p>
      <p><a href="/api/oauth/tiktok/start">Mulai ulang otorisasi TikTok</a></p>`,
      400
    );
  }

  const cookieState = (request.cookies.get("tiktok_oauth_state")?.value || "").trim();
  if (cookieState && cookieState !== state) {
    return renderHtml(
      "State OAuth Tidak Cocok",
      `<h1 class="err">State OAuth Tidak Cocok</h1>
      <p>Silakan ulangi otorisasi dari awal agar sesi state valid.</p>
      <p><a href="/api/oauth/tiktok/start">Mulai ulang otorisasi TikTok</a></p>`,
      400
    );
  }

  const sb = getServiceClient();
  if (!sb) {
    return renderHtml(
      "Konfigurasi Supabase Belum Lengkap",
      `<h1 class="err">Konfigurasi Server Belum Lengkap</h1>
      <p><code>NEXT_PUBLIC_SUPABASE_URL</code> atau <code>SUPABASE_SERVICE_ROLE_KEY</code> belum tersedia.</p>`,
      500
    );
  }

  let clientKey = (process.env.TIKTOK_CLIENT_KEY || "").trim();
  let clientSecret = (process.env.TIKTOK_CLIENT_SECRET || "").trim();

  if (!clientKey || !clientSecret) {
    const { data: settingsRows } = await sb
      .from("system_settings")
      .select("key,value")
      .in("key", ["TIKTOK_CLIENT_KEY", "TIKTOK_CLIENT_SECRET"]);

    for (const row of settingsRows ?? []) {
      const k = String(row.key || "");
      const v = String(row.value || "").trim();
      if (k === "TIKTOK_CLIENT_KEY" && !clientKey) clientKey = v;
      if (k === "TIKTOK_CLIENT_SECRET" && !clientSecret) clientSecret = v;
    }
  }

  if (!clientKey || !clientSecret) {
    return renderHtml(
      "Client Key/Secret TikTok Kosong",
      `<h1 class="err">Kredensial App TikTok Belum Ada</h1>
      <p><code>TIKTOK_CLIENT_KEY</code> dan <code>TIKTOK_CLIENT_SECRET</code> belum tersimpan di env atau Supabase <code>system_settings</code>.</p>`,
      500
    );
  }

  const redirectUri = resolveRedirectUri(request);
  const bodyForm = new URLSearchParams({
    client_key: clientKey,
    client_secret: clientSecret,
    code,
    grant_type: "authorization_code",
    redirect_uri: redirectUri,
  });

  let tokenRes: Response;
  let payload: Record<string, unknown> = {};
  try {
    tokenRes = await fetch(TOKEN_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: bodyForm.toString(),
      cache: "no-store",
    });
    const text = await tokenRes.text();
    payload = text.trim() ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return renderHtml(
      "Gagal Menukar Token TikTok",
      `<h1 class="err">Gagal Menghubungi TikTok Token Endpoint</h1>
      <p>${escapeHtml(msg)}</p>`,
      502
    );
  }

  const apiErr = String(payload.error || "").trim();
  const apiErrDesc = String(payload.error_description || "").trim();
  const accessToken = String(payload.access_token || "").trim();
  const refreshToken = String(payload.refresh_token || "").trim();
  const openId = String(payload.open_id || "").trim();

  if (!tokenRes.ok || apiErr || !accessToken) {
    return renderHtml(
      "Gagal Menukar Token TikTok",
      `<h1 class="err">TikTok Menolak Penukaran Token</h1>
      <p>Error: <code>${escapeHtml(apiErr || `HTTP ${tokenRes.status}`)}</code></p>
      ${apiErrDesc ? `<p>Keterangan: ${escapeHtml(apiErrDesc)}</p>` : ""}
      <p><a href="/api/oauth/tiktok/start">Coba ulangi otorisasi</a></p>`,
      502
    );
  }

  const rows: { key: string; value: string }[] = [
    { key: "TIKTOK_ACCESS_TOKEN", value: accessToken },
    { key: "TIKTOK_POST_MODE", value: "INBOX_DRAFT" },
  ];
  if (refreshToken) {
    rows.push({ key: "TIKTOK_REFRESH_TOKEN", value: refreshToken });
  }
  if (openId) {
    rows.push({ key: "TIKTOK_OPEN_ID", value: openId });
  }

  const upsertRes = await sb
    .from("system_settings")
    .upsert(rows, { onConflict: "key" });

  if (upsertRes.error) {
    return renderHtml(
      "Gagal Menyimpan Token ke Supabase",
      `<h1 class="err">Gagal Menyimpan Token TikTok</h1>
      <p>${escapeHtml(upsertRes.error.message)}</p>`,
      500
    );
  }

  const response = renderHtml(
    "TikTok Berhasil Terhubung",
    `<h1 class="ok">TikTok Berhasil Terhubung ke Virtual Office Medsos!</h1>
    <p>Token TikTok sudah disimpan aman ke Supabase <code>system_settings</code>.</p>
    <p>Open ID: <code>${escapeHtml(openId || "(tidak dikembalikan)")}</code></p>
    <p>Access Token: <code>${escapeHtml(maskPreview(accessToken))}</code></p>
    ${refreshToken ? `<p>Refresh Token: <code>${escapeHtml(maskPreview(refreshToken))}</code></p>` : ""}
    <p>Mode posting: <code>INBOX_DRAFT</code></p>
    <p><a href="/">Kembali ke Virtual Office HQ</a></p>`,
    200
  );
  response.cookies.delete({
    name: "tiktok_oauth_state",
    path: "/api/oauth/tiktok",
  });
  return response;
}
