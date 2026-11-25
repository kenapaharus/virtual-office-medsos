"use client";

import React, { useEffect, useState } from "react";
import {
  Brain,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  FileText,
  FileVideo,
  Hash,
  Loader2,
  Search,
  Share2,
  Sparkles,
  Tv,
  Video,
  Wand2,
  X,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type {
  PlatformAlgorithmPack,
  PlatformId,
  ThemeScriptPackage,
  VideoPostSummary,
} from "@/lib/types";

export interface UploadQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (video: VideoPostSummary, mode: "cloud" | "demo") => void;
  prefillPackage?: ThemeScriptPackage | null;
  availablePackages?: ThemeScriptPackage[];
}

const PLATFORM_OPTIONS: {
  id: PlatformId;
  label: string;
  sub: string;
  activeClass: string;
  icon: typeof Video;
}[] = [
  {
    id: "tiktok",
    label: "TikTok (@kenapahrs)",
    sub: "Inbox / Direct Post API",
    activeClass: "border-sky-400/70 bg-sky-400/15 text-sky-200",
    icon: Video,
  },
  {
    id: "youtube",
    label: "YouTube Shorts",
    sub: "Data API v3 Upload",
    activeClass: "border-red-400/70 bg-red-500/15 text-red-200",
    icon: Tv,
  },
  {
    id: "facebook",
    label: "Facebook Reels",
    sub: "Meta Graph Reels API",
    activeClass: "border-blue-400/70 bg-blue-500/15 text-blue-200",
    icon: Share2,
  },
];

function createEmptyAlgorithmPack(): PlatformAlgorithmPack {
  return {
    tiktok: {
      caption: "",
      hashtags: [
        "#kenapakitaharus",
        "#sainsseharihari",
        "#edukasirumah",
        "#tahugaksih",
      ],
      searchKeywords: ["kenapa kita harus", "cara kerja sains sehari hari"],
      algorithmFitNote:
        "1–2 kalimat pemicu komentar + kata kunci SEO alami untuk TikTok Search & FYP.",
    },
    youtube: {
      title: "",
      description: "",
      hashtags: ["#Shorts", "#KenapaKitaHarus", "#SainsIndonesia"],
      algorithmFitNote:
        "Judul kontradiksi <65 karakter dengan kata kunci utama di depan menjaga Viewed-vs-Swiped >75%.",
    },
    facebook: {
      caption: "",
      hashtags: ["#KenapaKitaHarus", "#TipsRumahTangga", "#EdukasiKeluarga"],
      shareTriggerQuestion: "",
      algorithmFitNote:
        "Orientasi manfaat praktis rumah tangga agar mudah di-share ke grup WhatsApp & Facebook keluarga.",
    },
  };
}

function buildLocalUploadPackFallback(
  rawTitle: string,
  rawHook: string
): {
  hookLine: string;
  scriptText: string;
  uploadPack: PlatformAlgorithmPack;
} {
  const cleanTitle =
    rawTitle.trim() || "Cara Kerja Drainase AC Biar Gak Mampet Lendir";
  const slugTag = cleanTitle
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .slice(0, 2)
    .join("");

  const normalizedHook =
    rawHook.trim() && rawHook.trim().toUpperCase() !== "KENAPA KITA HARUS"
      ? rawHook.trim()
      : `Kenapa kita harus cek ${cleanTitle.toLowerCase()} sebelum bikin rugi di rumah?`;

  const shortYtTitle =
    cleanTitle.length <= 58
      ? cleanTitle.endsWith("?")
        ? cleanTitle
        : `${cleanTitle} (Fakta Fisika)`
      : `${cleanTitle.slice(0, 56).trim()}?`;

  return {
    hookLine: normalizedHook,
    scriptText: `${normalizedHook}\n\nBanyak yang mengira masalah ini cuma kebetulan, padahal ada proses fisika harian yang terus menumpuk tanpa terlihat. Begitu jalur alirannya terhambat, dampaknya langsung merembet ke komponen utama. Cukup periksa titik kecil ini secara berkala supaya tetap awet.`,
    uploadPack: {
      tiktok: {
        caption: `${normalizedHook} Banyak yang baru ngeh pas udah kejadian sendiri di rumah. Kalau di tempat kalian pernah ngalamin gini juga gak?`,
        hashtags: [
          "#kenapakitaharus",
          `#${slugTag || "edukasirumah"}`,
          "#sainsseharihari",
          "#faktaunik",
        ],
        searchKeywords: [
          cleanTitle.toLowerCase(),
          `penyebab ${cleanTitle.toLowerCase()}`,
          `solusi ${cleanTitle.toLowerCase()}`,
        ],
        algorithmFitNote:
          "Pertanyaan pengalaman pribadi memancing thread komentar panjang + frasa pencarian organik TikTok SEO.",
      },
      youtube: {
        title: shortYtTitle.slice(0, 64),
        description: `${normalizedHook}\n\nPenjelasan singkat mekanisme di balik ${cleanTitle} agar lebih awet dan aman di rumah. #Shorts #KenapaKitaHarus #SainsSehariHari`,
        hashtags: ["#Shorts", "#KenapaKitaHarus", "#SainsSehariHari", "#Edukasi"],
        algorithmFitNote:
          "Judul ringkas <65 karakter langsung menembak rasa ingin tahu di Shorts Shelf & YouTube Search.",
      },
      facebook: {
        caption: `Masalah rumah tangga yang kelihatannya sepele tapi sering bikin keluar biaya servis: begini cara kerja ${cleanTitle}. Simpan atau bagikan ke grup keluarga biar gak salah penanganan.`,
        hashtags: [
          "#KenapaKitaHarus",
          "#TipsRumah",
          "#PengetahuanPraktis",
          "#KeluargaIndonesia",
        ],
        shareTriggerQuestion: `Kalau di rumah Bapak/Ibu atau teman-teman, pernah ngalamin kendala soal ${cleanTitle.toLowerCase()} ini belum?`,
        algorithmFitNote:
          "Nilai guna rumah tangga (practical utility) mendorong reshares organik ke grup keluarga & warga.",
      },
    },
  };
}

function parseHashtagInput(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => (item.startsWith("#") ? item : `#${item}`));
}

function parseKeywordsInput(raw: string): string[] {
  return raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function getDefaultPrimeTimeLocal(
  daysOffset = 0,
  hour = 18,
  minute = 30
): string {
  const now = new Date();
  const target = new Date(now);
  target.setDate(now.getDate() + daysOffset);
  target.setHours(hour, minute, 0, 0);
  if (daysOffset === 0 && target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(
    target.getDate()
  )}T${pad(target.getHours())}:${pad(target.getMinutes())}`;
}

function formatReadableSchedule(localDateTime: string): string {
  const parsed = new Date(localDateTime);
  if (Number.isNaN(parsed.getTime())) {
    return "Terjadwal di Cloud";
  }
  return `Terjadwal ${parsed.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
  })} • ${parsed.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  })} WIB`;
}

export default function UploadQueueModal({
  isOpen,
  onClose,
  onSuccess,
  prefillPackage,
  availablePackages = [],
}: UploadQueueModalProps) {
  const [selectedPackageId, setSelectedPackageId] = useState<string>("");
  const [isBehaviorConnected, setIsBehaviorConnected] = useState(false);

  const [title, setTitle] = useState("");
  const [hookLine, setHookLine] = useState("Kenapa kita harus ");
  const [scriptText, setScriptText] = useState("");
  const [showScriptEditor, setShowScriptEditor] = useState(false);

  const [uploadPack, setUploadPack] = useState<PlatformAlgorithmPack>(() =>
    createEmptyAlgorithmPack()
  );
  // Raw text buffers for smooth typing in hashtag/keyword inputs
  const [ttHashtagsInput, setTtHashtagsInput] = useState(
    "#kenapakitaharus #sainsseharihari #edukasirumah #tahugaksih"
  );
  const [ttKeywordsInput, setTtKeywordsInput] = useState(
    "kenapa kita harus, cara kerja sains sehari hari"
  );
  const [ytHashtagsInput, setYtHashtagsInput] = useState(
    "#Shorts #KenapaKitaHarus #SainsIndonesia"
  );
  const [fbHashtagsInput, setFbHashtagsInput] = useState(
    "#KenapaKitaHarus #TipsRumahTangga #EdukasiKeluarga"
  );

  const [mobilePlatformTab, setMobilePlatformTab] =
    useState<PlatformId>("tiktok");
  const [platforms, setPlatforms] = useState<PlatformId[]>([
    "tiktok",
    "youtube",
    "facebook",
  ]);
  const [scheduledFor, setScheduledFor] = useState(() =>
    getDefaultPrimeTimeLocal(0, 18, 30)
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [cloudFiles, setCloudFiles] = useState<
    { name: string; storagePath: string }[]
  >([]);
  const [selectedCloudPath, setSelectedCloudPath] = useState("");
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [publishNowMode, setPublishNowMode] = useState(false);
  const [isPullingBehavior, setIsPullingBehavior] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const applyPackageToForm = (pkg: ThemeScriptPackage) => {
    setSelectedPackageId(pkg.id);
    setTitle(pkg.themeTitle);
    setHookLine(pkg.hookLine);
    setScriptText(pkg.fullVoiceoverText);
    setUploadPack(pkg.uploadPack);
    setTtHashtagsInput(pkg.uploadPack.tiktok.hashtags.join(" "));
    setTtKeywordsInput(pkg.uploadPack.tiktok.searchKeywords.join(", "));
    setYtHashtagsInput(pkg.uploadPack.youtube.hashtags.join(" "));
    setFbHashtagsInput(pkg.uploadPack.facebook.hashtags.join(" "));
    setIsBehaviorConnected(true);
    setErrorMsg(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    if (prefillPackage) {
      applyPackageToForm(prefillPackage);
    } else {
      setSelectedPackageId("");
      setIsBehaviorConnected(false);
    }
    fetch("/api/queue/upload-url", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { ok?: boolean; files?: { name: string; storagePath: string }[] }) => {
        if (d.ok && Array.isArray(d.files)) {
          setCloudFiles(d.files);
        }
      })
      .catch(() => {});
  }, [isOpen, prefillPackage]);

  if (!isOpen) return null;

  const handleSelectPackageDropdown = (pkgId: string) => {
    setSelectedPackageId(pkgId);
    const found = availablePackages.find((p) => p.id === pkgId);
    if (found) {
      applyPackageToForm(found);
    }
  };

  const handlePullFromBehaviorAgent = async () => {
    const targetTopic = title.trim();
    if (!targetTopic) {
      setErrorMsg(
        "Ketik topik atau judul video terlebih dahulu (misal: Drainase AC) agar Agen Behavior bisa meracik 3 algoritma."
      );
      return;
    }

    setErrorMsg(null);
    setIsPullingBehavior(true);

    try {
      let resolvedPack: PlatformAlgorithmPack | null = null;
      let resolvedHook = hookLine;
      let resolvedScript = scriptText;

      try {
        const res = await fetch("/api/collab/prepare-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            topic: targetTopic,
            hookLine: hookLine.trim(),
          }),
        });

        if (res.ok) {
          const json = (await res.json()) as {
            uploadPack?: PlatformAlgorithmPack;
            hookLine?: string;
            scriptText?: string;
            package?: ThemeScriptPackage;
            data?: {
              uploadPack?: PlatformAlgorithmPack;
              hookLine?: string;
              scriptText?: string;
            };
          } & Partial<PlatformAlgorithmPack>;

          resolvedPack =
            json.uploadPack ??
            json.package?.uploadPack ??
            json.data?.uploadPack ??
            (json.tiktok && json.youtube && json.facebook
              ? (json as PlatformAlgorithmPack)
              : null);

          if (json.hookLine || json.package?.hookLine || json.data?.hookLine) {
            resolvedHook =
              json.hookLine ??
              json.package?.hookLine ??
              json.data?.hookLine ??
              resolvedHook;
          }
          if (
            json.scriptText ||
            json.package?.fullVoiceoverText ||
            json.data?.scriptText
          ) {
            resolvedScript =
              json.scriptText ??
              json.package?.fullVoiceoverText ??
              json.data?.scriptText ??
              resolvedScript;
          }
        }
      } catch {
        // Fallback handled seamlessly below
      }

      const fallback = buildLocalUploadPackFallback(targetTopic, resolvedHook);
      const nextPack = resolvedPack ?? fallback.uploadPack;
      const nextHook =
        resolvedPack && resolvedHook.trim() ? resolvedHook : fallback.hookLine;
      const nextScript = resolvedScript.trim() || fallback.scriptText;

      setHookLine(nextHook);
      setScriptText(nextScript);
      setUploadPack(nextPack);
      setTtHashtagsInput(nextPack.tiktok.hashtags.join(" "));
      setTtKeywordsInput(nextPack.tiktok.searchKeywords.join(", "));
      setYtHashtagsInput(nextPack.youtube.hashtags.join(" "));
      setFbHashtagsInput(nextPack.facebook.hashtags.join(" "));
      setIsBehaviorConnected(true);
    } finally {
      setIsPullingBehavior(false);
    }
  };

  const togglePlatform = (id: PlatformId) => {
    setPlatforms((prev) => {
      if (prev.includes(id)) {
        if (prev.length === 1) return prev;
        return prev.filter((item) => item !== id);
      }
      return [...prev, id];
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    if (file && !title.trim()) {
      const cleaned = file.name
        .replace(/\.[^/.]+$/, "")
        .replace(/[-_]+/g, " ");
      setTitle(cleaned.charAt(0).toUpperCase() + cleaned.slice(1));
    }
  };

  const uploadFileToSignedUrl = (
    signedUrl: string,
    file: File
  ): Promise<void> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", signedUrl, true);
      xhr.setRequestHeader("Content-Type", file.type || "video/mp4");
      xhr.upload.onprogress = (ev) => {
        if (ev.lengthComputable) {
          setUploadProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          setUploadProgress(100);
          resolve();
        } else {
          reject(
            new Error(
              `Gagal unggah file MP4 ke Cloud Storage (HTTP ${xhr.status}). Pastikan ukuran file <= 50 MB.`
            )
          );
        }
      };
      xhr.onerror = () =>
        reject(new Error("Koneksi terputus saat mengunggah file MP4."));
      xhr.send(file);
    });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg("Judul / topik utama video wajib diisi terlebih dahulu.");
      return;
    }

    if (selectedFile && selectedFile.size > 50 * 1024 * 1024) {
      setErrorMsg(
        `Ukuran file ${(selectedFile.size / (1024 * 1024)).toFixed(
          1
        )} MB melebihi batas gratis Supabase Storage (50 MB). Kompres sedikit ke <= 49 MB atau pilih video yang sudah ada di Cloud.`
      );
      return;
    }

    setIsSubmitting(true);
    setUploadProgress(null);

    let resolvedStoragePath = selectedCloudPath || videoUrl.trim();
    const fileLabel = selectedFile
      ? selectedFile.name
      : "cloud-render-9x16.mp4";

    try {
      if (selectedFile) {
        setUploadProgress(1);
        const signRes = await fetch("/api/queue/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fileName: selectedFile.name }),
        });
        const signJson = (await signRes.json()) as {
          ok: boolean;
          signedUrl?: string;
          storagePath?: string;
          error?: string;
        };
        if (!signRes.ok || !signJson.ok || !signJson.signedUrl) {
          throw new Error(
            signJson.error || "Gagal meminta izin upload ke Supabase Cloud Storage."
          );
        }
        await uploadFileToSignedUrl(signJson.signedUrl, selectedFile);
        resolvedStoragePath = signJson.storagePath || resolvedStoragePath;
      }

      const parsedSchedule = publishNowMode
        ? new Date()
        : new Date(scheduledFor);
      const isoSchedule = Number.isNaN(parsedSchedule.getTime())
        ? new Date().toISOString()
        : parsedSchedule.toISOString();

      const finalUploadPack: PlatformAlgorithmPack = {
        tiktok: {
          ...uploadPack.tiktok,
          caption:
            uploadPack.tiktok.caption.trim() ||
            `${hookLine.trim()} Kalau menurut kalian gimana?`,
          hashtags: parseHashtagInput(ttHashtagsInput),
          searchKeywords: parseKeywordsInput(ttKeywordsInput),
        },
        youtube: {
          ...uploadPack.youtube,
          title: (uploadPack.youtube.title.trim() || title.trim()).slice(0, 65),
          description:
            uploadPack.youtube.description.trim() ||
            `${hookLine.trim()}\n\n#Shorts #KenapaKitaHarus`,
          hashtags: parseHashtagInput(ytHashtagsInput),
        },
        facebook: {
          ...uploadPack.facebook,
          caption:
            uploadPack.facebook.caption.trim() ||
            `${title.trim()} — penjelasan ringkas untuk keseharian di rumah.`,
          hashtags: parseHashtagInput(fbHashtagsInput),
          shareTriggerQuestion:
            uploadPack.facebook.shareTriggerQuestion.trim() ||
            "Pernah mengalami hal serupa di rumah?",
        },
      };

      const combinedPrimaryCaption = [
        finalUploadPack.tiktok.caption,
        finalUploadPack.tiktok.hashtags.join(" "),
      ]
        .filter(Boolean)
        .join("\n\n");

      const storagePath =
        resolvedStoragePath || `videos-queue/${Date.now()}-${fileLabel}`;

      const payload = {
        title: title.trim(),
        hookLine:
          hookLine.trim() ||
          `Kenapa kita harus tahu soal ${title.trim().toLowerCase()}?`,
        caption: combinedPrimaryCaption,
        hashtags: finalUploadPack.tiktok.hashtags,
        platforms,
        scheduledFor: isoSchedule,
        storagePath,
        packageId: selectedPackageId || undefined,
        scriptText: scriptText.trim() || undefined,
        uploadPack: finalUploadPack,
      };

      let savedMode: "cloud" | "demo" = "demo";
      let returnedVideo: VideoPostSummary | null = null;

      const res = await fetch("/api/queue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        isLiveSupabase?: boolean;
        mode?: "live" | "demo" | string;
        video?: VideoPostSummary;
      };

      if (!res.ok || data.ok === false) {
        throw new Error(data.error || "Gagal menyimpan video ke antrean Cloud.");
      }

      if (data.isLiveSupabase || data.mode === "live") {
        savedMode = "cloud";
      }
      if (data.video) {
        returnedVideo = data.video;
      }

      if (publishNowMode && returnedVideo?.id) {
        await fetch("/api/queue/publish-now", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ videoId: returnedVideo.id }),
        }).catch(() => {});
      }

      const newSummary: VideoPostSummary = returnedVideo ?? {
        id: `vid-queue-${Date.now()}`,
        title: payload.title,
        hookLine: payload.hookLine,
        publishedAt: publishNowMode
          ? "Diproses Sekarang di Cloud"
          : formatReadableSchedule(scheduledFor),
        status: "scheduled",
        scheduledFor: isoSchedule,
        scriptText: payload.scriptText,
        uploadPack: finalUploadPack,
        metrics: {
          tiktok: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
          youtube: {
            views: 0,
            likes: 0,
            comments: 0,
            shares: 0,
            retentionPct: 0,
          },
          facebook: {
            views: 0,
            likes: 0,
            comments: 0,
            shares: 0,
            retentionPct: 0,
          },
        },
      };

      onSuccess(newSummary, savedMode);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengunggah ke Cloud."
      );
    } finally {
      setIsSubmitting(false);
      setUploadProgress(null);
    }
  };

  const ytTitleLength = uploadPack.youtube.title.length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-queue-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-3xl border border-slate-700/80 bg-[#0B1120] shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15 text-[#FFE45E]">
              <CloudUpload className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="upload-queue-modal-title"
                className="text-base font-extrabold text-white sm:text-lg"
              >
                Agen Upload Kolaboratif • Auto-Adapt 3 Algoritma Medsos
              </h2>
              <p className="text-xs text-slate-400">
                Terhubung ke Agen Human Behavior • Publish otomatis 24/7 ke
                TikTok, YouTube Shorts &amp; Facebook Reels
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal upload"
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 transition hover:border-slate-600 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* SCROLLABLE BODY */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto px-4 py-4 sm:px-6"
        >
          {/* GREEN CONNECTED COLLABORATION BANNER */}
          {isBehaviorConnected && (
            <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-3 text-xs font-semibold leading-relaxed text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
              <span>
                Terhubung otomatis dari laporan Agen Human Behavior — Caption,
                Judul &amp; Hashtag sudah disesuaikan untuk algoritma TikTok,
                YouTube Shorts, dan Facebook Reels!
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-2xl border border-red-500/40 bg-red-500/15 px-4 py-2.5 text-xs font-semibold text-red-200">
              {errorMsg}
            </div>
          )}

          {/* COLLABORATION PICKER: PILIH DARI SARAN TEMA BEHAVIOR LAB */}
          {availablePackages.length > 0 && (
            <div className="rounded-2xl border border-violet-400/30 bg-violet-950/20 p-3.5">
              <label
                htmlFor="upload-behavior-select"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-violet-200"
              >
                <Brain className="h-4 w-4 text-violet-300" />
                Pilih dari Saran Tema Behavior Lab (Isi Otomatis Naskah + 3
                Algoritma)
              </label>
              <select
                id="upload-behavior-select"
                value={selectedPackageId}
                onChange={(e) => handleSelectPackageDropdown(e.target.value)}
                className="w-full rounded-xl border border-violet-400/35 bg-slate-950/90 px-3.5 py-2.5 text-xs font-bold text-white focus:border-violet-400 focus:outline-none sm:text-sm"
              >
                <option value="">
                  — Atau ketik topik baru manual di bawah lalu klik Tarik
                  Otomatis —
                </option>
                {availablePackages.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.themeTitle} • ({pkg.sourceLabel})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* STEP 1: TOPIC / VIDEO TITLE + MAGIC AUTO-PULL BUTTON */}
          <div className="rounded-3xl border border-slate-800 bg-[#111A2E] p-4 space-y-3.5">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <label
                  htmlFor="queue-video-title"
                  className="mb-1 block text-xs font-bold text-slate-200"
                >
                  1. Topik / Judul Utama Video
                </label>
                <input
                  id="queue-video-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Misal: Cara Kerja Drainase AC Biar Gak Mampet Lendir"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-xs font-semibold text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none sm:text-sm"
                />
              </div>

              <div className="lg:col-span-5">
                <label
                  htmlFor="queue-hook-line"
                  className="mb-1 flex items-center gap-1 text-xs font-bold text-[#FFE45E]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Kalimat Pembuka Frame-1 Ciri Khas
                </label>
                <input
                  id="queue-hook-line"
                  type="text"
                  value={hookLine}
                  onChange={(e) => setHookLine(e.target.value)}
                  placeholder="Kenapa kita harus ..."
                  className="w-full rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-bold text-amber-50 placeholder:text-amber-200/50 focus:border-[#FFE45E] focus:outline-none sm:text-sm"
                />
              </div>
            </div>

            {/* PROMINENT MAGIC COLLAB BUTTON */}
            <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-amber-400/30 bg-slate-950/75 p-3 sm:flex-row sm:items-center">
              <p className="text-[11px] leading-relaxed text-slate-300 sm:text-xs">
                Baru selesai render video (misal <em>Drainase AC</em>)? Klik
                tombol ini agar{" "}
                <strong className="text-violet-300">Agen Behavior</strong>{" "}
                meracikkan caption, judul &amp; hashtag berbeda untuk 3 medsos:
              </p>
              <button
                type="button"
                disabled={isPullingBehavior}
                onClick={handlePullFromBehaviorAgent}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-violet-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-md transition hover:bg-violet-300 disabled:opacity-60"
              >
                {isPullingBehavior ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Meracik 3 Algoritma...
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    Tarik Otomatis Caption &amp; Hashtag dari Agen Behavior (3
                    Algoritma)
                  </>
                )}
              </button>
            </div>

            {/* Collapsible Voiceover Script Reference */}
            <div>
              <button
                type="button"
                onClick={() => setShowScriptEditor((prev) => !prev)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-300 hover:text-white"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>
                  {showScriptEditor
                    ? "Sembunyikan Naskah Voiceover"
                    : `Lihat / Edit Naskah Voiceover (${
                        scriptText ? "Tersedia" : "Opsional"
                      })`}
                </span>
                {showScriptEditor ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>

              {showScriptEditor && (
                <textarea
                  rows={3}
                  value={scriptText}
                  onChange={(e) => setScriptText(e.target.value)}
                  placeholder="Naskah voiceover lengkap dari Agen Behavior akan tersimpan bersama jadwal video..."
                  className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                />
              )}
            </div>
          </div>

          {/* STEP 2: 3 EDITABLE PLATFORM CARDS / TABS */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-white sm:text-sm">
                2. Metadata Khusus per Algoritma (Bisa Diedit Sebelum Tayang)
              </span>

              {/* Mobile Platform Switcher Tabs (< lg) */}
              <div className="flex rounded-xl border border-slate-800 bg-slate-950 p-1 lg:hidden">
                {(
                  [
                    { id: "tiktok", label: "TikTok" },
                    { id: "youtube", label: "YT Shorts" },
                    { id: "facebook", label: "FB Reels" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMobilePlatformTab(tab.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                      mobilePlatformTab === tab.id
                        ? "bg-[#FFE45E] text-slate-950"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
              {/* CARD A: TIKTOK (@kenapahrs) */}
              <div
                className={`flex flex-col justify-between rounded-3xl border border-sky-400/35 bg-[#111A2E] p-4 ${
                  mobilePlatformTab === "tiktok" ? "flex" : "hidden lg:flex"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-400/15 px-2.5 py-1 text-xs font-extrabold text-sky-200">
                      <Video className="h-3.5 w-3.5" />
                      TikTok (@kenapahrs)
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePlatform("tiktok")}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        platforms.includes("tiktok")
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {platforms.includes("tiktok") ? "Aktif" : "Nonaktif"}
                    </button>
                  </div>

                  <div className="rounded-xl border border-sky-400/20 bg-sky-950/25 p-2.5 text-[11px] leading-relaxed text-sky-100">
                    <strong className="text-sky-300">Algoritma TikTok:</strong>{" "}
                    {uploadPack.tiktok.algorithmFitNote}
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-300">
                      Caption FYP &amp; Pemicu Komentar
                    </label>
                    <textarea
                      rows={3}
                      value={uploadPack.tiktok.caption}
                      onChange={(e) =>
                        setUploadPack((prev) => ({
                          ...prev,
                          tiktok: { ...prev.tiktok, caption: e.target.value },
                        }))
                      }
                      placeholder="1–2 kalimat rasa penasaran + pertanyaan pemicu balasan..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs leading-relaxed text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-300">
                      <Hash className="h-3 w-3 text-sky-400" />
                      Hashtags Spesifik
                    </label>
                    <input
                      type="text"
                      value={ttHashtagsInput}
                      onChange={(e) => setTtHashtagsInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-sky-200 focus:border-sky-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-300">
                      <Search className="h-3 w-3 text-sky-400" />
                      Search SEO Keywords (pisahkan koma)
                    </label>
                    <input
                      type="text"
                      value={ttKeywordsInput}
                      onChange={(e) => setTtKeywordsInput(e.target.value)}
                      placeholder="drainase ac mampet, cara kerja ac..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* CARD B: YOUTUBE SHORTS */}
              <div
                className={`flex flex-col justify-between rounded-3xl border border-red-400/35 bg-[#111A2E] p-4 ${
                  mobilePlatformTab === "youtube" ? "flex" : "hidden lg:flex"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/15 px-2.5 py-1 text-xs font-extrabold text-red-200">
                      <Tv className="h-3.5 w-3.5" />
                      YouTube Shorts
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePlatform("youtube")}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        platforms.includes("youtube")
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {platforms.includes("youtube") ? "Aktif" : "Nonaktif"}
                    </button>
                  </div>

                  <div className="rounded-xl border border-red-400/20 bg-red-950/20 p-2.5 text-[11px] leading-relaxed text-red-100">
                    <strong className="text-red-300">Algoritma YouTube:</strong>{" "}
                    {uploadPack.youtube.algorithmFitNote}
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-300">
                        Judul Shorts (&lt;65 Karakter)
                      </span>
                      <span
                        className={
                          ytTitleLength > 65
                            ? "text-rose-400"
                            : "text-emerald-300"
                        }
                      >
                        {ytTitleLength}/65
                      </span>
                    </div>
                    <input
                      type="text"
                      value={uploadPack.youtube.title}
                      onChange={(e) =>
                        setUploadPack((prev) => ({
                          ...prev,
                          youtube: { ...prev.youtube, title: e.target.value },
                        }))
                      }
                      placeholder="Judul kontradiksi singkat padat..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs font-bold text-white placeholder:text-slate-500 focus:border-red-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-300">
                      Deskripsi SEO Pencarian
                    </label>
                    <textarea
                      rows={3}
                      value={uploadPack.youtube.description}
                      onChange={(e) =>
                        setUploadPack((prev) => ({
                          ...prev,
                          youtube: {
                            ...prev.youtube,
                            description: e.target.value,
                          },
                        }))
                      }
                      placeholder="Ringkasan mekanisme & kata kunci pencarian YouTube..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-red-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-300">
                      <Hash className="h-3 w-3 text-red-400" />
                      Hashtags (#Shorts)
                    </label>
                    <input
                      type="text"
                      value={ytHashtagsInput}
                      onChange={(e) => setYtHashtagsInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-red-200 focus:border-red-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* CARD C: FACEBOOK REELS */}
              <div
                className={`flex flex-col justify-between rounded-3xl border border-blue-400/35 bg-[#111A2E] p-4 ${
                  mobilePlatformTab === "facebook" ? "flex" : "hidden lg:flex"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/40 bg-blue-500/15 px-2.5 py-1 text-xs font-extrabold text-blue-200">
                      <Share2 className="h-3.5 w-3.5" />
                      Facebook Reels
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePlatform("facebook")}
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        platforms.includes("facebook")
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {platforms.includes("facebook") ? "Aktif" : "Nonaktif"}
                    </button>
                  </div>

                  <div className="rounded-xl border border-blue-400/20 bg-blue-950/25 p-2.5 text-[11px] leading-relaxed text-blue-100">
                    <strong className="text-blue-300">
                      Algoritma Facebook:
                    </strong>{" "}
                    {uploadPack.facebook.algorithmFitNote}
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-slate-300">
                      Caption Shareability Warga / Keluarga
                    </label>
                    <textarea
                      rows={3}
                      value={uploadPack.facebook.caption}
                      onChange={(e) =>
                        setUploadPack((prev) => ({
                          ...prev,
                          facebook: {
                            ...prev.facebook,
                            caption: e.target.value,
                          },
                        }))
                      }
                      placeholder="Narasi manfaat praktis rumah tangga agar di-share ke WA/FB..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs leading-relaxed text-white placeholder:text-slate-500 focus:border-blue-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-bold text-amber-200">
                      Pertanyaan Pemicu Diskusi Warga
                    </label>
                    <input
                      type="text"
                      value={uploadPack.facebook.shareTriggerQuestion}
                      onChange={(e) =>
                        setUploadPack((prev) => ({
                          ...prev,
                          facebook: {
                            ...prev.facebook,
                            shareTriggerQuestion: e.target.value,
                          },
                        }))
                      }
                      placeholder="Kalau di rumah Bapak/Ibu pernah mengalami..."
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-amber-100 placeholder:text-slate-500 focus:border-blue-400 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 flex items-center gap-1 text-[11px] font-bold text-slate-300">
                      <Hash className="h-3 w-3 text-blue-400" />
                      Hashtags Reels
                    </label>
                    <input
                      type="text"
                      value={fbHashtagsInput}
                      onChange={(e) => setFbHashtagsInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-800 bg-slate-950/90 px-3 py-2 text-xs text-blue-200 focus:border-blue-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* STEP 3: VIDEO FILE (.MP4) + SCHEDULE TIME */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
            {/* File MP4 Picker */}
            <div className="space-y-2 rounded-2xl border border-slate-800 bg-slate-950/75 p-3.5">
              <span className="block text-xs font-bold text-slate-200">
                3. Pilih File Video 9:16 (.mp4 &le; 50 MB) atau Video di Cloud
              </span>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-slate-900/60 px-3 py-3 text-center transition hover:border-sky-400/60">
                <FileVideo className="h-6 w-6 text-sky-400" />
                {selectedFile ? (
                  <div className="mt-1">
                    <p className="text-xs font-bold text-emerald-300">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Akan
                      diunggah langsung ke Supabase Cloud Storage
                    </p>
                  </div>
                ) : (
                  <div className="mt-1">
                    <p className="text-xs font-semibold text-slate-200">
                      Klik untuk pilih file{" "}
                      <span className="text-sky-300">.mp4</span> dari HP /
                      Laptop
                    </p>
                    <p className="text-[11px] text-slate-400">
                      Direct Cloud Upload (maks 50 MB gratis)
                    </p>
                  </div>
                )}
                <input
                  type="file"
                  accept="video/mp4,video/quicktime"
                  onChange={(e) => {
                    handleFileChange(e);
                    setSelectedCloudPath("");
                  }}
                  className="hidden"
                />
              </label>

              {uploadProgress !== null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold text-sky-300">
                    <span>Mengunggah MP4 ke Supabase Cloud...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-sky-400 transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              {cloudFiles.length > 0 && (
                <select
                  value={selectedCloudPath}
                  onChange={(e) => {
                    setSelectedCloudPath(e.target.value);
                    if (e.target.value) setSelectedFile(null);
                  }}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-emerald-200 focus:border-sky-400 focus:outline-none"
                >
                  <option value="">
                    -- Atau pilih video yang sudah ada di Cloud Storage ({cloudFiles.length}) --
                  </option>
                  {cloudFiles.map((f) => (
                    <option key={f.storagePath} value={f.storagePath}>
                      Cloud MP4: {f.name}
                    </option>
                  ))}
                </select>
              )}

              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="Opsional: URL MP4 eksternal"
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            {/* Schedule Time + Active Platform Toggles */}
            <div className="flex flex-col justify-between space-y-2.5 rounded-2xl border border-slate-800 bg-slate-950/75 p-3.5">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="queue-schedule-dt"
                    className="flex items-center gap-1.5 text-xs font-bold text-slate-200"
                  >
                    <CalendarClock className="h-4 w-4 text-emerald-400" />
                    4. Waktu Tayang Otomatis (WIB)
                  </label>

                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setScheduledFor(getDefaultPrimeTimeLocal(0, 18, 30))
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
                    >
                      Prime 18:30
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setScheduledFor(getDefaultPrimeTimeLocal(1, 12, 0))
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
                    >
                      Besok 12:00
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setScheduledFor(getDefaultPrimeTimeLocal(1, 18, 30))
                      }
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
                    >
                      Besok 18:30
                    </button>
                  </div>
                </div>

                <input
                  id="queue-schedule-dt"
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {PLATFORM_OPTIONS.map((opt) => {
                  const selected = platforms.includes(opt.id);
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => togglePlatform(opt.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
                        selected
                          ? opt.activeClass
                          : "border-slate-800 bg-slate-900 text-slate-400"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* STICKY FOOTER SUBMIT */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-300 transition hover:text-white"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              onClick={() => setPublishNowMode(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2.5 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/30 disabled:opacity-60"
            >
              <CloudUpload className="h-4 w-4 text-emerald-300" />
              Upload &amp; Eksekusi Sekarang
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              onClick={() => setPublishNowMode(false)}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FFE45E] px-5 py-2.5 text-xs font-black text-slate-950 shadow-lg transition hover:bg-amber-300 disabled:opacity-60 sm:text-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  {uploadProgress !== null
                    ? `Mengunggah MP4 (${uploadProgress}%)...`
                    : "Menyimpan Paket 3 Algoritma..."}
                </>
              ) : (
                <>
                  <CalendarClock className="h-4 w-4" />
                  Jadwalkan Otomatis (Cloud 24/7)
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
