import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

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

async function sendTgReply(token: string, chatId: string | number, text: string) {
  await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: text.slice(0, 4050),
      parse_mode: "HTML",
      disable_web_page_preview: true,
    }),
  });
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function POST(request: Request) {
  const sb = getServiceClient();
  if (!sb) {
    return NextResponse.json({ ok: true });
  }

  let update: {
    message?: {
      chat?: { id?: number | string; first_name?: string };
      text?: string;
    };
  };
  try {
    update = (await request.json()) as typeof update;
  } catch {
    return NextResponse.json({ ok: true });
  }

  const chatId = update.message?.chat?.id;
  const rawText = (update.message?.text || "").trim();
  if (!chatId || !rawText) {
    return NextResponse.json({ ok: true });
  }

  const { data: settingsRows } = await sb
    .from("system_settings")
    .select("key,value")
    .in("key", ["TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID"]);

  const kv = new Map<string, string>();
  for (const r of settingsRows ?? []) {
    kv.set(String(r.key), String(r.value || ""));
  }

  const token = kv.get("TELEGRAM_BOT_TOKEN") || process.env.TELEGRAM_BOT_TOKEN || "";
  const allowedChatId = kv.get("TELEGRAM_CHAT_ID") || process.env.TELEGRAM_CHAT_ID || "";
  if (!token) {
    return NextResponse.json({ ok: true });
  }

  // Auto-bind chatId if token was saved first and Mahi just tapped /start!
  if (!allowedChatId) {
    await sb.from("system_settings").upsert(
      [
        { key: "TELEGRAM_CHAT_ID", value: String(chatId), updated_at: new Date().toISOString() },
        {
          key: "TELEGRAM_USER_NAME",
          value: update.message?.chat?.first_name || "Mahi",
          updated_at: new Date().toISOString(),
        },
      ],
      { onConflict: "key" }
    );
  } else if (String(chatId) !== String(allowedChatId)) {
    // Ignore unauthorized strangers messaging the bot
    return NextResponse.json({ ok: true });
  }

  const origin = new URL(request.url).origin;
  const lower = rawText.toLowerCase();

  if (lower.startsWith("/start") || lower.startsWith("/help")) {
    await sendTgReply(
      token,
      chatId,
      `<b>Kantor AI 3 Medsos Mahi Aktif 24/7!</b>\n\n` +
        `Perintah yang bisa lo pakai kapan aja:\n` +
        `• <code>/pagi</code> — Laporan Pagi Chief + Saran Tema & Naskah\n` +
        `• <code>/sore</code> — Laporan Sore Chief & Hasil Upload Hari Ini\n` +
        `• <code>/ide Drainase AC</code> — Racik Naskah + 3 Paket Caption FYP\n` +
        `• <code>/komen</code> — Rekap & Auto-Balas Komentar Manusiawi\n` +
        `• <code>/status</code> — Cek Antrean Cloud & 6 Agen\n\n` +
        `Web 3D: https://virtual-office-medsos.vercel.app`
    );
    return NextResponse.json({ ok: true });
  }

  if (lower.startsWith("/pagi") || lower.startsWith("/sore")) {
    const slot = lower.startsWith("/pagi") ? "morning" : "afternoon";
    try {
      const res = await fetch(`${origin}/api/chief/briefing`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slot }),
      });
      const data = (await res.json()) as {
        briefing?: {
          timeWibLabel: string;
          headline: string;
          summaryText: string;
          nextActions: string[];
        };
      };
      if (data.briefing) {
        const b = data.briefing;
        const actions = (b.nextActions || [])
          .map((a, i) => `${i + 1}. ${escapeHtml(a)}`)
          .join("\n");
        await sendTgReply(
          token,
          chatId,
          `<b>${escapeHtml(b.timeWibLabel)}</b>\n` +
            `<b>${escapeHtml(b.headline)}</b>\n\n` +
            `${escapeHtml(b.summaryText)}\n\n` +
            `<b>Langkah Prioritas:</b>\n${actions}`
        );
        return NextResponse.json({ ok: true });
      }
    } catch {
      // fallback to latest DB row below
    }
    const { data: row } = await sb
      .from("chief_briefings")
      .select("time_wib_label,headline,summary_text")
      .eq("slot", slot)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    await sendTgReply(
      token,
      chatId,
      row
        ? `<b>${escapeHtml(row.time_wib_label)}</b>\n<b>${escapeHtml(row.headline)}</b>\n\n${escapeHtml(row.summary_text)}`
        : "Laporan sedang disiapkan oleh Chief Engineer."
    );
    return NextResponse.json({ ok: true });
  }

  if (lower.startsWith("/komen")) {
    try {
      await fetch(`${origin}/api/comments/reply`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "auto_reply_all" }),
      });
    } catch {
      // continue
    }
    const { data: cmts } = await sb
      .from("social_comments")
      .select("platform,author_name,comment_text,final_reply,draft_reply,reply_status")
      .order("created_at", { ascending: false })
      .limit(4);
    const lines = (cmts ?? [])
      .map(
        (c) =>
          `• [${String(c.platform).toUpperCase()}] <b>${escapeHtml(String(c.author_name))}</b>: "${escapeHtml(String(c.comment_text).slice(0, 70))}"\n  ↳ Balasan: <i>${escapeHtml(String(c.final_reply || c.draft_reply).slice(0, 110))}</i>`
      )
      .join("\n\n");
    await sendTgReply(
      token,
      chatId,
      `<b>REKAP BALAS KOMENTAR MANUSIAWI (ANTI-AI-SLOP)</b>\n\n${lines || "Belum ada komentar baru."}`
    );
    return NextResponse.json({ ok: true });
  }

  if (lower.startsWith("/status")) {
    const [{ count: qCount }, { count: pkgCount }, { count: cmtCount }] =
      await Promise.all([
        sb.from("videos_queue").select("*", { count: "exact", head: true }).eq("status", "scheduled"),
        sb.from("theme_script_packages").select("*", { count: "exact", head: true }),
        sb.from("social_comments").select("*", { count: "exact", head: true }),
      ]);
    await sendTgReply(
      token,
      chatId,
      `<b>STATUS LIVE KANTOR AI MAHI (CLOUD 24/7)</b>\n\n` +
        `• Video Terjadwal di Cloud Queue: <b>${qCount ?? 0} video</b>\n` +
        `• Paket Tema + Naskah + 3 Caption Siap: <b>${pkgCount ?? 0} paket</b>\n` +
        `• Total Komentar Dipantau 3 Agen: <b>${cmtCount ?? 0} komentar</b>\n` +
        `• Jadwal Otomatis: Riset 05:30 WIB • Laporan Pagi 07:00 WIB • Sync/Komen tiap 2 jam • Laporan Sore 17:30 WIB\n\n` +
        `Buka Kantor 3D: https://virtual-office-medsos.vercel.app`
    );
    return NextResponse.json({ ok: true });
  }

  // /ide <topic> OR free-text topic -> generate full Theme + Script + 3-Platform Captions!
  const topic = lower.startsWith("/ide")
    ? rawText.slice(4).trim() || "Cara kerja drainase AC rumah"
    : rawText;

  await sendTgReply(
    token,
    chatId,
    `Siap Mahi! Agen Behavior + 3 Agen Medsos sedang meracik Naskah & Paket Caption 3 Algoritma untuk: <b>${escapeHtml(topic)}</b>...`
  );

  try {
    const res = await fetch(`${origin}/api/collab/theme-to-script`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        topic,
        sourceLabel: "Request Langsung Mahi via Bot Telegram",
      }),
    });
    const json = (await res.json()) as {
      package?: {
        themeTitle: string;
        hookLine: string;
        fullVoiceoverText: string;
        uploadPack: {
          tiktok: { caption: string; hashtags: string[] };
          youtube: { title: string; hashtags: string[] };
          facebook: { caption: string; hashtags: string[] };
        };
      };
    };
    if (json.package) {
      const p = json.package;
      await sendTgReply(
        token,
        chatId,
        `<b>PAKET SIAP PRODUKSI & UPLOAD 3 ALGORITMA</b>\n\n` +
          `<b>Tema:</b> ${escapeHtml(p.themeTitle)}\n` +
          `<b>Hook Wajib:</b> ${escapeHtml(p.hookLine)}\n\n` +
          `<b>Naskah Voiceover:</b>\n${escapeHtml(p.fullVoiceoverText.slice(0, 900))}\n\n` +
          `<b>1. TikTok FYP:</b> ${escapeHtml(p.uploadPack.tiktok.caption)} ${escapeHtml(p.uploadPack.tiktok.hashtags.join(" "))}\n\n` +
          `<b>2. YouTube Shorts:</b> ${escapeHtml(p.uploadPack.youtube.title)} ${escapeHtml(p.uploadPack.youtube.hashtags.join(" "))}\n\n` +
          `<b>3. Facebook Reels:</b> ${escapeHtml(p.uploadPack.facebook.caption.slice(0, 260))} ${escapeHtml(p.uploadPack.facebook.hashtags.join(" "))}\n\n` +
          `Paket ini sudah otomatis tersimpan di Studio Kantor 3D lo!`
      );
    }
  } catch {
    await sendTgReply(
      token,
      chatId,
      "Paket tema sedang diproses di Studio Virtual Office: https://virtual-office-medsos.vercel.app"
    );
  }

  return NextResponse.json({ ok: true });
}
