"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Brain,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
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

const WIZARD_STEPS = [
  {
    id: 1,
    title: "Topik & Hook",
    description:
      "Tentukan topik utama dan kalimat pembuka yang memancing rasa penasaran.",
  },
  {
    id: 2,
    title: "Konten 3 Platform",
    description:
      "Rapikan caption, hashtag, dan kata kunci tiap platform. Pindah tab tanpa kehilangan isian.",
  },
  {
    id: 3,
    title: "File & Jadwal",
    description:
      "Pilih sumber video, atur waktu tayang, dan tentukan mode publish.",
  },
  {
    id: 4,
    title: "Review & Kirim",
    description:
      "Periksa ringkasan sekali lagi sebelum video masuk ke antrean Cloud.",
  },
] as const;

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
  const [activeStep, setActiveStep] = useState(1);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  const showStepError = (message: string) => {
    setErrorMsg(message);
    scrollBodyRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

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
    setActiveStep(1);
    setErrorMsg(null);
    setScheduledFor((prev) => {
      const parsed = new Date(prev);
      if (!prev || Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        return getDefaultPrimeTimeLocal(0, 18, 30);
      }
      return prev;
    });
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
      xhr.setRequestHeader("x-upsert", "true");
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
          let detail = "";
          try {
            const parsed = JSON.parse(xhr.responseText) as {
              message?: string;
              error?: string;
            };
            detail = parsed.message || parsed.error || "";
          } catch {
            detail = (xhr.responseText || "").trim().slice(0, 180);
          }
          reject(
            new Error(
              `Gagal unggah file MP4 ke Cloud Storage (HTTP ${xhr.status})${
                detail ? `: ${detail}` : ""
              }. Pastikan ukuran file <= 50 MB.`
            )
          );
        }
      };
      xhr.onerror = () =>
        reject(new Error("Koneksi terputus saat mengunggah file MP4."));
      xhr.send(file);
    });

  const validateStep = (step: number): string | null => {
    if (step === 1 && !title.trim()) {
      return "Judul / topik utama video wajib diisi sebelum lanjut ke langkah berikutnya.";
    }

    if (step === 3) {
      if (selectedFile && selectedFile.size > 50 * 1024 * 1024) {
        return `Ukuran file ${(selectedFile.size / (1024 * 1024)).toFixed(
          1
        )} MB melebihi batas gratis Supabase Storage (50 MB). Kompres sedikit ke <= 49 MB atau pilih video yang sudah ada di Cloud.`;
      }

      if (!publishNowMode) {
        const parsedSchedule = new Date(scheduledFor);
        if (!scheduledFor.trim() || Number.isNaN(parsedSchedule.getTime())) {
          return "Waktu tayang wajib diisi dengan tanggal dan jam yang valid.";
        }
        if (parsedSchedule.getTime() < Date.now()) {
          return "Jadwal tayang sudah lewat. Pilih waktu setelah sekarang atau aktifkan Publish sekarang.";
        }
      }
    }

    return null;
  };

  const goToStep = (nextStep: number) => {
    if (nextStep === activeStep) return;

    if (nextStep > activeStep) {
      for (let step = activeStep; step < nextStep; step += 1) {
        const stepError = validateStep(step);
        if (stepError) {
          showStepError(stepError);
          setActiveStep(step);
          return;
        }
      }
    }

    setErrorMsg(null);
    setActiveStep(nextStep);
  };

  const handleNextStep = (e?: React.MouseEvent<HTMLButtonElement>) => {
    e?.preventDefault();
    const stepError = validateStep(activeStep);
    if (stepError) {
      showStepError(stepError);
      return;
    }
    setErrorMsg(null);
    setActiveStep((prev) => Math.min(prev + 1, WIZARD_STEPS.length));
  };

  const handlePreviousStep = () => {
    setErrorMsg(null);
    setActiveStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      showStepError("Judul / topik utama video wajib diisi terlebih dahulu.");
      setActiveStep(1);
      return;
    }

    if (selectedFile && selectedFile.size > 50 * 1024 * 1024) {
      showStepError(
        `Ukuran file ${(selectedFile.size / (1024 * 1024)).toFixed(
          1
        )} MB melebihi batas gratis Supabase Storage (50 MB). Kompres sedikit ke <= 49 MB atau pilih video yang sudah ada di Cloud.`
      );
      setActiveStep(3);
      return;
    }

    if (!publishNowMode) {
      const parsedSchedule = new Date(scheduledFor);
      if (!scheduledFor.trim() || Number.isNaN(parsedSchedule.getTime())) {
        showStepError(
          "Waktu tayang wajib diisi dengan tanggal dan jam yang valid."
        );
        setActiveStep(3);
        return;
      }
      if (parsedSchedule.getTime() < Date.now()) {
        showStepError(
          "Jadwal tayang sudah lewat. Pilih waktu setelah sekarang atau aktifkan Publish sekarang."
        );
        setActiveStep(3);
        return;
      }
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
          body: JSON.stringify({
            fileName: selectedFile.name,
            fileSize: selectedFile.size,
          }),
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
      showStepError(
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
  const selectedFileSizeMb = selectedFile
    ? selectedFile.size / (1024 * 1024)
    : 0;
  const isSelectedFileTooLarge = selectedFileSizeMb > 50;
  const parsedSchedulePreview = new Date(scheduledFor);
  const isScheduleValid =
    scheduledFor.trim().length > 0 &&
    !Number.isNaN(parsedSchedulePreview.getTime());
  const isScheduleInPast =
    isScheduleValid && parsedSchedulePreview.getTime() < Date.now();
  const selectedCloudFileName =
    cloudFiles.find((file) => file.storagePath === selectedCloudPath)?.name ??
    "";
  const reviewFileLabel = selectedFile
    ? `${selectedFile.name} • ${selectedFileSizeMb.toFixed(2)} MB`
    : selectedCloudPath
      ? `Cloud: ${selectedCloudFileName || selectedCloudPath}`
      : videoUrl.trim()
        ? `URL eksternal: ${videoUrl.trim()}`
        : "Belum ada file dipilih. Sistem memakai path cloud default saat dikirim.";
  const reviewScheduleLabel = publishNowMode
    ? "Diproses sekarang setelah masuk antrean"
    : isScheduleValid
      ? formatReadableSchedule(scheduledFor)
      : "Jadwal belum valid";
  const currentStepMeta = WIZARD_STEPS[activeStep - 1];

  const handleFormSubmit = (e: React.FormEvent) => {
    if (activeStep < WIZARD_STEPS.length) {
      e.preventDefault();
      handleNextStep();
      return;
    }
    void handleSubmit(e);
  };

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
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 px-5 py-4">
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
                Alur 4 langkah: topik, konten 3 platform, file &amp; jadwal,
                lalu review sebelum masuk antrean Cloud 24/7.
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

        <form
          onSubmit={handleFormSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          {/* WIZARD STEPPER */}
          <div className="shrink-0 border-b border-slate-800 bg-[#0B1120] px-3 py-3 sm:px-6">
            <div className="relative">
              <div className="absolute left-[12.5%] right-[12.5%] top-4 h-px bg-slate-800">
                <div
                  className="h-full bg-amber-400/70 transition-all duration-300"
                  style={{
                    width: `${
                      ((activeStep - 1) / (WIZARD_STEPS.length - 1)) * 100
                    }%`,
                  }}
                />
              </div>
              <ol className="relative grid grid-cols-4 gap-1">
                {WIZARD_STEPS.map((step) => {
                  const isActive = activeStep === step.id;
                  const isDone = activeStep > step.id;
                  const canGoBack = step.id < activeStep;
                  return (
                    <li key={step.id} className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => canGoBack && goToStep(step.id)}
                        disabled={!canGoBack}
                        aria-current={isActive ? "step" : undefined}
                        aria-label={`Langkah ${step.id}: ${step.title}${
                          isDone ? " (selesai)" : isActive ? " (aktif)" : ""
                        }`}
                        className={`flex w-full flex-col items-center gap-1 ${
                          canGoBack ? "cursor-pointer" : "cursor-default"
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 items-center justify-center rounded-full border text-xs font-extrabold transition ${
                            isDone
                              ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-300"
                              : isActive
                                ? "border-amber-300 bg-[#FFE45E] text-slate-950 ring-4 ring-amber-300/15"
                                : "border-slate-700 bg-slate-900 text-slate-500"
                          }`}
                        >
                          {isDone ? <Check className="h-4 w-4" /> : step.id}
                        </span>
                        <span
                          className={`w-full px-0.5 text-center text-[10px] font-extrabold leading-tight sm:text-xs ${
                            isActive
                              ? "text-white"
                              : isDone
                                ? "text-emerald-300"
                                : "text-slate-500"
                          }`}
                        >
                          {step.title}
                        </span>
                        <span
                          className={`text-[9px] font-bold uppercase tracking-wide sm:text-[10px] ${
                            isActive
                              ? "text-amber-300"
                              : isDone
                                ? "text-emerald-400/80"
                                : "text-slate-600"
                          }`}
                        >
                          {isActive
                            ? "Aktif"
                            : isDone
                              ? "Selesai"
                              : "Berikutnya"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* SCROLLABLE STEP BODY */}
          <div
            ref={scrollBodyRef}
            className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6"
          >
            {isBehaviorConnected && (
              <div className="mb-3 flex items-start gap-2.5 rounded-2xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-3 text-xs font-semibold leading-relaxed text-emerald-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                <span>
                  Terhubung otomatis dari laporan Agen Human Behavior — Caption,
                  Judul &amp; Hashtag sudah disesuaikan untuk algoritma TikTok,
                  YouTube Shorts, dan Facebook Reels.
                </span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="mb-3 rounded-2xl border border-red-500/40 bg-red-500/15 px-4 py-2.5 text-xs font-semibold leading-relaxed text-red-200"
              >
                {errorMsg}
              </div>
            )}

            <div className="mb-3">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-500">
                Langkah {activeStep} dari {WIZARD_STEPS.length}
              </p>
              <h3 className="mt-1 text-sm font-extrabold text-white sm:text-base">
                {currentStepMeta.title}
              </h3>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400 sm:text-xs">
                {currentStepMeta.description}
              </p>
            </div>

            {/* STEP 1: TOPIK & HOOK */}
            {activeStep === 1 && (
              <div className="space-y-3.5">
                {availablePackages.length > 0 && (
                  <div className="rounded-2xl border border-violet-400/30 bg-violet-950/20 p-3.5">
                    <label
                      htmlFor="upload-behavior-select"
                      className="mb-1.5 flex items-center gap-1.5 text-xs font-extrabold text-violet-200"
                    >
                      <Brain className="h-4 w-4 text-violet-300" />
                      Pilih dari Saran Tema Behavior Lab (Isi Otomatis Naskah +
                      3 Algoritma)
                    </label>
                    <select
                      id="upload-behavior-select"
                      value={selectedPackageId}
                      onChange={(e) =>
                        handleSelectPackageDropdown(e.target.value)
                      }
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

                <div className="space-y-3.5 rounded-3xl border border-slate-800 bg-[#111A2E] p-4 sm:p-5">
                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                    <div className="lg:col-span-7">
                      <label
                        htmlFor="queue-video-title"
                        className="mb-1 block text-xs font-bold text-slate-200"
                      >
                        Topik / Judul Utama Video
                      </label>
                      <input
                        id="queue-video-title"
                        type="text"
                        aria-required="true"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="Misal: Cara Kerja Drainase AC Biar Gak Mampet Lendir"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-xs font-semibold text-white placeholder:text-slate-400 focus:border-sky-400 focus:outline-none sm:text-sm"
                      />
                      <p className="mt-1 text-[11px] text-slate-500">
                        Wajib diisi. Topik singkat juga cukup, nanti Agen
                        Behavior yang meracik detailnya.
                      </p>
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

                  <div className="flex flex-col justify-between gap-2.5 rounded-2xl border border-amber-400/30 bg-slate-950/75 p-3 sm:flex-row sm:items-center">
                    <p className="text-[11px] leading-relaxed text-slate-300 sm:text-xs">
                      Baru selesai render video (misal <em>Drainase AC</em>)?
                      Klik tombol ini agar{" "}
                      <strong className="text-violet-300">Agen Behavior</strong>{" "}
                      meracikkan caption, judul &amp; hashtag berbeda untuk 3
                      medsos:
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
                          Tarik Otomatis Caption &amp; Hashtag dari Agen Behavior
                          (3 Algoritma)
                        </>
                      )}
                    </button>
                  </div>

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
                        rows={4}
                        value={scriptText}
                        onChange={(e) => setScriptText(e.target.value)}
                        placeholder="Naskah voiceover lengkap dari Agen Behavior akan tersimpan bersama jadwal video..."
                        className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3.5 py-2.5 text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-violet-400 focus:outline-none"
                      />
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* STEP 2: KONTEN 3 PLATFORM */}
            {activeStep === 2 && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-800 bg-slate-950 p-1">
                  {PLATFORM_OPTIONS.map((option) => {
                    const Icon = option.icon;
                    const isActiveTab = mobilePlatformTab === option.id;
                    const isEnabled = platforms.includes(option.id);
                    const activeTabClass =
                      option.id === "tiktok"
                        ? "border-sky-400/50 bg-sky-400/15 text-sky-100"
                        : option.id === "youtube"
                          ? "border-red-400/50 bg-red-500/15 text-red-100"
                          : "border-blue-400/50 bg-blue-500/15 text-blue-100";
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setMobilePlatformTab(option.id)}
                        aria-pressed={isActiveTab}
                        className={`flex min-w-0 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-extrabold transition sm:text-xs ${
                          isActiveTab
                            ? activeTabClass
                            : "border-transparent text-slate-400 hover:bg-slate-900 hover:text-white"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">
                          {option.id === "tiktok"
                            ? "TikTok"
                            : option.id === "youtube"
                              ? "YouTube"
                              : "Facebook"}
                        </span>
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            isEnabled ? "bg-emerald-400" : "bg-slate-600"
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
                <p className="text-[11px] leading-relaxed text-slate-500">
                  Titik hijau menandakan platform ikut dikirim. Semua isian
                  tersimpan saat kamu berpindah tab.
                </p>

                {/* CARD A: TIKTOK */}
                {mobilePlatformTab === "tiktok" && (
                  <div className="rounded-3xl border border-sky-400/35 bg-[#111A2E] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-400/15 px-2.5 py-1 text-xs font-extrabold text-sky-200">
                        <Video className="h-3.5 w-3.5" />
                        TikTok (@kenapahrs)
                      </span>
                      <button
                        type="button"
                        aria-pressed={platforms.includes("tiktok")}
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

                    <div className="mt-3.5 space-y-3">
                      <div className="rounded-xl border border-sky-400/20 bg-sky-950/25 p-2.5 text-[11px] leading-relaxed text-sky-100">
                        <strong className="text-sky-300">
                          Algoritma TikTok:
                        </strong>{" "}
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
                              tiktok: {
                                ...prev.tiktok,
                                caption: e.target.value,
                              },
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
                )}

                {/* CARD B: YOUTUBE SHORTS */}
                {mobilePlatformTab === "youtube" && (
                  <div className="rounded-3xl border border-red-400/35 bg-[#111A2E] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/15 px-2.5 py-1 text-xs font-extrabold text-red-200">
                        <Tv className="h-3.5 w-3.5" />
                        YouTube Shorts
                      </span>
                      <button
                        type="button"
                        aria-pressed={platforms.includes("youtube")}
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

                    <div className="mt-3.5 space-y-3">
                      <div className="rounded-xl border border-red-400/20 bg-red-950/20 p-2.5 text-[11px] leading-relaxed text-red-100">
                        <strong className="text-red-300">
                          Algoritma YouTube:
                        </strong>{" "}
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
                              youtube: {
                                ...prev.youtube,
                                title: e.target.value,
                              },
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
                )}

                {/* CARD C: FACEBOOK REELS */}
                {mobilePlatformTab === "facebook" && (
                  <div className="rounded-3xl border border-blue-400/35 bg-[#111A2E] p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-400/40 bg-blue-500/15 px-2.5 py-1 text-xs font-extrabold text-blue-200">
                        <Share2 className="h-3.5 w-3.5" />
                        Facebook Reels
                      </span>
                      <button
                        type="button"
                        aria-pressed={platforms.includes("facebook")}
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

                    <div className="mt-3.5 space-y-3">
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
                )}
              </div>
            )}

            {/* STEP 3: FILE & JADWAL */}
            {activeStep === 3 && (
              <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                <div className="space-y-2.5 rounded-3xl border border-slate-800 bg-[#111A2E] p-4 sm:p-5">
                  <span className="block text-xs font-bold text-slate-200">
                    File Video 9:16 (.mp4 maks 50 MB)
                  </span>
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 px-3 py-4 text-center transition hover:border-sky-400/60">
                    <FileVideo className="h-7 w-7 text-sky-400" />
                    {selectedFile ? (
                      <div className="mt-1.5">
                        <p className="break-all text-xs font-bold text-emerald-300">
                          {selectedFile.name}
                        </p>
                        <p
                          className={`text-[11px] ${
                            isSelectedFileTooLarge
                              ? "text-red-300"
                              : "text-slate-400"
                          }`}
                        >
                          {selectedFileSizeMb.toFixed(2)} MB •{" "}
                          {isSelectedFileTooLarge
                            ? "Melebihi batas 50 MB"
                            : "Siap diunggah langsung ke Supabase Cloud Storage"}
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

                  {isSelectedFileTooLarge && (
                    <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] font-semibold leading-relaxed text-red-200">
                      Ukuran file melebihi 50 MB. Kompres ke maksimal 49 MB atau
                      pilih video yang sudah ada di Cloud.
                    </p>
                  )}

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
                        -- Atau pilih video yang sudah ada di Cloud Storage (
                        {cloudFiles.length}) --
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
                  <p className="text-[11px] leading-relaxed text-slate-500">
                    Boleh kosong jika video sudah ada di Cloud. Sistem memakai
                    path default saat dikirim.
                  </p>
                </div>

                <div className="flex flex-col gap-3 rounded-3xl border border-slate-800 bg-[#111A2E] p-4 sm:p-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="queue-schedule-dt"
                        className="flex items-center gap-1.5 text-xs font-bold text-slate-200"
                      >
                        <CalendarClock className="h-4 w-4 text-emerald-400" />
                        Waktu Tayang Otomatis (WIB)
                      </label>

                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          disabled={publishNowMode}
                          onClick={() =>
                            setScheduledFor(
                              getDefaultPrimeTimeLocal(0, 18, 30)
                            )
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Prime 18:30
                        </button>
                        <button
                          type="button"
                          disabled={publishNowMode}
                          onClick={() =>
                            setScheduledFor(getDefaultPrimeTimeLocal(1, 12, 0))
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Besok 12:00
                        </button>
                        <button
                          type="button"
                          disabled={publishNowMode}
                          onClick={() =>
                            setScheduledFor(
                              getDefaultPrimeTimeLocal(1, 18, 30)
                            )
                          }
                          className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-semibold text-slate-300 transition hover:border-slate-500 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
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
                      disabled={publishNowMode}
                      className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none disabled:cursor-not-allowed disabled:opacity-45 sm:text-sm"
                    />
                    {!publishNowMode && isScheduleInPast && (
                      <p className="mt-1 text-[11px] font-semibold text-red-300">
                        Jadwal sudah lewat. Pilih waktu setelah sekarang.
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={publishNowMode}
                    onClick={() => setPublishNowMode((prev) => !prev)}
                    className={`flex items-center justify-between gap-3 rounded-2xl border px-3 py-2.5 text-left transition ${
                      publishNowMode
                        ? "border-emerald-400/50 bg-emerald-500/15"
                        : "border-slate-700 bg-slate-950/70 hover:border-slate-500"
                    }`}
                  >
                    <span className="min-w-0">
                      <span
                        className={`block text-xs font-extrabold ${
                          publishNowMode
                            ? "text-emerald-200"
                            : "text-slate-200"
                        }`}
                      >
                        Publish sekarang
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-slate-400">
                        {publishNowMode
                          ? "Jadwal diabaikan. Video langsung diproses ke API platform setelah masuk antrean."
                          : "Nonaktif. Video mengikuti waktu tayang otomatis di atas."}
                      </span>
                    </span>
                    <span
                      className={`relative h-6 w-11 shrink-0 rounded-full transition ${
                        publishNowMode ? "bg-emerald-400" : "bg-slate-700"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                          publishNowMode ? "left-[22px]" : "left-0.5"
                        }`}
                      />
                    </span>
                  </button>

                  <div>
                    <p className="text-[11px] font-bold text-slate-300">
                      Platform tujuan
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {PLATFORM_OPTIONS.map((opt) => {
                        const selected = platforms.includes(opt.id);
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            aria-pressed={selected}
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
                    <p className="mt-1 text-[11px] text-slate-500">
                      Minimal satu platform harus tetap aktif.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* STEP 4: REVIEW & KIRIM */}
            {activeStep === 4 && (
              <div className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
                  <div className="rounded-3xl border border-slate-800 bg-[#111A2E] p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-500">
                        Topik &amp; Hook
                      </p>
                      <button
                        type="button"
                        onClick={() => goToStep(1)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 transition hover:text-white"
                      >
                        Ubah
                      </button>
                    </div>
                    <p className="mt-2 break-words text-sm font-extrabold leading-snug text-white">
                      {title.trim() || "Judul belum diisi"}
                    </p>
                    <p className="mt-1.5 break-words text-xs leading-relaxed text-amber-100/90">
                      {hookLine.trim() ||
                        "Hook akan diisi otomatis saat dikirim."}
                    </p>
                    <p className="mt-2 text-[11px] text-slate-500">
                      {scriptText.trim()
                        ? "Naskah voiceover tersimpan bersama video."
                        : "Tanpa naskah voiceover tambahan."}
                    </p>
                  </div>

                  <div className="rounded-3xl border border-slate-800 bg-[#111A2E] p-4 sm:p-5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-slate-500">
                        File &amp; Jadwal
                      </p>
                      <button
                        type="button"
                        onClick={() => goToStep(3)}
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 transition hover:text-white"
                      >
                        Ubah
                      </button>
                    </div>
                    <p className="mt-2 break-all text-xs font-bold leading-relaxed text-white">
                      {reviewFileLabel}
                    </p>
                    <p
                      className={`mt-1.5 text-xs font-semibold ${
                        publishNowMode
                          ? "text-emerald-300"
                          : isScheduleValid && !isScheduleInPast
                            ? "text-sky-200"
                            : "text-red-300"
                      }`}
                    >
                      {reviewScheduleLabel}
                    </p>
                    <div className="mt-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3 py-2">
                      <p className="text-[11px] font-bold text-slate-300">
                        Mode pengiriman
                      </p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                        {publishNowMode
                          ? "Publish sekarang: antrean langsung dieksekusi."
                          : "Terjadwal: antrean menunggu waktu tayang."}{" "}
                        Status live/demo ditentukan konfigurasi Supabase di
                        server.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border border-slate-800 bg-[#111A2E] p-4 sm:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                      <ClipboardCheck className="h-4 w-4 text-[#FFE45E]" />
                      Ringkasan Metadata 3 Platform
                    </h4>
                    <button
                      type="button"
                      onClick={() => goToStep(2)}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-slate-300 transition hover:text-white"
                    >
                      Ubah
                    </button>
                  </div>

                  <div className="mt-3 grid grid-cols-1 gap-2.5 lg:grid-cols-3">
                    <div className="rounded-2xl border border-sky-400/25 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-sky-200">
                          <Video className="h-3.5 w-3.5" />
                          TikTok
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                            platforms.includes("tiktok")
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {platforms.includes("tiktok") ? "Aktif" : "Nonaktif"}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-3 text-[11px] leading-relaxed text-slate-300">
                        {uploadPack.tiktok.caption.trim() ||
                          "Caption otomatis dari hook saat dikirim."}
                      </p>
                      <p className="mt-1.5 line-clamp-1 text-[10px] text-sky-300">
                        {ttHashtagsInput.trim() || "Tanpa hashtag"}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[10px] text-slate-500">
                        {ttKeywordsInput.trim() || "Tanpa keyword"}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-red-400/25 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-red-200">
                          <Tv className="h-3.5 w-3.5" />
                          YouTube Shorts
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                            platforms.includes("youtube")
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {platforms.includes("youtube")
                            ? "Aktif"
                            : "Nonaktif"}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-2 text-[11px] font-bold leading-relaxed text-slate-200">
                        {uploadPack.youtube.title.trim() ||
                          "Judul mengikuti topik utama."}
                      </p>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                        {uploadPack.youtube.description.trim() ||
                          "Deskripsi otomatis dari hook saat dikirim."}
                      </p>
                      <p className="mt-1.5 line-clamp-1 text-[10px] text-red-300">
                        {ytHashtagsInput.trim() || "Tanpa hashtag"}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-blue-400/25 bg-slate-950/60 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-blue-200">
                          <Share2 className="h-3.5 w-3.5" />
                          Facebook Reels
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${
                            platforms.includes("facebook")
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-slate-800 text-slate-400"
                          }`}
                        >
                          {platforms.includes("facebook")
                            ? "Aktif"
                            : "Nonaktif"}
                        </span>
                      </div>
                      <p className="mt-2 line-clamp-3 text-[11px] leading-relaxed text-slate-300">
                        {uploadPack.facebook.caption.trim() ||
                          "Caption otomatis dari topik saat dikirim."}
                      </p>
                      <p className="mt-1.5 line-clamp-1 text-[10px] text-amber-200/80">
                        {uploadPack.facebook.shareTriggerQuestion.trim() ||
                          "Pertanyaan diskusi otomatis."}
                      </p>
                      <p className="mt-0.5 line-clamp-1 text-[10px] text-blue-300">
                        {fbHashtagsInput.trim() || "Tanpa hashtag"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3">
                  <p className="text-[11px] font-semibold leading-relaxed text-emerald-100">
                    Dengan menekan tombol kirim, video masuk ke antrean Cloud
                    dan diproses sesuai mode di atas. Kamu masih bisa menutup
                    modal sebelum menekan kirim.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* STICKY FOOTER */}
          <div className="shrink-0 border-t border-slate-800 bg-[#0B1120] px-4 py-3 sm:px-6">
            {uploadProgress !== null && (
              <div className="mb-2.5 space-y-1">
                <div className="flex justify-between text-[11px] font-bold text-sky-300">
                  <span>Mengunggah MP4 ke Supabase Cloud...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-sky-400 transition-all"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="button"
                onClick={activeStep === 1 ? onClose : handlePreviousStep}
                disabled={isSubmitting}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-300 transition hover:text-white disabled:opacity-50 sm:w-auto"
              >
                {activeStep === 1 ? (
                  "Batal"
                ) : (
                  <>
                    <ChevronLeft className="h-4 w-4" />
                    Kembali
                  </>
                )}
              </button>

              <div className="flex w-full items-center gap-2 sm:w-auto">
                <span className="hidden text-[11px] font-semibold text-slate-500 sm:inline">
                  Langkah {activeStep} dari {WIZARD_STEPS.length}
                </span>

                {activeStep < WIZARD_STEPS.length ? (
                  <button
                    key="wizard-next-step"
                    type="button"
                    onClick={handleNextStep}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#FFE45E] px-5 py-2.5 text-xs font-black text-slate-950 shadow-lg transition hover:bg-amber-300 sm:flex-none sm:text-sm"
                  >
                    Lanjut
                    <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    key="wizard-submit"
                    type="submit"
                    disabled={isSubmitting}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FFE45E] px-4 py-2.5 text-xs font-black text-slate-950 shadow-lg transition hover:bg-amber-300 disabled:opacity-60 sm:flex-none sm:text-sm"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {uploadProgress !== null
                          ? `Mengunggah MP4 (${uploadProgress}%)...`
                          : "Menyimpan Paket 3 Algoritma..."}
                      </>
                    ) : publishNowMode ? (
                      <>
                        <CloudUpload className="h-4 w-4" />
                        Upload &amp; Eksekusi Sekarang
                      </>
                    ) : (
                      <>
                        <CalendarClock className="h-4 w-4" />
                        Masukkan ke Cloud Queue
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
