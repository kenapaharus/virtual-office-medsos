import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const AUTHORIZE_URL = "https://www.tiktok.com/v2/auth/authorize/";
const SCOPES = "user.info.basic,video.upload,video.publish";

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

async function resolveClientKey(): Promise<string> {
  const envKey = (process.env.TIKTOK_CLIENT_KEY || "").trim();
  if (envKey) return envKey;

  const sb = getServiceClient();
  if (!sb) return "";

  const { data } = await sb
    .from("system_settings")
    .select("value")
    .eq("key", "TIKTOK_CLIENT_KEY")
    .maybeSingle();

  return typeof data?.value === "string" ? data.value.trim() : "";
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
  const clientKey = await resolveClientKey();
  if (!clientKey) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "TIKTOK_CLIENT_KEY belum tersimpan di env atau Supabase system_settings.",
      },
      { status: 400 }
    );
  }

  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = resolveRedirectUri(request);

  // Pertahankan koma literal pada scope seperti format TikTok v2 OAuth.
  const query = [
    `client_key=${encodeURIComponent(clientKey)}`,
    `response_type=code`,
    `scope=${SCOPES}`,
    `redirect_uri=${encodeURIComponent(redirectUri)}`,
    `state=${encodeURIComponent(state)}`,
  ].join("&");

  const response = NextResponse.redirect(`${AUTHORIZE_URL}?${query}`);
  response.cookies.set("tiktok_oauth_state", state, {
    httpOnly: true,
    secure: redirectUri.startsWith("https://"),
    sameSite: "lax",
    maxAge: 600,
    path: "/api/oauth/tiktok",
  });
  return response;
}
