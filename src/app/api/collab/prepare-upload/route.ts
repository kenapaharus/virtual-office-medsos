import { NextResponse } from "next/server";
import {
  ensureKenapaHookLine,
  generateCollaborativeUploadPack,
} from "@/lib/antiSlopEngine";
import { getSupabaseWriteClient, SEED_DASHBOARD_DATA } from "@/lib/supabase";
import type { PlatformAlgorithmPack } from "@/lib/types";

export const dynamic = "force-dynamic";

interface PrepareUploadBody {
  topic?: unknown;
  title?: unknown;
  hookLine?: unknown;
  scriptText?: unknown;
  packageId?: unknown;
  forceRegenerate?: unknown;
}

interface DbThemePackageLookup {
  id: string;
  theme_title: string;
  hook_line: string;
  full_voiceover_text: string | null;
  upload_pack: unknown;
}

function isValidUploadPack(raw: unknown): raw is PlatformAlgorithmPack {
  if (!raw || typeof raw !== "object") return false;
  const candidate = raw as Record<string, unknown>;
  const tt = candidate.tiktok as Record<string, unknown> | undefined;
  const yt = candidate.youtube as Record<string, unknown> | undefined;
  const fb = candidate.facebook as Record<string, unknown> | undefined;

  return (
    typeof tt?.caption === "string" &&
    Array.isArray(tt?.hashtags) &&
    typeof yt?.title === "string" &&
    typeof yt?.description === "string" &&
    typeof fb?.caption === "string"
  );
}

export async function POST(request: Request) {
  let body: PrepareUploadBody;
  try {
    body = (await request.json()) as PrepareUploadBody;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Format request JSON tidak valid." },
      { status: 400 }
    );
  }

  const topic =
    (typeof body.topic === "string" && body.topic.trim()) ||
    (typeof body.title === "string" && body.title.trim()) ||
    "";
  const packageId =
    typeof body.packageId === "string" ? body.packageId.trim() : "";

  if (!topic && !packageId) {
    return NextResponse.json(
      { ok: false, error: "Topik atau judul video (topic) wajib diisi." },
      { status: 400 }
    );
  }

  const callerHook =
    typeof body.hookLine === "string" ? body.hookLine.trim() : "";
  const callerScript =
    typeof body.scriptText === "string" ? body.scriptText.trim() : "";
  const forceRegenerate = Boolean(body.forceRegenerate);

  const client = getSupabaseWriteClient();

  // 1. Cek apakah paket tema sudah tersedia di Supabase (kecuali diminta generate ulang)
  if (!forceRegenerate && client) {
    let matchedRow: DbThemePackageLookup | null = null;

    if (packageId) {
      const { data } = await client
        .from("theme_script_packages")
        .select("id, theme_title, hook_line, full_voiceover_text, upload_pack")
        .eq("id", packageId)
        .maybeSingle();
      if (data) matchedRow = data as DbThemePackageLookup;
    } else if (topic) {
      const { data } = await client
        .from("theme_script_packages")
        .select("id, theme_title, hook_line, full_voiceover_text, upload_pack")
        .ilike("theme_title", `%${topic}%`)
        .order("created_at", { ascending: false })
        .limit(1);
      if (Array.isArray(data) && data.length > 0) {
        matchedRow = data[0] as DbThemePackageLookup;
      }
    }

    if (matchedRow && isValidUploadPack(matchedRow.upload_pack)) {
      return NextResponse.json({
        ok: true,
        source: "existing_package" as const,
        packageId: matchedRow.id,
        hookLine: callerHook || matchedRow.hook_line,
        scriptText: callerScript || matchedRow.full_voiceover_text || "",
        uploadPack: matchedRow.upload_pack,
      });
    }
  }

  // 2. Fallback cek paket seed jika mode demo dan judul cocok
  if (!forceRegenerate && !client && (packageId || topic)) {
    const lowerTopic = topic.toLowerCase();
    const matchedSeed = SEED_DASHBOARD_DATA.themePackages.find(
      (pkg) =>
        (packageId && pkg.id === packageId) ||
        (lowerTopic.length >= 5 &&
          pkg.themeTitle.toLowerCase().includes(lowerTopic))
    );

    if (matchedSeed) {
      return NextResponse.json({
        ok: true,
        source: "seed_package" as const,
        packageId: matchedSeed.id,
        hookLine: callerHook || matchedSeed.hookLine,
        scriptText: callerScript || matchedSeed.fullVoiceoverText,
        uploadPack: matchedSeed.uploadPack,
      });
    }
  }

  // 3. Generate segar lintas Behavior Lab + 3 Platform Agents
  const resolvedTitle = topic || "Edukasi Sains Sehari-hari";
  const resolvedHook = callerHook
    ? ensureKenapaHookLine(callerHook, resolvedTitle)
    : ensureKenapaHookLine("", resolvedTitle);

  const uploadPack = await generateCollaborativeUploadPack({
    title: resolvedTitle,
    hookLine: resolvedHook,
    scriptText: callerScript,
  });

  return NextResponse.json({
    ok: true,
    source: "generated" as const,
    hookLine: resolvedHook,
    scriptText: callerScript,
    uploadPack,
  });
}
