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

async function loadTelegramSettings() {
  const sb = getServiceClient();
  const envToken = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const envChat = (process.env.TELEGRAM_CHAT_ID || "").trim();

  if (!sb) {
    return {
      botToken: envToken,
      chatId: envChat,
      botUsername: "",
      userName: "",
      connectedAt: "",
    };
  }

  const { data } = await sb
    .from("system_settings")
    .select("key,value,updated_at")
    .in("key", [
      "TELEGRAM_BOT_TOKEN",
      "TELEGRAM_CHAT_ID",
      "TELEGRAM_BOT_USERNAME",
      "TELEGRAM_USER_NAME",
    ]);

  const map = new Map<string, { value: string; updatedAt: string }>();
  for (const row of data ?? []) {
    map.set(String(row.key), {
      value: String(row.value || ""),
      updatedAt: String(row.updated_at || ""),
    });
  }

  return {
    botToken: map.get("TELEGRAM_BOT_TOKEN")?.value || envToken,
    chatId: map.get("TELEGRAM_CHAT_ID")?.value || envChat,
    botUsername: map.get("TELEGRAM_BOT_USERNAME")?.value || "",
    userName: map.get("TELEGRAM_USER_NAME")?.value || "",
    connectedAt: map.get("TELEGRAM_CHAT_ID")?.updatedAt || "",
  };
}

async function tgCall(token: string, method: string, body?: unknown) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  return (await res.json()) as {
    ok: boolean;
    description?: string;
    result?: unknown;
  };
}

export async function GET() {
  const cfg = await loadTelegramSettings();
  const isConnected = Boolean(cfg.botToken && cfg.chatId);

  return NextResponse.json({
    ok: true,
    connected: isConnected,
    hasTokenOnly: Boolean(cfg.botToken && !cfg.chatId),
    botUsername: cfg.botUsername,
    userName: cfg.userName,
    maskedChatId: cfg.chatId
      ? `${cfg.chatId.slice(0, 3)}***${cfg.chatId.slice(-3)}`
      : "",
    connectedAt: cfg.connectedAt,
    automationStatus: {
      supabaseCloud: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL),
      geminiBrain: Boolean(process.env.GEMINI_API_KEY),
      githubCron24h: true,
      telegramBot: isConnected,
    },
  });
}

export async function POST(request: Request) {
  let body: {
    action?: string;
    botToken?: string;
    chatId?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const sb = getServiceClient();
  const existing = await loadTelegramSettings();
  const action = body.action || "connect";

  if (action === "send_test") {
    if (!existing.botToken || !existing.chatId) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Bot Telegram belum tersambung. Masukkan Bot Token dari @BotFather terlebih dulu.",
        },
        { status: 400 }
      );
    }

    let summaryLine =
      "Tim 6 Agen aktif 24/7: Saran Tema -> Naskah -> 3 Paket Caption FYP & Balas Komentar Manusia siap.";
    if (sb) {
      const { data: brief } = await sb
        .from("chief_briefings")
        .select("headline,summary_text,time_wib_label")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (brief?.headline) {
        summaryLine = `<b>${brief.time_wib_label}</b>\n${brief.headline}\n\n${brief.summary_text}`;
      }
    }

    const msg =
      `<b>KANTOR AI 3 MEDSOS MAHI — TES KONEKSI LIVE</b>\n\n` +
      `${summaryLine}\n\n` +
      `<b>Perintah Cepat dari Chat Ini (24 Jam):</b>\n` +
      `• /pagi — Tarik Laporan Pagi Chief + Tema & Naskah\n` +
      `• /sore — Tarik Laporan Sore & Hasil Upload 3 Medsos\n` +
      `• /ide Drainase AC — Racik Hook + Naskah + 3 Caption FYP\n` +
      `• /komen — Cek & Balas Otomatis Komentar Manusiawi\n` +
      `• /status — Cek Kesehatan 6 Agen & Antrean Cloud`;

    const sendRes = await tgCall(existing.botToken, "sendMessage", {
      chat_id: existing.chatId,
      text: msg,
      parse_mode: "HTML",
      disable_web_page_preview: true,
    });

    if (!sendRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: `Gagal mengirim pesan Telegram: ${sendRes.description || "Unknown error"}`,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Laporan tes berhasil dikirim ke Telegram HP lo!",
    });
  }

  // Action: connect (validate token + auto-detect Chat ID + set 2-way webhook!)
  const rawToken = (body.botToken || existing.botToken || "").trim();
  if (!rawToken || !rawToken.includes(":")) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Format Bot Token belum valid. Contoh format dari @BotFather: 7123456789:AAH...",
      },
      { status: 400 }
    );
  }

  const meRes = await tgCall(rawToken, "getMe");
  if (!meRes.ok || !meRes.result) {
    return NextResponse.json(
      {
        ok: false,
        error: `Token ditolak Telegram: ${meRes.description || "Periksa kembali token dari @BotFather"}`,
      },
      { status: 400 }
    );
  }

  const botInfo = meRes.result as { username?: string; first_name?: string };
  const botUsername = botInfo.username || "bot_mahi";

  let resolvedChatId = (body.chatId || "").trim();
  let resolvedUserName = existing.userName || "Mahi";

  if (!resolvedChatId) {
    // Temporarily clear webhook so getUpdates can read Mahi's /start tap cleanly
    await tgCall(rawToken, "deleteWebhook", { drop_pending_updates: false });
    const updRes = await tgCall(rawToken, "getUpdates?limit=25");
    const updates = Array.isArray(updRes.result)
      ? (updRes.result as Array<{
          message?: {
            chat?: { id?: number | string; first_name?: string; username?: string; title?: string };
          };
        }>)
      : [];

    for (let i = updates.length - 1; i >= 0; i--) {
      const chat = updates[i]?.message?.chat;
      if (chat?.id) {
        resolvedChatId = String(chat.id);
        resolvedUserName =
          chat.first_name || chat.username || chat.title || "Mahi";
        break;
      }
    }
  }

  // Save token immediately if valid even if Mahi hasn't tapped START yet
  if (sb) {
    const rowsToSave = [
      { key: "TELEGRAM_BOT_TOKEN", value: rawToken, updated_at: new Date().toISOString() },
      { key: "TELEGRAM_BOT_USERNAME", value: botUsername, updated_at: new Date().toISOString() },
    ];
    if (resolvedChatId) {
      rowsToSave.push(
        { key: "TELEGRAM_CHAT_ID", value: resolvedChatId, updated_at: new Date().toISOString() },
        { key: "TELEGRAM_USER_NAME", value: resolvedUserName, updated_at: new Date().toISOString() }
      );
    }
    await sb.from("system_settings").upsert(rowsToSave, { onConflict: "key" });
  }

  if (!resolvedChatId) {
    return NextResponse.json({
      ok: false,
      needsStartTap: true,
      botUsername,
      botLink: `https://t.me/${botUsername}`,
      error: `Bot @${botUsername} valid! Sekarang buka https://t.me/${botUsername} di Telegram HP lo, tekan tombol START (atau kirim pesan "halo"), lalu klik tombol "Sambungkan & Deteksi Otomatis" sekali lagi.`,
    });
  }

  // Configure 2-way Telegram Webhook pointing to live origin + command menu
  const reqOrigin = new URL(request.url).origin;
  const webhookBase = reqOrigin.includes("localhost")
    ? "https://virtual-office-medsos.vercel.app"
    : reqOrigin;

  await tgCall(rawToken, "setWebhook", {
    url: `${webhookBase}/api/telegram/webhook`,
    allowed_updates: ["message"],
  });

  await tgCall(rawToken, "setMyCommands", {
    commands: [
      { command: "pagi", description: "Laporan Pagi Chief + Saran Tema & Naskah" },
      { command: "sore", description: "Laporan Sore Chief & Hasil Upload 3 Medsos" },
      { command: "ide", description: "Ketik /ide <topik> buat racik Naskah & 3 Caption FYP" },
      { command: "komen", description: "Cek & Balas Otomatis Komentar Manusiawi" },
      { command: "status", description: "Status Live 6 Agen & Antrean Upload Cloud" },
    ],
  });

  const welcomeMsg =
    `<b>TERSAMBUNG! Halo ${resolvedUserName} — Ini Chief Engineer Kantor AI 3 Medsos.</b>\n\n` +
    `Mulai sekarang gue otomatis ngirim 2 laporan rutin ke chat ini walau laptop lo mati:\n` +
    `1. <b>07:00 WIB (Laporan Pagi)</b> — Hasil kerja tim pagi, Saran Tema + Naskah, & rekap komentar semalam.\n` +
    `2. <b>17:30 WIB (Laporan Sore)</b> — Hasil upload video hari ini di TikTok, YT Shorts, FB Reels & respon penonton.\n\n` +
    `<b>Lo juga bisa nyuruh tim langsung dari chat ini kapan aja:</b>\n` +
    `• Balas <code>/pagi</code> atau <code>/sore</code> buat tarik laporan detik ini\n` +
    `• Balas <code>/ide Drainase AC</code> buat langsung dibikinin Naskah + 3 Paket Caption & Hashtag FYP\n` +
    `• Balas <code>/komen</code> buat auto-balas komentar penonton pakai gaya manusia asli\n` +
    `• Buka kantor 3D: https://virtual-office-medsos.vercel.app`;

  await tgCall(rawToken, "sendMessage", {
    chat_id: resolvedChatId,
    text: welcomeMsg,
    parse_mode: "HTML",
    disable_web_page_preview: true,
  });

  return NextResponse.json({
    ok: true,
    connected: true,
    botUsername,
    userName: resolvedUserName,
    message: `Berhasil tersambung ke @${botUsername}! Cek HP lo, Chief baru aja ngirim pesan konfirmasi ke Telegram lo.`,
  });
}
