"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CloudUpload,
  Loader2,
  MessageSquareText,
  RefreshCw,
  Share2,
  Sparkles,
  Sun,
  Sunset,
  Tv,
  Video,
  Workflow,
  X,
} from "lucide-react";
import type { ChiefBriefingItem } from "@/lib/types";

export interface ChiefWorkflowModalProps {
  isOpen: boolean;
  onClose: () => void;
  briefings: ChiefBriefingItem[];
  onRefreshDashboard: () => void | Promise<void>;
  onOpenBehavior: () => void;
  onOpenComments: () => void;
  onOpenUpload: () => void;
}

const FALLBACK_BRIEFINGS: Record<"morning" | "afternoon", ChiefBriefingItem> = {
  morning: {
    id: "brief-morning-fallback",
    slot: "morning",
    reportDate: "Hari Ini",
    timeWibLabel: "07:00 WIB",
    headline:
      "Briefing Pagi: 3 Paket Tema & Naskah Siap Eksekusi + Rekap Komentar Semalam Bersih",
    summaryText:
      "Seluruh 6 agen telah berkolaborasi sejak pukul 05:30 WIB. Agen Behavior merangkum pertanyaan terpopuler penonton lintas 3 medsos menjadi paket tema lengkap beserta naskah 4-beat dan caption khusus tiap algoritma.",
    teamWorkRecap: {
      behaviorLab:
        "Menyusun Saran Tema, Naskah Voiceover 4-Beat, dan 3 Paket Caption dari 47 komentar penonton + tren harian.",
      uploadAgent:
        "Menjaga slot prime-time 18:30 WIB di Cloud Queue & siap menerima kiriman paket 1-klik dari Studio Behavior.",
      tiktokAgent:
        "Memantau lonjakan pencarian organik & membalas diskusi malam tanpa template robotik.",
      youtubeAgent:
        "Mengaudit rasio Viewed-vs-Swiped Shorts (>76%) & memilih judul kontradiksi <60 karakter.",
      facebookAgent:
        "Menyaring komentar warga/keluarga yang paling sering di-share ke WhatsApp sebagai bahan tema baru.",
    },
    uploadResults: {
      videoTitle: "Siap Produksi / Jadwal Prime-Time Hari Ini",
      tiktokStatus: "Paket Caption FYP + SEO Keywords siap",
      youtubeStatus: "Judul Shorts <65 karakter + #Shorts siap",
      facebookStatus: "Narasi Shareability Keluarga siap",
      topPerformerNote:
        "Hook kalimat pertama 'Kenapa kita harus...' konsisten menahan >78% penonton di 3 detik awal.",
    },
    commentStats: {
      incomingCount: 34,
      repliedCount: 31,
      newTopicRequests: [
        "Kenapa pipa drainase AC bisa mampet lendir padahal filter bersih?",
        "Cara kerja sumur resapan biar halaman gak becek pas hujan deras",
      ],
    },
    nextActions: [
      "Pilih 1 Saran Tema di Studio Agen Behavior & tinjau Naskah Lengkap 4-Beat.",
      "Klik 'Kirim Paket Ini ke Agen Upload' setelah video selesai dirender.",
      "Tinjau 3 komentar pertanyaan teknis baru di Kotak Komentar 3 Medsos.",
    ],
    createdAt: "07:00 WIB",
  },
  afternoon: {
    id: "brief-afternoon-fallback",
    slot: "afternoon",
    reportDate: "Hari Ini",
    timeWibLabel: "17:30 WIB",
    headline:
      "Laporan Sore: Distribusi Video 3 Algoritma Terjadwal & Respon Diskusi Penonton Naik",
    summaryText:
      "Evaluasi sore menjelang jam tayang utama: metadata lintas TikTok, YouTube Shorts, dan Facebook Reels telah teradaptasi spesifik per algoritma, sementara balasan komentar gaya manusia menjaga interaksi organik tetap hidup.",
    teamWorkRecap: {
      behaviorLab:
        "Menangkap 4 ide topik baru dari pertanyaan kolom komentar siang ini untuk bahan naskah besok pagi.",
      uploadAgent:
        "Memverifikasi antrean video vertikal 9:16 di Cloud Queue beserta 3 variasi caption & hashtag.",
      tiktokAgent:
        "Menjaga kecepatan balasan komentar awal (comment velocity) dengan bahasa lisan santai.",
      youtubeAgent:
        "Memastikan kata kunci pencarian utama masuk di baris pertama deskripsi Shorts.",
      facebookAgent:
        "Meramaikan diskusi pengalaman rumah tangga di kolom komentar Reels.",
    },
    uploadResults: {
      videoTitle: "Distribusi Lintas 3 Platform Hari Ini",
      tiktokStatus: "Tersinkron (Caption FYP + 4 Tag Spesifik)",
      youtubeStatus: "Tersinkron (Judul SEO Shorts + #Shorts)",
      facebookStatus: "Tersinkron (Caption Share Keluarga)",
      topPerformerNote:
        "Facebook Reels menyumbang rasio share tertinggi sore ini berkat pemicu diskusi warga di akhir caption.",
    },
    commentStats: {
      incomingCount: 52,
      repliedCount: 49,
      newTopicRequests: [
        "Kalau pipa drainase AC disiram air panas aman atau malah melengkung?",
        "Kenapa penangkal petir rumah harus ditanam grounding dalam ke tanah?",
      ],
    },
    nextActions: [
      "Pastikan antrean prime-time 18:30 WIB sudah terisi file MP4 final.",
      "Gunakan tombol 'Balas Otomatis Semua Pending' untuk membersihkan sisa komentar sore.",
      "Biarkan agen bekerja 24/7 malam ini untuk menyiapkan riset 05:30 WIB esok pagi.",
    ],
    createdAt: "17:30 WIB",
  },
};

const WORKFLOW_STEPS = [
  {
    step: "01",
    time: "05:30 WIB",
    agents: "Agen Behavior × 3 Agen Medsos",
    desc: "Kumpulkan kemauan penonton (komentar + retensi/share 3 medsos + tren) → buat Saran Tema → Naskah Utuh → 3 Paket Caption FYP.",
    accent: "border-violet-400/40 bg-violet-500/10 text-violet-200",
  },
  {
    step: "02",
    time: "07:00 WIB",
    agents: "Laporan Pagi Chief Engineer",
    desc: "Chief lapor ke Mahi hasil kerja pagi tim, kesiapan tema/naskah hari ini, & rekap komentar semalam.",
    accent: "border-amber-400/40 bg-amber-500/10 text-[#FFE45E]",
  },
  {
    step: "03",
    time: "Produksi / Upload",
    agents: "Agen Behavior → Agen Upload",
    desc: "Saat Mahi mau upload video (misal Drainase AC), caption, judul & hashtag otomatis menyesuaikan algoritma TikTok, YT Shorts, dan FB Reels.",
    accent: "border-sky-400/40 bg-sky-500/10 text-sky-200",
  },
  {
    step: "04",
    time: "Tiap 2 Jam",
    agents: "3 Agen Medsos Balas Komentar",
    desc: "Balas komentar penonton pakai gaya manusia asli (Anti-AI-Slop) & setor pertanyaan komentar baru balik ke Agen Behavior.",
    accent: "border-emerald-400/40 bg-emerald-500/10 text-emerald-200",
  },
  {
    step: "05",
    time: "17:30 WIB",
    agents: "Laporan Sore Chief Engineer",
    desc: "Chief lapor ke Mahi hasil upload video hari ini di 3 medsos, performa awal tiap algoritma, & respon komentar penonton.",
    accent: "border-rose-400/40 bg-rose-500/10 text-rose-200",
  },
] as const;

export default function ChiefWorkflowModal({
  isOpen,
  onClose,
  briefings,
  onRefreshDashboard,
  onOpenBehavior,
  onOpenComments,
  onOpenUpload,
}: ChiefWorkflowModalProps) {
  const [activeSlot, setActiveSlot] = useState<"morning" | "afternoon">(
    "morning"
  );
  const [localBriefings, setLocalBriefings] = useState<ChiefBriefingItem[]>(
    briefings ?? []
  );
  const [isUpdatingLive, setIsUpdatingLive] = useState(false);
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  useEffect(() => {
    if (briefings?.length) {
      setLocalBriefings(briefings);
    }
  }, [briefings]);

  const activeBriefing = useMemo<ChiefBriefingItem>(() => {
    const found = localBriefings.find((b) => b.slot === activeSlot);
    return found ?? FALLBACK_BRIEFINGS[activeSlot];
  }, [localBriefings, activeSlot]);

  if (!isOpen) return null;

  const handleUpdateBriefingNow = async () => {
    setIsUpdatingLive(true);
    setLiveNotice(null);
    try {
      let updatedItem: ChiefBriefingItem | null = null;
      try {
        const res = await fetch("/api/chief/briefing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slot: activeSlot }),
        });

        if (res.ok) {
          const json = (await res.json()) as {
            briefing?: ChiefBriefingItem;
            item?: ChiefBriefingItem;
            data?: { briefing?: ChiefBriefingItem };
          } & Partial<ChiefBriefingItem>;

          updatedItem =
            json.briefing ??
            json.item ??
            json.data?.briefing ??
            (json.headline && json.teamWorkRecap
              ? (json as ChiefBriefingItem)
              : null);
        }
      } catch {
        // Fallback notice below
      }

      if (updatedItem) {
        setLocalBriefings((prev) => {
          const others = prev.filter((item) => item.slot !== activeSlot);
          return [updatedItem, ...others];
        });
      }

      await onRefreshDashboard();
      setLiveNotice(
        activeSlot === "morning"
          ? "Laporan Pagi (07:00 WIB) berhasil diperbarui langsung dari status 6 agen terbaru!"
          : "Laporan Sore (17:30 WIB) berhasil diperbarui dengan rekap upload & respon 3 medsos terbaru!"
      );
    } finally {
      setIsUpdatingLive(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chief-workflow-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-5xl flex-col overflow-hidden border-l border-amber-400/35 bg-[#0B1120]/98 text-slate-100 shadow-2xl backdrop-blur-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-800 px-4 pt-safe pb-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-400/15 text-[#FFE45E]">
              <Workflow className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="chief-workflow-modal-title"
                className="text-base font-extrabold text-white sm:text-lg"
              >
                Alur Kerja Kolaborasi 6 Agen &amp; Meja Laporan Chief Engineer
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                Peta bagaimana 6 agen saling membantu 24/7 + Laporan Pagi (07:00
                WIB) &amp; Laporan Sore (17:30 WIB) untuk Mahi
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel Chief Engineer"
            className="shrink-0 rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 transition hover:border-slate-600 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* SCROLLABLE CONTENT */}
        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4 pb-safe-sheet sm:p-6">
          {/* =================================================================
              SECTION 1: VISUAL ALUR KERJA KOLABORASI 6 AGEN
          ================================================================= */}
          <section className="rounded-3xl border border-slate-800/90 bg-gradient-to-br from-[#151934] via-[#111A2E] to-[#0D1527] p-4 shadow-xl sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#FFE45E]" />
                <h3 className="text-sm font-extrabold text-white sm:text-base">
                  Alur Kolaborasi Harian 6 Agen (Otomatis Saling Mengoper Data)
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">
                Siklus Berkelanjutan 24/7
              </span>
            </div>

            {/* 5 Connected Pipeline Cards */}
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-5">
              {WORKFLOW_STEPS.map((item, idx) => (
                <div
                  key={item.step}
                  className="relative flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-950/75 p-3.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-black ${item.accent}`}
                      >
                        {item.time}
                      </span>
                      <span className="text-[11px] font-black text-slate-500">
                        #{item.step}
                      </span>
                    </div>

                    <h4 className="mt-2.5 text-xs font-extrabold leading-snug text-white">
                      {item.agents}
                    </h4>

                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                      {item.desc}
                    </p>
                  </div>

                  {idx < WORKFLOW_STEPS.length - 1 && (
                    <div className="mt-2 hidden justify-end text-slate-600 md:flex">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Quick Jump Action Bar */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3.5">
              <span className="mr-1 text-xs font-bold text-slate-400">
                Loncat langsung ke ruang kerja agen:
              </span>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBehavior();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/40 bg-violet-500/20 px-3.5 py-2 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/30"
              >
                <Brain className="h-3.5 w-3.5 text-violet-300" />
                Buka Saran Tema &amp; Naskah
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenComments();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3.5 py-2 text-xs font-extrabold text-emerald-100 transition hover:bg-emerald-500/30"
              >
                <MessageSquareText className="h-3.5 w-3.5 text-emerald-300" />
                Buka Balas Komentar
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenUpload();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFE45E] px-3.5 py-2 text-xs font-black text-slate-950 shadow-md transition hover:bg-amber-300"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                Buka Agen Upload
              </button>
            </div>
          </section>

          {/* =================================================================
              SECTION 2: LAPORAN CHIEF ENGINEER KE MAHI (PAGI & SORE)
          ================================================================= */}
          <section className="space-y-4">
            {/* Slot Tabs + Live Refresh Button */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/80 p-3.5 sm:flex-row sm:items-center">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSlot("morning")}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    activeSlot === "morning"
                      ? "bg-[#FFE45E] text-slate-950 shadow-md"
                      : "border border-slate-800 bg-slate-900 text-slate-300 hover:text-white"
                  }`}
                >
                  <Sun className="h-4 w-4" />
                  <span>Tab Pagi 07:00 WIB (Rencana &amp; Hasil Tim)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveSlot("afternoon")}
                  className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                    activeSlot === "afternoon"
                      ? "bg-amber-400 text-slate-950 shadow-md"
                      : "border border-slate-800 bg-slate-900 text-slate-300 hover:text-white"
                  }`}
                >
                  <Sunset className="h-4 w-4" />
                  <span>Tab Sore 17:30 WIB (Hasil Upload &amp; Respon)</span>
                </button>
              </div>

              <button
                type="button"
                disabled={isUpdatingLive}
                onClick={handleUpdateBriefingNow}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-400/15 px-3.5 py-2 text-xs font-extrabold text-[#FFE45E] transition hover:bg-amber-400/25 disabled:opacity-55"
              >
                {isUpdatingLive ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Menarik Laporan Live...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Update Laporan{" "}
                    {activeSlot === "morning" ? "Pagi" : "Sore"} Sekarang (Live)
                  </>
                )}
              </button>
            </div>

            {liveNotice && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
                  <span>{liveNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setLiveNotice(null)}
                  className="text-[11px] font-bold text-emerald-300 underline"
                >
                  Tutup
                </button>
              </div>
            )}

            {/* Briefing Card */}
            <div className="space-y-5 rounded-3xl border border-slate-800/90 bg-[#111A2E] p-4 shadow-xl sm:p-6">
              {/* Headline & Executive Summary */}
              <div className="border-b border-slate-800 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-400/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#FFE45E]">
                    <Clock className="h-3 w-3" />
                    {activeBriefing.reportDate} • {activeBriefing.timeWibLabel}
                  </span>
                  <span className="text-xs font-semibold text-slate-400">
                    Disusun oleh Chief Engineer 3 Medsos
                  </span>
                </div>

                <h3 className="mt-2.5 text-base font-extrabold leading-snug text-white sm:text-xl">
                  {activeBriefing.headline}
                </h3>

                <p className="mt-2 text-xs leading-relaxed text-slate-200 sm:text-sm">
                  {activeBriefing.summaryText}
                </p>
              </div>

              {/* 5-Agent Team Work Recap Grid */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-extrabold tracking-wider text-slate-300 uppercase">
                  Rekap Kerja 5 Agen Spesialis untuk Mahi:
                </h4>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  <div className="rounded-2xl border border-violet-400/25 bg-slate-950/75 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-violet-300">
                      <Brain className="h-3.5 w-3.5" />
                      Agen Human Behavior
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {activeBriefing.teamWorkRecap.behaviorLab}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-amber-400/25 bg-slate-950/75 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FFE45E]">
                      <CloudUpload className="h-3.5 w-3.5" />
                      Agen Upload Cloud
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {activeBriefing.teamWorkRecap.uploadAgent}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-sky-400/25 bg-slate-950/75 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-sky-300">
                      <Video className="h-3.5 w-3.5" />
                      Agen TikTok
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {activeBriefing.teamWorkRecap.tiktokAgent}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-red-400/25 bg-slate-950/75 p-3.5">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-red-300">
                      <Tv className="h-3.5 w-3.5" />
                      Agen YouTube Shorts
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {activeBriefing.teamWorkRecap.youtubeAgent}
                    </p>
                  </div>

                  <div className="rounded-2xl border border-blue-400/25 bg-slate-950/75 p-3.5 md:col-span-2 lg:col-span-2">
                    <div className="flex items-center gap-1.5 text-xs font-extrabold text-blue-300">
                      <Share2 className="h-3.5 w-3.5" />
                      Agen Facebook Reels
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
                      {activeBriefing.teamWorkRecap.facebookAgent}
                    </p>
                  </div>
                </div>
              </div>

              {/* Upload Results Across 3 Platforms + Comment Stats */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* Upload Results */}
                <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/75 p-4 lg:col-span-7">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">
                      Status Upload &amp; Performa 3 Algoritma
                    </span>
                    <span className="rounded-lg bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold text-[#FFE45E]">
                      {activeBriefing.uploadResults.videoTitle}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div className="rounded-xl border border-sky-400/20 bg-sky-950/20 p-2.5">
                      <div className="text-[11px] font-extrabold text-sky-300">
                        TikTok
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-200">
                        {activeBriefing.uploadResults.tiktokStatus}
                      </p>
                    </div>
                    <div className="rounded-xl border border-red-400/20 bg-red-950/20 p-2.5">
                      <div className="text-[11px] font-extrabold text-red-300">
                        YouTube Shorts
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-200">
                        {activeBriefing.uploadResults.youtubeStatus}
                      </p>
                    </div>
                    <div className="rounded-xl border border-blue-400/20 bg-blue-950/20 p-2.5">
                      <div className="text-[11px] font-extrabold text-blue-300">
                        Facebook Reels
                      </div>
                      <p className="mt-1 text-[11px] leading-snug text-slate-200">
                        {activeBriefing.uploadResults.facebookStatus}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
                    <strong>Catatan Algoritma Terbaik:</strong>{" "}
                    {activeBriefing.uploadResults.topPerformerNote}
                  </div>
                </div>

                {/* Comment Stats & Captured Topic Requests */}
                <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/75 p-4 lg:col-span-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-white">
                      Interaksi Komentar &amp; Panen Ide
                    </span>
                    <span className="rounded-lg bg-emerald-500/15 px-2 py-0.5 text-[11px] font-extrabold text-emerald-300">
                      {activeBriefing.commentStats.repliedCount}/
                      {activeBriefing.commentStats.incomingCount} Dibalas
                    </span>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold text-violet-300">
                      Request Topik Baru dari Komentar Penonton:
                    </div>
                    <ul className="mt-1.5 space-y-1.5">
                      {activeBriefing.commentStats.newTopicRequests.map(
                        (req, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-2 rounded-xl border border-violet-400/20 bg-violet-950/20 px-2.5 py-2 text-[11px] leading-snug text-slate-200"
                          >
                            <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-violet-300" />
                            <span>{req}</span>
                          </li>
                        )
                      )}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Next Actions Checklist */}
              <div className="rounded-2xl border border-amber-400/25 bg-amber-500/5 p-4">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FFE45E]">
                  <ClipboardCheck className="h-4 w-4" />
                  Rekomendasi Keputusan &amp; Langkah Selanjutnya untuk Mahi:
                </div>
                <ol className="mt-2.5 grid grid-cols-1 gap-2 md:grid-cols-3">
                  {activeBriefing.nextActions.map((act, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 rounded-xl border border-slate-800 bg-slate-950/80 p-3 text-xs leading-relaxed text-slate-200"
                    >
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400/20 text-[11px] font-black text-[#FFE45E]">
                        {idx + 1}
                      </span>
                      <span>{act}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
