import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let body: { videoId?: string };
  try {
    body = (await request.json()) as { videoId?: string };
  } catch {
    body = {};
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const ghToken = process.env.GITHUB_ACTIONS_DISPATCH_TOKEN || "";

  if (url && serviceKey && body.videoId) {
    const sb = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    // Set scheduled_for to now so the cloud publisher picks it up immediately!
    await sb
      .from("videos_queue")
      .update({
        status: "scheduled",
        scheduled_for: new Date(Date.now() - 5000).toISOString(),
      })
      .eq("id", body.videoId);
  }

  let dispatchedCloud = false;
  if (ghToken) {
    try {
      const ghRes = await fetch(
        "https://api.github.com/repos/kenapaharus/virtual-office-medsos/actions/workflows/metrics-and-publish.yml/dispatches",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${ghToken}`,
            Accept: "application/vnd.github+json",
            "Content-Type": "application/json",
            "User-Agent": "MahiVirtualOffice/1.0",
          },
          body: JSON.stringify({
            ref: "main",
            inputs: { dry_run: false },
          }),
        }
      );
      dispatchedCloud = ghRes.status === 204 || ghRes.ok;
    } catch {
      dispatchedCloud = false;
    }
  }

  return NextResponse.json({
    ok: true,
    dispatchedCloud,
    message: dispatchedCloud
      ? "Worker Cloud GitHub Actions sudah dipicu detik ini juga untuk memproses video!"
      : "Video ditandai siap tayang sekarang di Cloud Queue!",
  });
}
