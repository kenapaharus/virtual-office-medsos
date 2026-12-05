"use client";

import React, { useEffect, useState } from "react";
import {
  Bot,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  Smartphone,
  X,
  Zap,
} from "lucide-react";

interface TelegramAutomationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface TelegramStatusResponse {
  ok: boolean;
  connected: boolean;
  hasTokenOnly: boolean;
  botUsername: string;
  userName: string;
  maskedChatId: string;
  connectedAt: string;
  automationStatus?: {
    supabaseCloud: boolean;
    geminiBrain: boolean;
    githubCron24h: boolean;
    telegramBot: boolean;
  };
}

export function TelegramAutomationModal({
  isOpen,
  onClose,
}: TelegramAutomationModalProps) {
  const [status, setStatus] = useState<TelegramStatusResponse | null>(null);
  const [botToken, setBotToken] = useState("");
  const [manualChatId, setManualChatId] = useState("");
  const [showManualChatId, setShowManualChatId] = useState(false);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [pendingBotLink, setPendingBotLink] = useState("");
  const [feedback, setFeedback] = useState<{
    type: "success" | "warn" | "error";
    text: string;
  } | null>(null);

  const loadStatus = async () => {
    try {
      const res = await fetch("/api/telegram/connect", { cache: "no-store" });
      const data = (await res.json()) as TelegramStatusResponse;
      if (data.ok) {
        setStatus(data);
        if (data.botUsername) {
          setPendingBotLink(`https://t.me/${data.botUsername}`);
        }
      }
    } catch {
      // ignore transient network errors
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadStatus();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleConnect = async () => {
    setLoading(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/telegram/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect",
          botToken: botToken.trim() || undefined,
          chatId: manualChatId.trim() || undefined,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        needsStartTap?: boolean;
        botLink?: string;
        message?: string;
        error?: string;
      };
      if (data.botLink) {
        setPendingBotLink(data.botLink);
      }
      if (data.ok) {
        setFeedback({
          type: "success",
          text:
            data.message ||
            "Bot Telegram berhasil tersambung! Cek pesan masuk di HP lo.",
        });
        setBotToken("");
        await loadStatus();
      } else if (data.needsStartTap) {
        setFeedback({
          type: "warn",
          text:
            data.error ||
            "Klik link bot Telegram lo -> tekan START sekali -> lalu klik tombol ini lagi!",
        });
        await loadStatus();
      } else {
        setFeedback({
          type: "error",
          text: data.error || "Gagal menyambungkan Bot Telegram.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Koneksi gagal saat menghubungi server Telegram.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSendTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/telegram/connect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send_test" }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        message?: string;
        error?: string;
      };
      setFeedback({
        type: data.ok ? "success" : "error",
        text: data.message || data.error || "Selesai.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Gagal mengirim pesan tes.",
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="telegram-automation-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-sky-400/30 bg-[#111322] text-slate-100 shadow-2xl sm:max-h-[92vh] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#171a2e] px-4 py-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="telegram-automation-modal-title"
                className="text-base font-bold leading-snug text-white sm:text-lg"
              >
                Sambungkan Bot Telegram HP (2 Arah • Gratis 24/7)
              </h2>
              <p className="line-clamp-2 text-xs text-slate-400">
                Terima Laporan Chief Pagi (07:00) & Sore (17:30) + perintah tim langsung dari chat Telegram HP lo
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Tutup pengaturan Telegram"
            className="shrink-0 rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 pb-safe-sheet sm:p-5">
          {/* Status Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
              status?.connected
                ? "border-emerald-500/40 bg-emerald-500/10"
                : "border-amber-400/35 bg-amber-500/10"
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <Smartphone
                className={`h-5 w-5 shrink-0 ${
                  status?.connected ? "text-emerald-400" : "text-amber-300"
                }`}
              />
              <div className="min-w-0">
                <div className="break-words text-sm font-semibold text-white">
                  {status?.connected
                    ? `Tersambung Aktif ke @${status.botUsername} (${status.userName || "HP Mahi"} • ID ${status.maskedChatId})`
                    : "Belum Tersambung ke Telegram HP Lo (Cuma Butuh 60 Detik!)"}
                </div>
                <div className="break-words text-xs text-slate-300">
                  {status?.connected
                    ? "GitHub Actions Cloud 24/7 & Webhook 2-Arah otomatis mengirim laporan ke chat Telegram ini."
                    : "Telegram tidak memakai nomor HP mentah untuk bot resmi — cukup bikin Bot gratis lewat @BotFather lalu tempel tokennya di bawah."}
                </div>
              </div>
            </div>

            {status?.connected && (
              <button
                onClick={handleSendTest}
                disabled={testing}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
              >
                {testing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Kirim Laporan Tes Sekarang
              </button>
            )}
          </div>

          {/* 3-Step Simple Guide */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="mb-1 text-xs font-bold text-sky-400">
                LANGKAH 1 • BUKA @BOTFATHER
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                Buka Telegram di HP → cari{" "}
                <a
                  href="https://t.me/BotFather"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-sky-300 underline"
                >
                  @BotFather
                </a>{" "}
                → ketik <code className="rounded bg-black/40 px-1">/newbot</code> → kasih nama misal{" "}
                <b>Chief Kantor Mahi</b> & username akhiran <b>bot</b>.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="mb-1 text-xs font-bold text-amber-300">
                LANGKAH 2 • KLIK START DI BOT LO
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                Salin <b>API Token</b> yang dikasih @BotFather, lalu{" "}
                <b>buka link bot baru lo itu & tekan tombol START sekali</b> supaya sistem bisa mengenali akun Telegram lo otomatis.
              </p>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
              <div className="mb-1 text-xs font-bold text-emerald-400">
                LANGKAH 3 • TEMPEL TOKEN DI BAWAH
              </div>
              <p className="text-xs leading-relaxed text-slate-300">
                Tempel token di bawah lalu klik <b>Sambungkan Otomatis</b>. Chat ID lo bakal terdeteksi sendiri & HP lo langsung dapet pesan dari Chief!
              </p>
            </div>
          </div>

          {/* Token Input Box */}
          <div className="space-y-3 rounded-xl border border-white/10 bg-[#16192c] p-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
              Telegram Bot API Token (dari @BotFather)
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="password"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                placeholder={
                  status?.hasTokenOnly || status?.connected
                    ? "Token sudah tersimpan aman di Cloud (isi hanya jika ingin ganti bot)"
                    : "Contoh: 7123456789:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                }
                className="min-w-0 flex-1 rounded-xl border border-white/15 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
              <button
                onClick={handleConnect}
                disabled={loading}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-sky-400 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-sky-300 disabled:opacity-50"
              >
                {loading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Zap className="h-4 w-4" />
                )}
                Sambungkan & Deteksi Chat ID Otomatis
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
              <button
                type="button"
                onClick={() => setShowManualChatId((v) => !v)}
                className="underline hover:text-slate-200"
              >
                {showManualChatId
                  ? "Sembunyikan input Chat ID manual"
                  : "Opsional: Isi Chat ID manual (kalau tidak mau deteksi otomatis)"}
              </button>

              {pendingBotLink && (
                <a
                  href={pendingBotLink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-sky-300 hover:underline"
                >
                  Buka Bot & Tekan START <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {showManualChatId && (
              <input
                type="text"
                value={manualChatId}
                onChange={(e) => setManualChatId(e.target.value)}
                placeholder="Contoh Chat ID angka: 123456789"
                className="w-full rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 text-xs text-white placeholder:text-slate-500"
              />
            )}

            {feedback && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                  feedback.type === "success"
                    ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                    : feedback.type === "warn"
                    ? "border-amber-400/40 bg-amber-500/15 text-amber-100"
                    : "border-rose-400/40 bg-rose-500/15 text-rose-200"
                }`}
              >
                {feedback.text}
              </div>
            )}
          </div>

          {/* 2-Way Commands & Full Automation Overview */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold text-purple-300">
                <Sparkles className="h-4 w-4" />
                FITUR CHAT 2-ARAH LANGSUNG DARI TELEGRAM HP
              </div>
              <ul className="space-y-1.5 text-xs text-slate-300">
                <li>
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-sky-300">/pagi</code> → Tarik Laporan Pagi Chief + Saran Tema & Naskah
                </li>
                <li>
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-sky-300">/sore</code> → Tarik Laporan Sore Hasil Upload 3 Medsos
                </li>
                <li>
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-sky-300">/ide Drainase AC</code> → Langsung dibalas Naskah + 3 Caption FYP!
                </li>
                <li>
                  <code className="rounded bg-white/10 px-1.5 py-0.5 text-sky-300">/komen</code> → Auto-balas komentar penonton pakai gaya manusia
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold text-emerald-300">
                <ShieldCheck className="h-4 w-4" />
                STATUS MESIN OTOMASI 24/7 (SAAT LAPTOP MATI)
              </div>
              <ul className="space-y-1.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Supabase Cloud DB + Storage MP4: <b>Aktif</b>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Otak Gemini 3.5 Flash + Anti-AI-Slop: <b>Aktif</b>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Cron 05:30, 07:00, Tiap 2 Jam & 17:30 WIB: <b>Aktif</b>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2
                    className={`h-3.5 w-3.5 ${
                      status?.connected ? "text-emerald-400" : "text-amber-300"
                    }`}
                  />
                  Bot Telegram HP:{" "}
                  <b>{status?.connected ? "Tersambung Live" : "Menunggu Token @BotFather"}</b>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
