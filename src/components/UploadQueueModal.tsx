"use client";

import React, { useEffect, useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  CloudUpload,
  FileVideo,
  Hash,
  Loader2,
  Share2,
  Sparkles,
  Tv,
  Video,
  X,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { PlatformId, VideoPostSummary } from "@/lib/types";

export interface QueuePrefill {
  title?: string;
  hookLine?: string;
  caption?: string;
}

interface UploadQueueModalProps {
  isOpen: boolean;
  onClose: () => void;
  onQueued: (video: VideoPostSummary, mode: "cloud" | "demo") => void;
  prefill?: QueuePrefill | null;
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
    label: "TikTok",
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

function getDefaultPrimeTimeLocal(daysOffset = 0, hour = 18, minute = 30): string {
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
  onQueued,
  prefill,
}: UploadQueueModalProps) {
  const [title, setTitle] = useState("");
  const [hookLine, setHookLine] = useState("KENAPA KITA HARUS ");
  const [caption, setCaption] = useState("");
  const [hashtags, setHashtags] = useState(
    "#kenapakitaharus #edukasiseharihari #sainsindonesia #shorts #fyp"
  );
  const [platforms, setPlatforms] = useState<PlatformId[]>([
    "tiktok",
    "youtube",
    "facebook",
  ]);
  const [scheduledFor, setScheduledFor] = useState(() =>
    getDefaultPrimeTimeLocal(0, 18, 30)
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && prefill) {
      if (prefill.title) setTitle(prefill.title);
      if (prefill.hookLine) setHookLine(prefill.hookLine.toUpperCase());
      if (prefill.caption) setCaption(prefill.caption);
    }
  }, [isOpen, prefill]);

  if (!isOpen) return null;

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg("Judul video wajib diisi terlebih dahulu.");
      return;
    }

    setIsSubmitting(true);

    let finalVideoUrl = videoUrl.trim();
    const fileLabel = selectedFile ? selectedFile.name : "cloud-render-9x16.mp4";

    try {
      // Optional direct upload to Supabase Storage if configured & file chosen
      if (isSupabaseConfigured && supabase && selectedFile && !finalVideoUrl) {
        const safeName = `${Date.now()}-${selectedFile.name.replace(
          /[^a-zA-Z0-9._-]/g,
          "_"
        )}`;
        const uploadRes = await supabase.storage
          .from("videos")
          .upload(`queue/${safeName}`, selectedFile, {
            cacheControl: "3600",
            upsert: false,
          });

        if (!uploadRes.error) {
          const pub = supabase.storage
            .from("videos")
            .getPublicUrl(`queue/${safeName}`);
          finalVideoUrl = pub.data.publicUrl;
        }
      }

      const parsedSchedule = new Date(scheduledFor);
      const isoSchedule = Number.isNaN(parsedSchedule.getTime())
        ? new Date().toISOString()
        : parsedSchedule.toISOString();

      const hashtagList = hashtags
        .split(/\s+/)
        .map((t) => t.trim())
        .filter(Boolean);

      const combinedCaption = [caption.trim(), hashtagList.join(" ")]
        .filter(Boolean)
        .join("\n\n");

      const storagePath =
        finalVideoUrl || `videos-queue/${Date.now()}-${fileLabel}`;

      const payload = {
        title: title.trim(),
        hookLine:
          hookLine.trim() ||
          `KENAPA KITA HARUS TAHU: ${title.trim().toUpperCase()}?`,
        caption: combinedCaption,
        hashtags: hashtagList,
        platforms,
        scheduledFor: isoSchedule,
        storagePath,
      };

      let savedMode: "cloud" | "demo" = "demo";
      let returnedVideo: VideoPostSummary | null = null;

      try {
        const res = await fetch("/api/queue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (res.ok) {
          const data = (await res.json()) as {
            isLiveSupabase?: boolean;
            mode?: "live" | "demo" | string;
            video?: VideoPostSummary;
          };
          if (data.isLiveSupabase || data.mode === "live") {
            savedMode = "cloud";
          }
          if (data.video) {
            returnedVideo = data.video;
          }
        }
      } catch {
        // Offline / demo fallback handled gracefully below
        savedMode = "demo";
      }

      const newSummary: VideoPostSummary = returnedVideo ?? {
        id: `vid-queue-${Date.now()}`,
        title: payload.title,
        hookLine: payload.hookLine,
        publishedAt: formatReadableSchedule(scheduledFor),
        status: "scheduled",
        scheduledFor: isoSchedule,
        metrics: {
          tiktok: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
          youtube: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
          facebook: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
        },
      };

      onQueued(newSummary, savedMode);
      setTitle("");
      setCaption("");
      setSelectedFile(null);
      setVideoUrl("");
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-queue-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-slate-700/80 bg-[#0F172A] shadow-2xl sm:rounded-3xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-400/15 text-[#FFE45E]">
              <CloudUpload className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="upload-queue-modal-title"
                className="text-base font-extrabold text-white sm:text-lg"
              >
                Jadwalkan Video ke Cloud 24/7
              </h2>
              <p className="text-xs text-slate-400">
                GitHub Actions akan mem-publish otomatis walau laptop mati total
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 transition hover:border-slate-600 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto px-5 py-4"
        >
          {errorMsg && (
            <div className="rounded-2xl border border-red-500/40 bg-red-500/15 px-4 py-2.5 text-xs font-semibold text-red-200">
              {errorMsg}
            </div>
          )}

          {/* File .mp4 Picker + Cloud URL Option */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-200">
              1. Pilih File Video Vertikal 9:16 (.mp4)
            </label>
            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-4 text-center transition hover:border-sky-400/60 hover:bg-slate-900/70">
              <FileVideo className="h-7 w-7 text-sky-400" />
              {selectedFile ? (
                <div className="mt-1.5">
                  <p className="text-xs font-bold text-emerald-300">
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Siap
                    masuk antrean Cloud
                  </p>
                </div>
              ) : (
                <div className="mt-1.5">
                  <p className="text-xs font-semibold text-slate-200">
                    Ketuk untuk pilih file <span className="text-sky-300">.mp4</span> dari HP / Laptop
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Atau tempel URL bucket publik di bawah jika sudah di-render di cloud
                  </p>
                </div>
              )}
              <input
                type="file"
                accept="video/mp4,video/quicktime"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>

            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Opsional: https://your-project.supabase.co/storage/v1/object/public/videos/..."
              className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />
          </div>

          {/* Target Platforms */}
          <div className="space-y-2">
            <span className="block text-xs font-bold text-slate-200">
              2. Target Distribusi Lintas Medsos
            </span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {PLATFORM_OPTIONS.map((opt) => {
                const selected = platforms.includes(opt.id);
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => togglePlatform(opt.id)}
                    className={`flex items-center justify-between rounded-2xl border p-3 text-left transition ${
                      selected
                        ? opt.activeClass
                        : "border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0" />
                      <div>
                        <div className="text-xs font-bold">{opt.label}</div>
                        <div className="text-[10px] opacity-80">{opt.sub}</div>
                      </div>
                    </div>
                    <CheckCircle2
                      className={`h-4 w-4 shrink-0 ${
                        selected ? "opacity-100" : "opacity-25"
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Title & Signature Hook Line */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="queue-video-title"
                className="mb-1 block text-xs font-bold text-slate-200"
              >
                3. Judul Video (SEO Shorts & Reels)
              </label>
              <input
                id="queue-video-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Kenapa Lubang Flyover Gak Bikin Banjir?"
                className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="queue-hook-line"
                className="mb-1 flex items-center gap-1 text-xs font-bold text-[#FFE45E]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Kalimat Frame-1 Hook Ciri Khas
              </label>
              <input
                id="queue-hook-line"
                type="text"
                value={hookLine}
                onChange={(e) => setHookLine(e.target.value)}
                placeholder="KENAPA KITA HARUS ..."
                className="w-full rounded-xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-bold text-amber-50 placeholder:text-amber-200/50 focus:border-[#FFE45E] focus:outline-none sm:text-sm"
              />
            </div>
          </div>

          {/* Caption & Hashtags */}
          <div className="space-y-3">
            <div>
              <label
                htmlFor="queue-caption"
                className="mb-1 block text-xs font-bold text-slate-200"
              >
                4. Caption & Pemicu Diskusi Komentar
              </label>
              <textarea
                id="queue-caption"
                rows={2}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Tulis ringkasan singkat + kalimat tanya di akhir agar penonton ikut berkomentar & share..."
                className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="queue-hashtags"
                className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-200"
              >
                <Hash className="h-3.5 w-3.5 text-sky-400" />
                Hashtags
              </label>
              <input
                id="queue-hashtags"
                type="text"
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950/80 px-3.5 py-2 text-xs text-sky-200 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Scheduled Datetime + Quick Presets */}
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="queue-schedule-dt"
                className="flex items-center gap-1.5 text-xs font-bold text-slate-200"
              >
                <CalendarClock className="h-4 w-4 text-emerald-400" />
                5. Waktu Tayang Otomatis (WIB)
              </label>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setScheduledFor(getDefaultPrimeTimeLocal(0, 18, 30))
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
                >
                  Prime 18:30 WIB
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setScheduledFor(getDefaultPrimeTimeLocal(1, 12, 0))
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
                >
                  Besok 12:00 WIB
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setScheduledFor(getDefaultPrimeTimeLocal(1, 18, 30))
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-500 hover:text-white"
                >
                  Besok 18:30 WIB
                </button>
              </div>
            </div>

            <input
              id="queue-schedule-dt"
              type="datetime-local"
              value={scheduledFor}
              onChange={(e) => setScheduledFor(e.target.value)}
              className="mt-2.5 w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none sm:text-sm"
            />
          </div>

          {/* Sticky Modal Submit Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-800 pt-3">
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
              className="inline-flex items-center gap-2 rounded-xl bg-[#FFE45E] px-5 py-2.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-60 sm:text-sm"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan ke Antrean...
                </>
              ) : (
                <>
                  <CloudUpload className="h-4 w-4" />
                  Masukkan ke Cloud Queue
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
