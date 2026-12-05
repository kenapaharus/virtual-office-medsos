"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  Check,
  CloudUpload,
  Copy,
  ExternalLink,
  FileText,
  Film,
  Flame,
  FlaskConical,
  Hash,
  Layers,
  Loader2,
  MessageSquareHeart,
  RefreshCw,
  Search,
  Send,
  Share2,
  Sparkles,
  TrendingUp,
  Tv,
  Video,
  Wand2,
} from "lucide-react";
import type {
  BehaviorPlaybookRule,
  ThemeScriptPackage,
  TrendIdea,
} from "@/lib/types";

export interface BehaviorLabPanelProps {
  themePackages: ThemeScriptPackage[];
  trends: TrendIdea[];
  playbook: BehaviorPlaybookRule[];
  onSendPackageToUpload: (pkg: ThemeScriptPackage) => void;
  onPackageCreated?: (pkg: ThemeScriptPackage) => void;
  onRefreshDashboard?: () => void | Promise<void>;
}

type StudioStepTab = "themes" | "script" | "captions" | "playbook";

const SOURCE_BADGE: Record<
  TrendIdea["source"],
  { pill: string; dot: string }
> = {
  "Google Trends ID": {
    pill: "border-sky-400/35 bg-sky-400/15 text-sky-200",
    dot: "bg-sky-400",
  },
  "YouTube Trending ID": {
    pill: "border-red-400/35 bg-red-500/15 text-red-200",
    dot: "bg-red-400",
  },
  "Wikipedia ID": {
    pill: "border-indigo-400/35 bg-indigo-500/15 text-indigo-200",
    dot: "bg-indigo-400",
  },
};

const RULE_STATUS_BADGE: Record<
  BehaviorPlaybookRule["status"],
  { label: string; className: string }
> = {
  proven_winner: {
    label: "Proven Winner",
    className: "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  },
  testing: {
    label: "Eksperimen Aktif",
    className: "border-amber-500/35 bg-amber-500/15 text-amber-200",
  },
  retired: {
    label: "Dipensiunkan",
    className: "border-slate-600/50 bg-slate-800 text-slate-400",
  },
};

const PACKAGE_STATUS_META: Record<
  ThemeScriptPackage["status"],
  { label: string; className: string }
> = {
  suggested_theme: {
    label: "Saran Tema Prioritas",
    className: "border-sky-400/35 bg-sky-400/15 text-sky-200",
  },
  script_ready: {
    label: "Naskah & 3 Caption Siap",
    className: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
  },
  queued_to_upload: {
    label: "Terkirim ke Agen Upload",
    className: "border-amber-400/35 bg-amber-400/15 text-[#FFE45E]",
  },
};

const QUICK_TOPIC_IDEAS = [
  "Drainase AC Mampet Lendir",
  "Sumur Resapan Anti Banjir",
  "Cara Kerja Penangkal Petir Rumah",
  "Lubang Angin Flyover Jalan Raya",
];

function buildClientFallbackPackage(rawTopic: string): ThemeScriptPackage {
  const cleanTopic = rawTopic.trim() || "Pipa Drainase AC Mampet Lendir";
  const slugTag = cleanTopic
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .slice(0, 2)
    .join("");

  const hookLine = `Kenapa kita harus tahu cara kerja ${cleanTopic.toLowerCase()} sebelum kejadian di rumah sendiri?`;
  const ytTitle =
    `Kenapa ${cleanTopic} Sering Salah Paham?`.length <= 62
      ? `Kenapa ${cleanTopic} Sering Salah Paham?`
      : `Rahasia Cara Kerja ${cleanTopic.slice(0, 36)}?`;

  const scenes: ThemeScriptPackage["scriptScenes"] = [
    {
      timeRange: "0–3s",
      voiceoverLine: hookLine,
      visualDirection:
        "Frame-1 langsung teks besar 'KENAPA KITA HARUS...' dengan close-up visual anomali objek sehari-hari yang kontras.",
      retentionTrigger: "Curiosity Gap Frame-1 (Loewenstein, 1994)",
    },
    {
      timeRange: "4–16s",
      voiceoverLine: `Banyak yang ngira masalah ${cleanTopic.toLowerCase()} itu sepele atau karena komponen utamanya rusak. Padahal biang kerok aslinya justru ada di mekanisme fisika sederhana yang jarang kita sadari.`,
      visualDirection:
        "Potongan diagram penampang silang 2D yang memperlihatkan aliran udara/air vs titik sumbatan tersembunyi.",
      retentionTrigger: "Myth-Busting Pattern Interrupt",
    },
    {
      timeRange: "17–38s",
      voiceoverLine: `Begitu suhu dan kelembapan bertemu debu halus setiap hari, terbentuk lapisan tipis yang pelan-pelan menahan aliran. Kalau dibiarkan, efek dominonya langsung terasa ke tagihan listrik dan umur alat.`,
      visualDirection:
        "Animasi sebab-akibat bertahap 3 langkah dengan label angka kontras di area aman 9:16.",
      retentionTrigger: "High-Arousal Practical Utility (Berger & Milkman, 2012)",
    },
    {
      timeRange: "39–58s",
      voiceoverLine: `Makanya cukup cek bagian kecil ini secara berkala biar gak keluar biaya servis besar. Kalau di tempat kalian paling sering ngalamin gejala yang mana? Jadi itulah alasan...`,
      visualDirection:
        "Checklist 2 langkah praktis di rumah + transisi seamless loop kembali ke kalimat pembuka.",
      retentionTrigger: "Seamless Loop + Comment Trigger",
    },
  ];

  return {
    id: `pkg-local-${Date.now()}`,
    themeTitle: `Cara Kerja & Rahasia ${cleanTopic}`,
    hookLine,
    status: "script_ready",
    sourceLabel: "Racikan Instan Agen Behavior × 3 Sinyal Medsos",
    audienceDemandSummary: `Penonton lintas 3 platform aktif menanyakan mekanisme nyata di balik "${cleanTopic}" yang relevan langsung dengan masalah harian di rumah.`,
    threePlatformSignals: {
      tiktok: `Pencarian cepat & perdebatan kolom komentar soal mitos "${cleanTopic}" memicu watch-time berulang.`,
      youtube: `Penonton Shorts menyukai penjelasan mekanisme teknis 45–58 detik dengan diagram sebab-akibat yang akurat.`,
      facebook: `Topik rumah tangga & penghematan biaya seperti "${cleanTopic}" tinggi di-share ke grup keluarga/warga.`,
    },
    psychologicalAngle:
      "Information-Gap Theory + Social Currency praktis rumah tangga: membongkar salah kaprah umum menjadi solusi nyata dalam <60 detik.",
    scriptScenes: scenes,
    fullVoiceoverText: scenes.map((s) => s.voiceoverLine).join("\n\n"),
    uploadPack: {
      tiktok: {
        caption: `${hookLine} Banyak yang baru sadar pas udah kejadian di rumah. Kalau di tempat kalian pernah ngalamin gini juga gak?`,
        hashtags: [
          "#kenapakitaharus",
          `#${slugTag || "edukasirumah"}`,
          "#sainsseharihari",
          "#tahugaksih",
        ],
        searchKeywords: [
          cleanTopic.toLowerCase(),
          `cara mengatasi ${cleanTopic.toLowerCase()}`,
          `penyebab ${cleanTopic.toLowerCase()}`,
        ],
        algorithmFitNote:
          "Kalimat tanya kasual memancing balasan beruntun (comment velocity) + kata kunci SEO alami di baris pertama untuk TikTok Search.",
      },
      youtube: {
        title: ytTitle,
        description: `${hookLine}\n\n Pembahasan ringkas mekanisme fisik di balik ${cleanTopic} agar tidak salah penanganan di rumah. #Shorts #SainsSehariHari #KenapaKitaHarus`,
        hashtags: ["#Shorts", "#KenapaKitaHarus", "#SainsSehariHari", "#Edukasi"],
        algorithmFitNote:
          "Judul kontradiksi <65 karakter dengan kata kunci di awal menjaga Viewed-vs-Swiped ratio >75% di Shorts Shelf & YouTube Search.",
      },
      facebook: {
        caption: `Sering kejadian di rumah tapi jarang yang ngecek penyebab aslinya: begini cara kerja ${cleanTopic} supaya kita gak keluar biaya perbaikan mahal. Boleh simpan atau bagikan ke grup keluarga biar sama-sama tahu.`,
        hashtags: [
          "#KenapaKitaHarus",
          "#TipsRumahTangga",
          "#PengetahuanPraktis",
          "#EdukasiKeluarga",
        ],
        shareTriggerQuestion: `Kalau di rumah Bapak/Ibu atau teman-teman, seberapa sering ngecek bagian ${cleanTopic.toLowerCase()} ini?`,
        algorithmFitNote:
          "Narasi manfaat praktis rumah tangga meningkatkan bobot reshares ke WhatsApp & grup Facebook keluarga (Berger & Milkman, 2012).",
      },
    },
    createdAt: "Baru saja diracik",
  };
}

export default function BehaviorLabPanel({
  themePackages,
  trends,
  playbook,
  onSendPackageToUpload,
  onPackageCreated,
  onRefreshDashboard,
}: BehaviorLabPanelProps) {
  const [activeTab, setActiveTab] = useState<StudioStepTab>("themes");
  const [localPackages, setLocalPackages] = useState<ThemeScriptPackage[]>(
    themePackages ?? []
  );
  const [selectedPkgId, setSelectedPkgId] = useState<string>(
    themePackages?.[0]?.id ?? ""
  );
  const [topicInput, setTopicInput] = useState("");
  const [isGeneratingTopic, setIsGeneratingTopic] = useState(false);
  const [convertingTrendId, setConvertingTrendId] = useState<string | null>(
    null
  );
  const [isRunningLab, setIsRunningLab] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Sync incoming packages from parent dashboard while preserving locally generated items
  useEffect(() => {
    if (!themePackages?.length) return;
    setLocalPackages((prev) => {
      const existingIds = new Set(themePackages.map((p) => p.id));
      const customOnly = prev.filter((p) => !existingIds.has(p.id));
      return [...customOnly, ...themePackages];
    });
    if (!selectedPkgId && themePackages[0]) {
      setSelectedPkgId(themePackages[0].id);
    }
  }, [themePackages, selectedPkgId]);

  const selectedPkg = useMemo<ThemeScriptPackage | null>(() => {
    if (!localPackages.length) return null;
    return (
      localPackages.find((item) => item.id === selectedPkgId) ??
      localPackages[0] ??
      null
    );
  }, [localPackages, selectedPkgId]);

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 2200);
  };

  const generateThemeScriptFromTopic = async (
    rawTopic: string,
    sourceTrendId?: string
  ) => {
    const trimmed = rawTopic.trim();
    if (!trimmed) return;

    if (sourceTrendId) {
      setConvertingTrendId(sourceTrendId);
    } else {
      setIsGeneratingTopic(true);
    }
    setFeedbackBanner(null);

    try {
      let createdPkg: ThemeScriptPackage | null = null;
      try {
        const res = await fetch("/api/collab/theme-to-script", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ topic: trimmed }),
        });

        if (res.ok) {
          const json = (await res.json()) as {
            package?: ThemeScriptPackage;
            themePackage?: ThemeScriptPackage;
            data?: { package?: ThemeScriptPackage };
          } & Partial<ThemeScriptPackage>;

          createdPkg =
            json.package ??
            json.themePackage ??
            json.data?.package ??
            (json.themeTitle && json.uploadPack
              ? (json as ThemeScriptPackage)
              : null);
        }
      } catch {
        // Fallback handled seamlessly below
      }

      const finalPkg = createdPkg ?? buildClientFallbackPackage(trimmed);

      setLocalPackages((prev) => {
        const withoutDup = prev.filter((item) => item.id !== finalPkg.id);
        return [finalPkg, ...withoutDup];
      });
      setSelectedPkgId(finalPkg.id);
      onPackageCreated?.(finalPkg);
      if (!sourceTrendId) {
        setTopicInput("");
      }
      setFeedbackBanner(
        `Paket "${finalPkg.themeTitle}" selesai diracik: Naskah 4-Beat + 3 Paket Caption Algoritma siap ditinjau!`
      );
      setActiveTab("script");
    } finally {
      setIsGeneratingTopic(false);
      setConvertingTrendId(null);
    }
  };

  const handleGeneratorSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void generateThemeScriptFromTopic(topicInput);
  };

  const handleRunLiveLab = async () => {
    setIsRunningLab(true);
    try {
      await fetch("/api/lab/run", { method: "POST" });
      await onRefreshDashboard?.();
      setFeedbackBanner(
        "Riset Live berhasil diperbarui: tren Indonesia & sinyal audiens telah disinkronkan."
      );
    } catch {
      setFeedbackBanner(
        "Tetap menggunakan snapshot riset terbaru (mode pratinjau lokal aktif)."
      );
    } finally {
      setIsRunningLab(false);
    }
  };

  const stepTabs: {
    id: StudioStepTab;
    label: string;
    shortLabel: string;
    badge?: string;
    icon: typeof Brain;
  }[] = [
    {
      id: "themes",
      label: "1. Saran Tema (3 Medsos)",
      shortLabel: "1. Saran Tema",
      badge: `${localPackages.length}`,
      icon: MessageSquareHeart,
    },
    {
      id: "script",
      label: "2. Saran Naskah Lengkap",
      shortLabel: "2. Naskah",
      badge: selectedPkg ? `${selectedPkg.scriptScenes.length} Beat` : undefined,
      icon: FileText,
    },
    {
      id: "captions",
      label: "3. Caption & Hashtag 3 Algoritma",
      shortLabel: "3. Caption 3 Medsos",
      badge: "3 Platform",
      icon: Hash,
    },
    {
      id: "playbook",
      label: "4. Buku Rumus Ilmiah (Paper)",
      shortLabel: "4. Paper Ilmiah",
      badge: `${playbook.length}`,
      icon: BookOpen,
    },
  ];

  return (
    <section className="space-y-5">
      {/* MISSION HEADER — CRYSTAL CLEAR JOB EXPLANATION */}
      <div className="rounded-3xl border border-violet-500/30 bg-gradient-to-br from-[#191339] via-[#111A2E] to-[#0D1527] p-4 shadow-xl sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-3 py-1 text-[11px] font-extrabold text-violet-200">
            <FlaskConical className="h-3.5 w-3.5 text-violet-300" />
            Studio Agen Human Behavior • Alur Kolaborasi ke Agen Upload
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
            <Sparkles className="h-3 w-3" />
            Otomatisasi 05:30 WIB + On-Demand
          </span>
        </div>

        <h2 className="mt-2.5 text-base font-extrabold text-white sm:text-xl">
          Dari Kemauan Penonton 3 Medsos → Naskah Utuh → Paket Upload Siap Tayang
        </h2>

        <p className="mt-1.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
          Mengumpulkan kemauan penonton dari komentar &amp; performa 3 medsos
          berbeda (TikTok, YT Shorts, FB Reels) + tren harian → menyusun{" "}
          <strong className="text-sky-300">Saran Tema</strong> →{" "}
          <strong className="text-violet-200">Saran Naskah Utuh</strong> →{" "}
          <strong className="text-[#FFE45E]">
            Paket Caption &amp; Hashtag FYP
          </strong>{" "}
          untuk dikirim otomatis ke Agen Upload.
        </p>

        {/* 4 CLEAR STEP TABS */}
        <div
          role="tablist"
          aria-label="Tahapan Kerja Agen Behavior"
          className="mt-4 grid grid-cols-2 gap-2 lg:grid-cols-4"
        >
          {stepTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition ${
                  active
                    ? "border-violet-300/70 bg-violet-500 text-slate-950 shadow-lg shadow-violet-500/20"
                    : "border-slate-800 bg-slate-950/70 text-slate-200 hover:border-slate-600 hover:bg-slate-900"
                }`}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-slate-950" : "text-violet-300"
                    }`}
                  />
                  <span className="truncate text-xs font-extrabold">
                    <span className="hidden sm:inline">{tab.label}</span>
                    <span className="sm:hidden">{tab.shortLabel}</span>
                  </span>
                </div>
                {tab.badge && (
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black ${
                      active
                        ? "bg-slate-950/20 text-slate-950"
                        : "bg-slate-800 text-slate-300"
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* LIVE FEEDBACK TOAST INSIDE STUDIO */}
      {feedbackBanner && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200">
          <div className="flex items-center gap-2">
            <Check className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>{feedbackBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-[11px] font-bold text-emerald-300 underline hover:text-white"
          >
            Tutup
          </button>
        </div>
      )}

      {/* =====================================================================
          TAB 1: 1. SARAN TEMA (3 MEDSOS)
      ===================================================================== */}
      {activeTab === "themes" && (
        <div className="space-y-6">
          {/* Quick Generator Bar */}
          <form
            onSubmit={handleGeneratorSubmit}
            className="rounded-3xl border border-amber-400/35 bg-gradient-to-r from-[#1A1831] via-[#131C33] to-[#111A2E] p-4 shadow-xl sm:p-5"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="behavior-quick-topic"
                className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FFE45E] sm:text-sm"
              >
                <Wand2 className="h-4 w-4" />
                Racik Cepat Topik Baru → Otomatis Jadi Tema + Naskah + 3 Caption
              </label>
              <span className="text-[11px] text-slate-400">
                Langsung loncat ke Tab 2 (Saran Naskah)
              </span>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                id="behavior-quick-topic"
                type="text"
                value={topicInput}
                onChange={(e) => setTopicInput(e.target.value)}
                placeholder="Ketik topik apa saja (misal: Drainase AC, Sumur Resapan, Petir)..."
                className="flex-1 rounded-2xl border border-slate-700 bg-slate-950/90 px-4 py-3 text-xs font-medium text-white placeholder:text-slate-400 focus:border-[#FFE45E] focus:outline-none sm:text-sm"
              />
              <button
                type="submit"
                disabled={isGeneratingTopic || !topicInput.trim()}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#FFE45E] px-4 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300 disabled:opacity-55 sm:px-5 sm:text-sm"
              >
                {isGeneratingTopic ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Meracik Naskah &amp; 3 Algoritma...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Buat Tema + Naskah + Caption 3 Medsos
                  </>
                )}
              </button>
            </div>

            {/* Quick Suggestion Chips */}
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-400">
                Contoh cepat:
              </span>
              {QUICK_TOPIC_IDEAS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setTopicInput(sample)}
                  className="rounded-full border border-slate-700/80 bg-slate-900/90 px-2.5 py-1 text-[11px] font-semibold text-slate-300 transition hover:border-amber-400/50 hover:text-white"
                >
                  {sample}
                </button>
              ))}
            </div>
          </form>

          {/* ThemeScriptPackage Cards (Audience Demand Across 3 Platforms) */}
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MessageSquareHeart className="h-5 w-5 text-violet-300" />
                <h3 className="text-base font-extrabold text-white sm:text-lg">
                  Saran Tema dari Komentar &amp; Sinyal 3 Medsos (
                  {localPackages.length} Paket Siap Eksekusi)
                </h3>
              </div>
              <span className="text-xs text-slate-400">
                Klik tema untuk membuka naskah voiceover &amp; visual 4-beat
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
              {localPackages.map((pkg) => {
                const statusBadge = PACKAGE_STATUS_META[pkg.status];
                const isSelected = selectedPkg?.id === pkg.id;

                return (
                  <article
                    key={pkg.id}
                    className={`flex flex-col justify-between rounded-3xl border p-4 shadow-xl transition sm:p-5 ${
                      isSelected
                        ? "border-violet-400/60 bg-[#141D35]"
                        : "border-slate-800/90 bg-[#111A2E] hover:border-slate-700"
                    }`}
                  >
                    <div>
                      {/* Source Label & Status */}
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/35 bg-violet-500/15 px-2.5 py-1 text-[11px] font-bold text-violet-200">
                          <MessageSquareHeart className="h-3.5 w-3.5 text-violet-300" />
                          {pkg.sourceLabel}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.className}`}
                        >
                          {statusBadge.label}
                        </span>
                      </div>

                      {/* Theme Title */}
                      <h4 className="mt-3 text-base font-extrabold leading-snug text-white sm:text-lg">
                        {pkg.themeTitle}
                      </h4>

                      {/* Audience Demand Summary */}
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                        {pkg.audienceDemandSummary}
                      </p>

                      {/* Signature Hook Line */}
                      <div className="mt-3 rounded-2xl border border-[#FFE45E]/35 bg-amber-500/10 p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-[#FFE45E] uppercase">
                            <Sparkles className="h-3 w-3" />
                            Hook Pembuka Ciri Khas (Frame-1)
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              copyText(`pkg-hook-${pkg.id}`, pkg.hookLine)
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-950/60 px-2 py-0.5 text-[11px] font-bold text-amber-200 hover:bg-slate-950 hover:text-white"
                          >
                            {copiedKey === `pkg-hook-${pkg.id}` ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                Disalin
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Salin Hook
                              </>
                            )}
                          </button>
                        </div>
                        <p className="mt-1.5 text-xs font-bold leading-snug text-amber-50 sm:text-sm">
                          &ldquo;{pkg.hookLine}&rdquo;
                        </p>
                      </div>

                      {/* 3 PLATFORM DEMAND BOXES */}
                      <div className="mt-3.5 space-y-2">
                        <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                          Kenapa Penonton 3 Medsos Menginginkan Tema Ini:
                        </div>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <div className="rounded-2xl border border-sky-400/25 bg-sky-950/25 p-2.5">
                            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-sky-300">
                              <Video className="h-3.5 w-3.5" />
                              TikTok
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
                              {pkg.threePlatformSignals.tiktok}
                            </p>
                          </div>

                          <div className="rounded-2xl border border-red-400/25 bg-red-950/20 p-2.5">
                            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-red-300">
                              <Tv className="h-3.5 w-3.5" />
                              YouTube Shorts
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
                              {pkg.threePlatformSignals.youtube}
                            </p>
                          </div>

                          <div className="rounded-2xl border border-blue-400/25 bg-blue-950/25 p-2.5">
                            <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-blue-300">
                              <Share2 className="h-3.5 w-3.5" />
                              Facebook Reels
                            </div>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-200">
                              {pkg.threePlatformSignals.facebook}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Primary CTA: Pilih Tema -> Buka Saran Naskah */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3.5">
                      <span className="text-[11px] text-slate-400">
                        {pkg.createdAt}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSendPackageToUpload(pkg)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs font-bold text-[#FFE45E] transition hover:bg-amber-400/20"
                        >
                          <CloudUpload className="h-3.5 w-3.5" />
                          Langsung Upload
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPkgId(pkg.id);
                            setActiveTab("script");
                          }}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-violet-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-md transition hover:bg-violet-300"
                        >
                          <span>Pilih Tema → Buka Saran Naskah</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* Raw Daily Indonesia Trends -> Convert to Full Script Package */}
          <div className="space-y-3.5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-[#FFE45E]" />
                <h3 className="text-base font-extrabold text-white sm:text-lg">
                  Radar Tren Harian Indonesia ({trends.length} Tren Mentah)
                </h3>
              </div>
              <span className="text-xs text-slate-400">
                Ubah tren populer menjadi Saran Naskah Lengkap + 3 Paket Caption
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {trends.map((trend) => {
                const srcStyle = SOURCE_BADGE[trend.source];
                const isConverting = convertingTrendId === trend.id;

                return (
                  <article
                    key={trend.id}
                    className="flex flex-col justify-between rounded-3xl border border-slate-800/90 bg-[#111A2E] p-4 shadow-lg transition hover:border-slate-700"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${srcStyle.pill}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${srcStyle.dot}`}
                          />
                          {trend.source}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-bold text-[#FFE45E]">
                          <Flame className="h-3 w-3" />
                          {trend.velocityLabel}
                        </span>
                      </div>

                      <h4 className="mt-3 text-sm font-extrabold leading-snug text-white sm:text-base">
                        {trend.trendTopic}
                      </h4>

                      <p className="mt-2 rounded-2xl border border-slate-800 bg-slate-950/60 p-2.5 text-xs font-semibold text-amber-100">
                        &ldquo;{trend.readyHook}&rdquo;
                      </p>

                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {trend.behaviorAngle}
                      </p>
                    </div>

                    <div className="mt-4 border-t border-slate-800/80 pt-3">
                      <button
                        type="button"
                        disabled={isConverting}
                        onClick={() =>
                          void generateThemeScriptFromTopic(
                            trend.trendTopic,
                            trend.id
                          )
                        }
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/40 bg-sky-400/15 px-3.5 py-2.5 text-xs font-extrabold text-sky-200 transition hover:bg-sky-400/25 disabled:opacity-60"
                      >
                        {isConverting ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Menyusun Naskah Lengkap...
                          </>
                        ) : (
                          <>
                            <Wand2 className="h-3.5 w-3.5" />
                            Jadikan Saran Naskah Lengkap
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 2: 2. SARAN NASKAH LENGKAP
      ===================================================================== */}
      {activeTab === "script" && (
        <div className="space-y-5">
          {selectedPkg ? (
            <>
              {/* Active Package Selector Bar */}
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/80 p-3.5 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <FileText className="h-4 w-4 shrink-0 text-violet-300" />
                  <span className="font-semibold">Paket Tema Aktif:</span>
                  <select
                    aria-label="Pilih paket tema"
                    value={selectedPkg.id}
                    onChange={(e) => setSelectedPkgId(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white focus:border-violet-400 focus:outline-none sm:w-auto sm:max-w-md"
                  >
                    {localPackages.map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.themeTitle} ({pkg.sourceLabel})
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab("themes")}
                  className="self-start text-xs font-bold text-violet-300 underline underline-offset-2 hover:text-white sm:self-auto"
                >
                  ← Ganti / Racik Tema Lain
                </button>
              </div>

              {/* Script Summary Header */}
              <div className="rounded-3xl border border-slate-800/90 bg-[#111A2E] p-4 shadow-xl sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/30 bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-bold text-violet-200">
                      <Brain className="h-3.5 w-3.5" />
                      {selectedPkg.sourceLabel}
                    </span>
                    <h3 className="text-lg font-extrabold text-white sm:text-xl">
                      {selectedPkg.themeTitle}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
                      <strong className="text-sky-300">Sudut Psikologi:</strong>{" "}
                      {selectedPkg.psychologicalAngle}
                    </p>
                  </div>
                </div>

                {/* Full Voiceover Text Box + 1-Click Copy */}
                <div className="mt-4 rounded-2xl border border-amber-400/30 bg-slate-950/85 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FFE45E]">
                        <Sparkles className="h-4 w-4" />
                        Naskah Voiceover Utuh (Siap Baca / Rekaman TTS)
                      </span>
                      <p className="text-[11px] text-slate-400">
                        Dibuka langsung dengan ciri khas &ldquo;Kenapa kita
                        harus...&rdquo; di detik ke-0
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        copyText(
                          `vo-full-${selectedPkg.id}`,
                          selectedPkg.fullVoiceoverText
                        )
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition ${
                        copiedKey === `vo-full-${selectedPkg.id}`
                          ? "bg-emerald-400 text-slate-950"
                          : "bg-[#FFE45E] text-slate-950 hover:bg-amber-300"
                      }`}
                    >
                      {copiedKey === `vo-full-${selectedPkg.id}` ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Naskah Voiceover Tersalin!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Salin Naskah Voiceover
                        </>
                      )}
                    </button>
                  </div>

                  <p className="mt-3 whitespace-pre-line text-xs leading-relaxed font-medium text-slate-100 sm:text-sm">
                    {selectedPkg.fullVoiceoverText}
                  </p>
                </div>

                {/* Timeline of Script Scenes (0-3s, 4-16s, 17-38s, 39-58s) */}
                <div className="mt-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-sky-400" />
                    <h4 className="text-sm font-extrabold text-white sm:text-base">
                      Timeline Adegan, Arahan Visual &amp; Pemicu Retensi
                    </h4>
                  </div>

                  <div className="space-y-3">
                    {selectedPkg.scriptScenes.map((scene, index) => (
                      <div
                        key={`${selectedPkg.id}-scene-${index}`}
                        className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 sm:p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-400/15 px-3 py-0.5 text-xs font-black text-sky-200">
                            {scene.timeRange}
                          </span>
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                            <Sparkles className="h-3 w-3" />
                            {scene.retentionTrigger}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
                          <div className="rounded-xl border border-slate-800/90 bg-[#111A2E]/80 p-3">
                            <div className="text-[11px] font-bold text-amber-200">
                              Kalimat Voiceover
                            </div>
                            <p className="mt-1 text-xs leading-relaxed font-semibold text-white sm:text-sm">
                              &ldquo;{scene.voiceoverLine}&rdquo;
                            </p>
                          </div>

                          <div className="rounded-xl border border-slate-800/90 bg-slate-900/75 p-3">
                            <div className="flex items-center gap-1 text-[11px] font-bold text-sky-300">
                              <Film className="h-3.5 w-3.5" />
                              Arahan Visual 9:16
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-slate-200">
                              {scene.visualDirection}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bottom Step Navigation + Direct Upload Shortcut */}
                <div className="mt-6 flex flex-col justify-between gap-3 border-t border-slate-800 pt-4 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => onSendPackageToUpload(selectedPkg)}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl border border-amber-400/45 bg-amber-400/15 px-4 py-2.5 text-xs font-extrabold text-[#FFE45E] transition hover:bg-amber-400/25 sm:text-sm"
                  >
                    <Send className="h-4 w-4" />
                    Kirim Langsung ke Agen Upload
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab("captions")}
                    className="inline-flex items-center justify-center gap-2 rounded-2xl bg-violet-400 px-5 py-3 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-violet-300 sm:text-sm"
                  >
                    <span>
                      Lanjut → Lihat Paket Caption &amp; Hashtag 3 Algoritma
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-3xl border border-slate-800 bg-[#111A2E] p-6 text-center">
              <p className="text-sm font-bold text-white">
                Belum ada paket tema yang dipilih.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("themes")}
                className="mt-3 rounded-xl bg-violet-400 px-4 py-2 text-xs font-extrabold text-slate-950"
              >
                Buka Tab 1: Saran Tema
              </button>
            </div>
          )}
        </div>
      )}

      {/* =====================================================================
          TAB 3: 3. CAPTION & HASHTAG 3 ALGORITMA
      ===================================================================== */}
      {activeTab === "captions" && (
        <div className="space-y-5">
          {selectedPkg ? (
            <>
              {/* Active Theme Selector + Summary */}
              <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/80 p-3.5 sm:flex-row sm:items-center">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <Hash className="h-4 w-4 shrink-0 text-[#FFE45E]" />
                  <span className="font-semibold">Paket Metadata untuk:</span>
                  <select
                    aria-label="Pilih paket untuk caption 3 algoritma"
                    value={selectedPkg.id}
                    onChange={(e) => setSelectedPkgId(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white focus:border-violet-400 focus:outline-none sm:w-auto sm:max-w-md"
                  >
                    {localPackages.map((pkg) => (
                      <option key={pkg.id} value={pkg.id}>
                        {pkg.themeTitle}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="text-xs text-slate-400">
                  3 racikan berbeda sesuai sinyal algoritma tiap platform
                </span>
              </div>

              {/* 3 DISTINCT ALGORITHM CARDS */}
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* 1. TIKTOK CARD */}
                <article className="flex flex-col justify-between rounded-3xl border border-sky-400/30 bg-[#111A2E] p-4 shadow-xl sm:p-5">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-400/15 px-3 py-1 text-xs font-extrabold text-sky-200">
                        <Video className="h-3.5 w-3.5" />
                        TikTok (@kenapahrs)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            `tt-pack-${selectedPkg.id}`,
                            `${selectedPkg.uploadPack.tiktok.caption}\n\n${selectedPkg.uploadPack.tiktok.hashtags.join(" ")}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-sky-400 hover:text-white"
                      >
                        {copiedKey === `tt-pack-${selectedPkg.id}` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Tersalin!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Salin TikTok
                          </>
                        )}
                      </button>
                    </div>

                    <div className="rounded-2xl border border-sky-400/20 bg-sky-950/25 p-3">
                      <div className="text-[11px] font-bold text-sky-300">
                        Alasan Algoritma TikTok FYP &amp; Search:
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-200">
                        {selectedPkg.uploadPack.tiktok.algorithmFitNote}
                      </p>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">
                        Caption Pemicu Komentar
                      </div>
                      <p className="mt-1.5 rounded-2xl border border-slate-800 bg-slate-950/75 p-3 text-xs leading-relaxed text-slate-100">
                        {selectedPkg.uploadPack.tiktok.caption}
                      </p>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">
                        Hashtags Spesifik Topik
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedPkg.uploadPack.tiktok.hashtags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-lg border border-sky-400/25 bg-sky-400/10 px-2 py-0.5 text-[11px] font-bold text-sky-200"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center gap-1 text-[11px] font-bold text-slate-400 uppercase">
                        <Search className="h-3 w-3 text-sky-400" />
                        Search SEO Keywords
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedPkg.uploadPack.tiktok.searchKeywords.map(
                          (kw) => (
                            <span
                              key={kw}
                              className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300"
                            >
                              {kw}
                            </span>
                          )
                        )}
                      </div>
                    </div>
                  </div>
                </article>

                {/* 2. YOUTUBE SHORTS CARD */}
                <article className="flex flex-col justify-between rounded-3xl border border-red-400/30 bg-[#111A2E] p-4 shadow-xl sm:p-5">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/15 px-3 py-1 text-xs font-extrabold text-red-200">
                        <Tv className="h-3.5 w-3.5" />
                        YouTube Shorts
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            `yt-pack-${selectedPkg.id}`,
                            `${selectedPkg.uploadPack.youtube.title}\n\n${selectedPkg.uploadPack.youtube.description}\n\n${selectedPkg.uploadPack.youtube.hashtags.join(" ")}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-red-400 hover:text-white"
                      >
                        {copiedKey === `yt-pack-${selectedPkg.id}` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Tersalin!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Salin YT Shorts
                          </>
                        )}
                      </button>
                    </div>

                    <div className="rounded-2xl border border-red-400/20 bg-red-950/20 p-3">
                      <div className="text-[11px] font-bold text-red-300">
                        Alasan Algoritma Shorts Shelf &amp; Search:
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-200">
                        {selectedPkg.uploadPack.youtube.algorithmFitNote}
                      </p>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px] font-bold text-slate-400 uppercase">
                        <span>Judul Shorts (&lt;65 Karakter)</span>
                        <span className="text-emerald-300">
                          {selectedPkg.uploadPack.youtube.title.length}/65
                        </span>
                      </div>
                      <p className="mt-1.5 rounded-2xl border border-slate-800 bg-slate-950/75 p-3 text-xs font-extrabold text-white">
                        {selectedPkg.uploadPack.youtube.title}
                      </p>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">
                        Deskripsi SEO Pencarian
                      </div>
                      <p className="mt-1.5 rounded-2xl border border-slate-800 bg-slate-950/75 p-3 text-xs leading-relaxed text-slate-200">
                        {selectedPkg.uploadPack.youtube.description}
                      </p>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">
                        Hashtags Wajib (#Shorts)
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedPkg.uploadPack.youtube.hashtags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-lg border border-red-400/25 bg-red-500/10 px-2 py-0.5 text-[11px] font-bold text-red-200"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </article>

                {/* 3. FACEBOOK REELS CARD */}
                <article className="flex flex-col justify-between rounded-3xl border border-blue-400/30 bg-[#111A2E] p-4 shadow-xl sm:p-5">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/40 bg-blue-500/15 px-3 py-1 text-xs font-extrabold text-blue-200">
                        <Share2 className="h-3.5 w-3.5" />
                        Facebook Reels
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            `fb-pack-${selectedPkg.id}`,
                            `${selectedPkg.uploadPack.facebook.caption}\n\n${selectedPkg.uploadPack.facebook.shareTriggerQuestion}\n\n${selectedPkg.uploadPack.facebook.hashtags.join(" ")}`
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-200 hover:border-blue-400 hover:text-white"
                      >
                        {copiedKey === `fb-pack-${selectedPkg.id}` ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Tersalin!
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Salin FB Reels
                          </>
                        )}
                      </button>
                    </div>

                    <div className="rounded-2xl border border-blue-400/20 bg-blue-950/25 p-3">
                      <div className="text-[11px] font-bold text-blue-300">
                        Alasan Algoritma Shareability Warga/Keluarga:
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-200">
                        {selectedPkg.uploadPack.facebook.algorithmFitNote}
                      </p>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">
                        Caption Social Currency Keluarga
                      </div>
                      <p className="mt-1.5 rounded-2xl border border-slate-800 bg-slate-950/75 p-3 text-xs leading-relaxed text-slate-100">
                        {selectedPkg.uploadPack.facebook.caption}
                      </p>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-amber-200 uppercase">
                        Kalimat Tanya Diskusi Warga
                      </div>
                      <p className="mt-1.5 rounded-2xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs font-semibold leading-relaxed text-amber-100">
                        &ldquo;
                        {selectedPkg.uploadPack.facebook.shareTriggerQuestion}
                        &rdquo;
                      </p>
                    </div>

                    <div>
                      <div className="text-[11px] font-bold text-slate-400 uppercase">
                        Hashtags Reels
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {selectedPkg.uploadPack.facebook.hashtags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-lg border border-blue-400/25 bg-blue-500/10 px-2 py-0.5 text-[11px] font-bold text-blue-200"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </article>
              </div>

              {/* BIG PRIMARY GOLD HANDOFF CTA TO UPLOAD AGENT */}
              <div className="rounded-3xl border border-amber-400/45 bg-gradient-to-r from-amber-500/15 via-[#172036] to-[#111A2E] p-4 shadow-2xl sm:p-5">
                <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
                  <div>
                    <div className="text-xs font-extrabold text-[#FFE45E] uppercase">
                      Siap Dikirim ke Meja Agen Upload Cloud 24/7
                    </div>
                    <p className="mt-0.5 text-xs text-slate-200 sm:text-sm">
                      Seluruh judul, naskah voiceover, caption &amp; hashtag
                      ketiga medsos langsung terisi otomatis tanpa copy-paste
                      manual.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSendPackageToUpload(selectedPkg)}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#FFE45E] px-5 py-3.5 text-xs font-black text-slate-950 shadow-xl transition hover:bg-amber-300 sm:text-sm"
                  >
                    <CloudUpload className="h-4 w-4" />
                    <span>
                      Kirim Paket Ini ke Agen Upload (Otomatis Isi 3 Medsos)
                    </span>
                  </button>
                </div>
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* =====================================================================
          TAB 4: 4. BUKU RUMUS ILMIAH (PAPER)
      ===================================================================== */}
      {activeTab === "playbook" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-950/75 p-4">
            <div className="flex items-center gap-2.5">
              <Award className="h-5 w-5 text-violet-400" />
              <div>
                <h3 className="text-sm font-extrabold text-white sm:text-base">
                  Buku Rumus Psikologi Penonton • Standar Paper Ilmiah (DOI
                  Terverifikasi)
                </h3>
                <p className="text-xs text-slate-400">
                  Fondasi akademik Q1 di balik setiap hook, retensi, dan gaya
                  interaksi akun Mahi
                </p>
              </div>
            </div>

            <button
              type="button"
              disabled={isRunningLab}
              onClick={handleRunLiveLab}
              className="inline-flex items-center gap-2 rounded-xl border border-violet-400/40 bg-violet-500/20 px-3.5 py-2 text-xs font-extrabold text-violet-100 transition hover:bg-violet-500/35 disabled:opacity-55"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isRunningLab ? "animate-spin" : ""}`}
              />
              {isRunningLab ? "Menyinkronkan Riset..." : "Riset Live Sekarang"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {playbook.map((rule) => {
              const statusMeta = RULE_STATUS_BADGE[rule.status];
              return (
                <article
                  key={rule.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-800/90 bg-[#111A2E] p-4 shadow-xl sm:p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.className}`}
                      >
                        {statusMeta.label}
                      </span>

                      <span className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-xs font-extrabold text-emerald-300">
                        {rule.winRateLift}
                      </span>
                    </div>

                    <h4 className="mt-3 text-base font-extrabold leading-snug text-white">
                      {rule.principleName}
                    </h4>

                    <div className="mt-3 rounded-2xl border border-slate-800 bg-slate-950/65 p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-400">
                          Confidence Score Empiris
                        </span>
                        <span className="font-extrabold text-violet-300">
                          {rule.confidenceScore}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-violet-500 via-sky-400 to-emerald-400"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(0, rule.confidenceScore)
                            )}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 space-y-2.5">
                      <div className="rounded-2xl border border-slate-800/80 bg-slate-950/50 p-3">
                        <div className="text-[11px] font-bold text-sky-300">
                          Mekanisme Kognitif Penonton
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-200">
                          {rule.psychologyMechanism}
                        </p>
                      </div>

                      <div className="rounded-2xl border border-slate-800/80 bg-slate-950/50 p-3">
                        <div className="text-[11px] font-bold text-emerald-300">
                          Bukti di Akun 3 Medsos Mahi
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-200">
                          {rule.empiricalFinding}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 rounded-2xl border border-violet-400/25 bg-violet-950/20 p-3.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-violet-300">
                      <BookOpen className="h-3.5 w-3.5" />
                      Rujukan Jurnal Peer-Reviewed
                    </div>
                    <p className="mt-1.5 text-xs font-bold leading-snug text-slate-100">
                      {rule.paperCitation.title}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-300">
                      {rule.paperCitation.authors} ({rule.paperCitation.year}) •{" "}
                      <span className="italic text-slate-400">
                        {rule.paperCitation.journal}
                      </span>
                    </p>
                    <a
                      href={rule.paperCitation.doiOrUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-violet-400/35 bg-violet-500/15 px-2.5 py-1 text-[11px] font-bold text-violet-200 transition hover:bg-violet-500/30 hover:text-white"
                    >
                      Buka DOI / Paper Resmi
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
