"use client";
// Template oleh Maliki Saputra (@malikisaputra) — https://malikisaputra.biz.id
// Diintegrasikan untuk Kantor AI 3 Medsos HQ + Human Behavior Lab + Cloud Scheduler 24/7 (Mahi Studio)

import "../kantor3d/kantor3d.css";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { flushSync } from "react-dom";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  BookOpenCheck,
  Brain,
  Building2,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Cloud,
  CloudUpload,
  Cpu,
  Database,
  ExternalLink,
  Eye,
  FastForward,
  Heart,
  MessageCircle,
  MessageSquareText,
  Moon,
  Move,
  Palette,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  Sun,
  SunMoon,
  Tv,
  Users,
  Video,
  Workflow,
  X,
} from "lucide-react";

import BehaviorLabPanel from "@/components/BehaviorLabPanel";
import ChiefWorkflowModal from "@/components/ChiefWorkflowModal";
import CommentsReplyModal from "@/components/CommentsReplyModal";
import { TelegramAutomationModal } from "@/components/TelegramAutomationModal";
import UploadQueueModal from "@/components/UploadQueueModal";
import {
  DEFAULT_LAPORAN,
  GAYA,
  KANTOR,
  RUANGAN,
  TAMPIL_PEMILIH_GAYA,
  type Laporan,
} from "../kantor3d/config";
import {
  DAFTAR_GAYA,
  KUNCI_SIMPAN,
  cariGaya,
  gayaAwal,
  type GayaId,
} from "../kantor3d/gaya/daftar";
import {
  IDLE_LABEL,
  idleAt,
  isNight,
  isoDay,
  lapseAt,
  missionBoard,
  officeDesks,
  params as readParams,
  type DeskState,
  type IdleSpot,
} from "../kantor3d/office";
import { isSupabaseConfigured, SEED_DASHBOARD_DATA } from "@/lib/supabase";
import type {
  AgentDesk,
  DashboardPayload,
  PlatformId,
  ThemeScriptPackage,
  VideoPostSummary,
} from "@/lib/types";
import type {
  ScreenMetric,
  WallScreenData,
} from "../kantor3d/OfficeScene";

const OfficeScene = dynamic(() => import("../kantor3d/OfficeScene"), {
  ssr: false,
  loading: () => <div className="ko-loading">Menyiapkan kantor 3D…</div>,
});

const HARI = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
] as const;

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
] as const;

type LightMode = "auto" | "siang" | "malam";
type DrawerKind = "stats" | "lab" | null;
type DockSectionId = "kantor" | "distribusi" | "lab" | "otomasi";

// One source of truth for every full-screen overlay. Only one can be active at
// a time, so Escape always closes the visible top layer and modals can never
// stack on top of each other with an ambiguous DOM order.
type OverlayState =
  | { kind: "agent"; agentKey: string }
  | { kind: "stats" }
  | { kind: "lab" }
  | { kind: "upload" }
  | { kind: "comments" }
  | { kind: "chief" }
  | { kind: "telegram" }
  | { kind: "setup" }
  | null;
type OverlayKind = NonNullable<OverlayState>["kind"];

const DOCK_SECTION_STYLE: Record<
  DockSectionId,
  {
    activeTab: string;
    tabIcon: string;
    tile: string;
    badge: string;
    rowIcon: string;
  }
> = {
  kantor: {
    activeTab: "border-amber-300/60 bg-amber-300 text-slate-950 shadow-lg shadow-amber-400/20",
    tabIcon: "text-amber-300",
    tile: "border-amber-400/35 bg-amber-400/15 text-amber-300",
    badge: "border-amber-400/30 bg-amber-400/10 text-amber-200",
    rowIcon: "text-amber-300",
  },
  distribusi: {
    activeTab: "border-sky-300/60 bg-sky-300 text-slate-950 shadow-lg shadow-sky-400/20",
    tabIcon: "text-sky-300",
    tile: "border-sky-400/35 bg-sky-400/15 text-sky-300",
    badge: "border-sky-400/30 bg-sky-400/10 text-sky-200",
    rowIcon: "text-sky-300",
  },
  lab: {
    activeTab: "border-violet-300/60 bg-violet-300 text-slate-950 shadow-lg shadow-violet-400/20",
    tabIcon: "text-violet-300",
    tile: "border-violet-400/35 bg-violet-400/15 text-violet-300",
    badge: "border-violet-400/30 bg-violet-400/10 text-violet-200",
    rowIcon: "text-violet-300",
  },
  otomasi: {
    activeTab: "border-emerald-300/60 bg-emerald-300 text-slate-950 shadow-lg shadow-emerald-400/20",
    tabIcon: "text-emerald-300",
    tile: "border-emerald-400/35 bg-emerald-400/15 text-emerald-300",
    badge: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
    rowIcon: "text-emerald-300",
  },
};

type DockSectionStyle = (typeof DOCK_SECTION_STYLE)[DockSectionId];

const PLATFORM_STYLE: Record<
  PlatformId,
  {
    name: string;
    accentText: string;
    badgeClass: string;
    barClass: string;
    icon: typeof Video;
  }
> = {
  tiktok: {
    name: "TikTok",
    accentText: "text-sky-300",
    badgeClass: "border-sky-400/35 bg-sky-400/15 text-sky-200",
    barClass: "bg-sky-400",
    icon: Video,
  },
  youtube: {
    name: "YouTube Shorts",
    accentText: "text-red-300",
    badgeClass: "border-red-400/35 bg-red-500/15 text-red-200",
    barClass: "bg-red-400",
    icon: Tv,
  },
  facebook: {
    name: "Facebook Reels",
    accentText: "text-blue-300",
    badgeClass: "border-blue-400/35 bg-blue-500/15 text-blue-200",
    barClass: "bg-blue-400",
    icon: Share2,
  },
};

function getWibParts(date: Date) {
  try {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
    const parts = fmt.formatToParts(date);
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? "";
    const hour = get("hour").padStart(2, "0");
    const minute = get("minute").padStart(2, "0");
    const year = Number(get("year")) || date.getFullYear();
    const monthIdx = (Number(get("month")) || date.getMonth() + 1) - 1;
    const dayNum = Number(get("day")) || date.getDate();
    const wkMap: Record<string, number> = {
      Sun: 0,
      Mon: 1,
      Tue: 2,
      Wed: 3,
      Thu: 4,
      Fri: 5,
      Sat: 6,
    };
    const dayOfWeek = wkMap[get("weekday")] ?? date.getDay();
    return {
      hm: `${hour}:${minute}`,
      dayOfWeek,
      dayNum,
      monthIdx,
      year,
    };
  } catch {
    return {
      hm: `${String(date.getHours()).padStart(2, "0")}:${String(
        date.getMinutes()
      ).padStart(2, "0")}`,
      dayOfWeek: date.getDay(),
      dayNum: date.getDate(),
      monthIdx: date.getMonth(),
      year: date.getFullYear(),
    };
  }
}

function formatCompact(num: number): string {
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(1)}M`;
  }
  if (num >= 10_000) {
    return `${(num / 1_000).toFixed(1)}K`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(2).replace(/\.?0+$/, "")}K`;
  }
  return num.toLocaleString("id-ID");
}

function clipText(str: string, maxLen: number): string {
  if (str.length <= maxLen) return str;
  return `${str.slice(0, maxLen - 1).replace(/\s+\S*$/, "")}…`;
}

function formatNextSlotWib(video?: VideoPostSummary): string {
  if (!video) return "18:30 WIB";
  if (video.scheduledFor) {
    const d = new Date(video.scheduledFor);
    if (!Number.isNaN(d.getTime())) {
      const wib = getWibParts(d);
      return `${wib.hm} WIB`;
    }
  }
  const match = video.publishedAt.match(/(\d{1,2}[:.]\d{2})\s*WIB/i);
  if (match?.[1]) return `${match[1].replace(".", ":")} WIB`;
  return "18:30 WIB";
}

export default function VirtualOfficePage() {
  // Dashboard Cloud State (fetches /api/dashboard every 60s, fallback SEED_DASHBOARD_DATA)
  const [dashboard, setDashboard] =
    useState<DashboardPayload>(SEED_DASHBOARD_DATA);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // URL & Interactive 3D Controls State
  const [urlParams, setUrlParams] = useState(() =>
    readParams(new URLSearchParams())
  );
  const [now, setNow] = useState(() => new Date());
  const [t, setT] = useState(0);
  const [lapseEnabled, setLapseEnabled] = useState(false);
  const [lapseEpoch, setLapseEpoch] = useState(0);
  const [lightMode, setLightMode] = useState<LightMode>("auto");
  const [freeCam, setFreeCam] = useState(false);
  const [quality, setQuality] = useState<"tinggi" | "hemat">("tinggi");
  const [gaya, setGaya] = useState<GayaId>(GAYA);
  const [pilihBuka, setPilihBuka] = useState(false);
  const [miniCollapsed, setMiniCollapsed] = useState(false);
  const [openDockSection, setOpenDockSection] =
    useState<DockSectionId | null>(null);

  // Modals & Slide-Over Drawers — one overlay state prevents stacking.
  const [activeOverlay, setActiveOverlay] = useState<OverlayState>(null);
  const [videoFilter, setVideoFilter] = useState<
    "all" | "scheduled" | "published"
  >("all");

  const selectedAgentKey =
    activeOverlay?.kind === "agent" ? activeOverlay.agentKey : null;
  const activeDrawer: DrawerKind =
    activeOverlay?.kind === "stats" || activeOverlay?.kind === "lab"
      ? activeOverlay.kind
      : null;
  const isUploadOpen = activeOverlay?.kind === "upload";
  const isCommentsOpen = activeOverlay?.kind === "comments";
  const isChiefOpen = activeOverlay?.kind === "chief";
  const isTelegramOpen = activeOverlay?.kind === "telegram";
  const isSetupGuideOpen = activeOverlay?.kind === "setup";

  const openOverlay = (overlay: NonNullable<OverlayState>) => {
    setActiveOverlay(overlay);
    setOpenDockSection(null);
    setPilihBuka(false);
  };
  const closeOverlay = (kind?: OverlayKind) => {
    setActiveOverlay((prev) => (!kind || prev?.kind === kind ? null : prev));
  };
  const [selectedUploadPackage, setSelectedUploadPackage] =
    useState<ThemeScriptPackage | null>(null);
  const [toastBanner, setToastBanner] = useState<{
    text: string;
    tone: "emerald" | "amber";
  } | null>(null);

  // 3D Anchors & Frame Driver Refs
  const drive = useRef<((sec: number) => void) | null>(null);
  const anchors = useRef(new Map<string, HTMLElement>());
  const boardAnchor = useRef<HTMLElement | null>(null);

  // Hydrate URL query params, saved 3D style, and mobile default Mission Board state
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const parsed = readParams(q);
    setUrlParams(parsed);
    if (parsed.lapse) {
      setLapseEnabled(true);
      setLapseEpoch(0);
    }

    let simpanan: string | null = null;
    try {
      simpanan = window.localStorage.getItem(KUNCI_SIMPAN);
    } catch {
      /* ignore storage block */
    }
    setGaya(gayaAwal(q.get("gaya"), simpanan, GAYA));

    // On narrow mobile screens, start compact so user sees the 3D office clearly, expandable in 1 tap
    if (window.innerWidth < 768) {
      setMiniCollapsed(true);
    }
  }, []);

  // Fetch /api/dashboard on mount & every 60s
  const fetchDashboard = useCallback(async (showSpinner = false) => {
    if (showSpinner) setIsRefreshing(true);
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as DashboardPayload & {
          data?: DashboardPayload;
        };
        const resolved = json.agents
          ? json
          : json.data?.agents
            ? json.data
            : null;
        if (resolved) {
          setDashboard(resolved);
        }
      }
    } catch {
      // Keep SEED_DASHBOARD_DATA or last cached state when offline
    } finally {
      if (showSpinner) setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchDashboard(false);
    const intervalId = window.setInterval(() => {
      void fetchDashboard(false);
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [fetchDashboard]);

  // Auto-hide toast after 6s
  useEffect(() => {
    if (!toastBanner) return;
    const timer = window.setTimeout(() => setToastBanner(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toastBanner]);

  // Scene clock & ?rekam=1 frame hook
  useEffect(() => {
    if (urlParams.rec) {
      const w = window as unknown as { __koFrame?: (sec: number) => boolean };
      w.__koFrame = (x: number) => {
        flushSync(() => setT(x));
        drive.current?.(x);
        return Boolean(drive.current);
      };
      return () => {
        delete w.__koFrame;
      };
    }
    const start = performance.now();
    const id = window.setInterval(() => {
      setT((performance.now() - start) / 1000);
      setNow(new Date());
    }, 100);
    return () => window.clearInterval(id);
  }, [urlParams.rec]);

  // Close the topmost layer on Escape. The overlay union guarantees that a
  // modal, the style popover, and the dock sheet are never stacked together.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (activeOverlay) setActiveOverlay(null);
      else if (pilihBuka) setPilihBuka(false);
      else if (openDockSection) setOpenDockSection(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeOverlay, pilihBuka, openDockSection]);

  // Keep the background page still while any overlay is open.
  const anyModalOpen = activeOverlay !== null;
  const anyOverlayOpen =
    anyModalOpen || openDockSection !== null || pilihBuka;

  useEffect(() => {
    if (!anyOverlayOpen) return;
    const bodyOverflow = document.body.style.overflow;
    const htmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = "hidden";
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = htmlOverflow;
    };
  }, [anyOverlayOpen]);

  // A modal always wins: close the dock sheet/style popover when one opens.
  useEffect(() => {
    if (!anyModalOpen) return;
    setOpenDockSection(null);
    setPilihBuka(false);
  }, [anyModalOpen]);

  const gantiGaya = (id: GayaId) => {
    setGaya(id);
    setPilihBuka(false);
    try {
      window.localStorage.setItem(KUNCI_SIMPAN, id);
    } catch {
      /* ignore */
    }
    const q = new URLSearchParams(window.location.search);
    q.set("gaya", id);
    window.history.replaceState(null, "", `${window.location.pathname}?${q}`);
  };

  const toggleTimelapse = () => {
    setLapseEnabled((prev) => {
      const next = !prev;
      if (next) setLapseEpoch(t);
      return next;
    });
  };

  const cycleLightMode = () => {
    setLightMode((prev) =>
      prev === "auto" ? "siang" : prev === "siang" ? "malam" : "auto"
    );
  };

  // Map dashboard agents by id
  const agentById = useMemo(() => {
    const map: Partial<Record<AgentDesk["id"], AgentDesk>> = {};
    for (const a of dashboard.agents) {
      map[a.id] = a;
    }
    return map;
  }, [dashboard.agents]);

  const nextScheduledVideo = useMemo(
    () =>
      dashboard.videos.find(
        (v) => v.status === "scheduled" || v.status === "draft_inbox"
      ),
    [dashboard.videos]
  );

  const nextSlotWib = useMemo(
    () => formatNextSlotWib(nextScheduledVideo),
    [nextScheduledVideo]
  );

  // Build customLaporan dynamically from real dashboard state for all 6 3D agents
  const customLaporan = useMemo<Record<string, Laporan>>(() => {
    const tiktokAgent = agentById.tiktok;
    const ytAgent = agentById.youtube;
    const fbAgent = agentById.facebook;
    const chiefAgent = agentById.chief;
    const labAgent = agentById.behavior_lab;
    const topTrend = dashboard.trends[0];

    const tiktokViews = formatCompact(dashboard.platformBreakdown.tiktok.views);
    const ytRatio =
      ytAgent?.kpiValue ||
      `${dashboard.platformBreakdown.youtube.avgRetentionPct}%`;
    const totalShares = formatCompact(dashboard.totals.totalShares7d);
    const totalViews7d = formatCompact(dashboard.totals.views7d);
    const labRulesLabel =
      labAgent?.kpiValue || `${dashboard.playbook.length} Rumus`;
    const queuedCount = dashboard.totals.queuedVideos;

    return {
      tiktok: {
        ringkasan:
          tiktokAgent?.latestSummary ?? DEFAULT_LAPORAN.tiktok?.ringkasan,
        menunggu: tiktokAgent?.actionItems?.length
          ? [clipText(tiktokAgent.actionItems[tiktokAgent.actionItems.length - 1]!, 78)]
          : DEFAULT_LAPORAN.tiktok?.menunggu,
        angka: [{ label: "Views TikTok", nilai: tiktokViews }],
      },
      youtube: {
        ringkasan:
          ytAgent?.latestSummary ?? DEFAULT_LAPORAN.youtube?.ringkasan,
        angka: [{ label: "Viewed Ratio", nilai: ytRatio }],
      },
      facebook: {
        ringkasan:
          fbAgent?.latestSummary ?? DEFAULT_LAPORAN.facebook?.ringkasan,
        angka: [{ label: "Total Share", nilai: totalShares }],
      },
      chief: {
        ringkasan:
          chiefAgent?.latestSummary ?? DEFAULT_LAPORAN.chief?.ringkasan,
        menunggu: nextScheduledVideo
          ? [
              `Review jadwal tayang "${clipText(
                nextScheduledVideo.title,
                32
              )}" (${nextSlotWib})`,
            ]
          : chiefAgent?.actionItems?.slice(0, 1) ??
            DEFAULT_LAPORAN.chief?.menunggu,
        angka: [{ label: "Views 7 Hari", nilai: totalViews7d }],
      },
      behavior_lab: {
        ringkasan:
          labAgent?.latestSummary ?? DEFAULT_LAPORAN.behavior_lab?.ringkasan,
        menunggu: topTrend
          ? [
              `Pilih 1 dari ${dashboard.trends.length} hook tren: "${clipText(
                topTrend.trendTopic,
                32
              )}"`,
            ]
          : DEFAULT_LAPORAN.behavior_lab?.menunggu,
        angka: [{ label: "Rumus Teruji", nilai: labRulesLabel }],
      },
      uploader: {
        ringkasan:
          queuedCount > 0
            ? `${queuedCount} video MP4 siap di antrean Cloud Supabase (${nextSlotWib}); auto-publish GitHub Actions saat laptop mati.`
            : "Antrean Cloud kosong — tambahkan minimal 1 video vertikal 9:16 untuk slot prime-time 18:30 WIB.",
        menunggu:
          queuedCount === 0
            ? ["Isi slot prime-time 18:30 WIB di Cloud Queue"]
            : [],
        mendesak:
          queuedCount === 0 ? ["Slot Cloud Queue 18:30 WIB kosong!"] : [],
        angka: [{ label: "Antrean Cloud", nilai: `${queuedCount} video` }],
      },
    };
  }, [agentById, dashboard, nextScheduledVideo, nextSlotWib]);

  // Build 6 3D monitor screens map (ScreenMetric: label, value, trend[])
  const screens = useMemo<Record<string, ScreenMetric>>(() => {
    const tiktokViews = formatCompact(dashboard.platformBreakdown.tiktok.views);
    const tiktokHold = Math.round(
      dashboard.platformBreakdown.tiktok.avgRetentionPct
    );
    const ytRatio =
      agentById.youtube?.kpiValue ||
      `${dashboard.platformBreakdown.youtube.avgRetentionPct}%`;
    const ytHold = Math.round(
      dashboard.platformBreakdown.youtube.avgRetentionPct
    );
    const fbShares = formatCompact(dashboard.totals.totalShares7d);
    const fbHold = Math.round(
      dashboard.platformBreakdown.facebook.avgRetentionPct
    );
    const chiefViews = formatCompact(dashboard.totals.views7d);
    const labRules =
      agentById.behavior_lab?.kpiValue || `${dashboard.playbook.length} Rumus`;

    return {
      tiktok: {
        label: `TikTok · ${agentById.tiktok?.kpiDelta ?? "+6.2%"}`,
        value: tiktokViews,
        trend: [38, 45, 43, 57, 66, 75, tiktokHold],
      },
      youtube: {
        label: "YT Shorts Viewed",
        value: ytRatio,
        trend: [52, 58, 61, 67, 72, 75, ytHold],
      },
      facebook: {
        label: "FB Reels Share",
        value: fbShares,
        trend: [28, 34, 39, 48, 57, 68, fbHold],
      },
      chief: {
        label: `Views 7H (+${dashboard.totals.viewsDeltaPct}%)`,
        value: chiefViews,
        trend: [44, 52, 59, 65, 73, 81, 90],
      },
      behavior_lab: {
        label: `Lab · ${dashboard.trends.length} Tren ID`,
        value: labRules,
        trend: [35, 44, 52, 60, 71, 82, 94],
      },
      uploader: {
        label: `Cloud Queue (${dashboard.totals.queuedVideos})`,
        value: nextSlotWib,
        trend: [68, 72, 76, 80, 84, 88, 92],
      },
    };
  }, [agentById, dashboard, nextSlotWib]);

  // Build HQ Wall TV data (WallScreenData: title + lines[])
  const wallScreen = useMemo<WallScreenData>(() => {
    const views7d = formatCompact(dashboard.totals.views7d);
    const avgHold = `${dashboard.totals.avgRetentionPct}%`;
    const totalShare = formatCompact(dashboard.totals.totalShares7d);
    const cloudQueue = `${dashboard.totals.queuedVideos} Video · ${nextSlotWib}`;

    return {
      title: "KOMANDO 3 MEDSOS HQ · LIVE CLOUD 24/7",
      lines: [
        {
          label: "Total Views 7H",
          value: `${views7d} (+${dashboard.totals.viewsDeltaPct}%)`,
          color: "#38bdf8",
        },
        {
          label: "Avg Hold %",
          value: `${avgHold} (Target >75%)`,
          color: "#4ade80",
        },
        {
          label: "Total Share",
          value: `${totalShare} Organik`,
          color: "#a78bfa",
        },
        {
          label: "Cloud Queue 24/7",
          value: cloudQueue,
          color: "#ffe45e",
        },
      ],
    };
  }, [dashboard.totals, nextSlotWib]);

  // Compute live WIB time, lapse act, desk states, lighting, and rotating bubble
  const wib = getWibParts(now);
  const activeLapse =
    lapseEnabled || urlParams.lapse
      ? lapseAt(Math.max(0, t - lapseEpoch))
      : null;
  const time = activeLapse?.time ?? urlParams.time ?? wib.hm;
  const isoWeekday = wib.dayOfWeek === 0 ? 7 : wib.dayOfWeek;

  const desks = useMemo(
    () => officeDesks(isoWeekday || isoDay(now), time, urlParams.alwaysWork, customLaporan),
    [isoWeekday, now, time, urlParams.alwaysWork, customLaporan]
  );

  const board = useMemo(
    () => missionBoard(desks, customLaporan),
    [desks, customLaporan]
  );

  const autoNight = isNight(time);
  const night =
    lightMode === "malam" ? true : lightMode === "siang" ? false : autoNight;

  const g = cariGaya(gaya);
  const latar = g.latar && (night ? g.latar.malam : g.latar.siang);

  const withBubble = desks.filter((d) => d.bubble);
  const spotKey = withBubble.length
    ? withBubble[Math.floor(t / 2.5) % withBubble.length]!.desk.key
    : null;

  const working = desks.filter((d) =>
    ["kerja", "laporan", "belajar"].includes(d.doing.activity)
  ).length;
  const idle = desks.filter((d) => d.doing.activity === "siaga").length;

  const selectedDesk = useMemo(
    () => desks.find((d) => d.desk.key === selectedAgentKey) ?? null,
    [desks, selectedAgentKey]
  );

  const isLiveConnected = dashboard.isLiveSupabase || isSupabaseConfigured;
  const themePackages = dashboard.themePackages ?? [];
  const commentsList = dashboard.comments ?? [];
  const chiefBriefings = dashboard.chiefBriefings ?? [];
  const pendingCommentsCount = commentsList.filter(
    (c) => c.replyStatus === "pending_review"
  ).length;

  // Collaborative Agent Handlers
  const handleOpenUploadBlank = () => {
    setSelectedUploadPackage(null);
    openOverlay({ kind: "upload" });
  };

  const handleSendPackageToUpload = (pkg: ThemeScriptPackage) => {
    setSelectedUploadPackage(pkg);
    openOverlay({ kind: "upload" });
  };

  const handlePackageCreated = (pkg: ThemeScriptPackage) => {
    setDashboard((prev) => ({
      ...prev,
      themePackages: [
        pkg,
        ...(prev.themePackages ?? []).filter((item) => item.id !== pkg.id),
      ],
    }));
  };

  const handleVideoQueued = (
    newVideo: VideoPostSummary,
    mode: "cloud" | "demo"
  ) => {
    setDashboard((prev) => ({
      ...prev,
      totals: {
        ...prev.totals,
        queuedVideos: prev.totals.queuedVideos + 1,
      },
      videos: [newVideo, ...prev.videos],
    }));
    setToastBanner({
      tone: mode === "cloud" ? "emerald" : "amber",
      text:
        mode === "cloud"
          ? `Berhasil! "${newVideo.title}" + Paket 3 Algoritma masuk Supabase Cloud Queue & siap tayang otomatis.`
          : `Simulasi Antrean Aktif: "${newVideo.title}" + 3 Metadata Algoritma masuk jadwal tayang (Mode Demo).`,
    });
  };

  const handleAgentPrimaryAction = (agentKey: string) => {
    if (agentKey === "chief") {
      openOverlay({ kind: "chief" });
    } else if (agentKey === "behavior_lab") {
      openOverlay({ kind: "lab" });
    } else if (agentKey === "uploader") {
      handleOpenUploadBlank();
    } else if (
      agentKey === "tiktok" ||
      agentKey === "youtube" ||
      agentKey === "facebook"
    ) {
      openOverlay({ kind: "comments" });
    } else {
      openOverlay({ kind: "stats" });
    }
  };

  const toggleDockSection = (section: DockSectionId) => {
    setPilihBuka(false);
    setOpenDockSection((prev) => (prev === section ? null : section));
  };

  const closeDockAndRun = (action: () => void) => {
    setOpenDockSection(null);
    setPilihBuka(false);
    action();
  };

  const focusOfficeStage = () => {
    setActiveOverlay(null);
    setOpenDockSection(null);
    setPilihBuka(false);
  };

  const toggleMissionBoardFromDock = () => {
    setOpenDockSection(null);
    setMiniCollapsed((prev) => !prev);
  };

  const filteredVideos = dashboard.videos.filter((vid) => {
    if (videoFilter === "all") return true;
    if (videoFilter === "scheduled") {
      return vid.status === "scheduled" || vid.status === "draft_inbox";
    }
    return vid.status === "published";
  });

  const dockSections: {
    id: DockSectionId;
    title: string;
    shortTitle: string;
    summary: string;
    icon: typeof Video;
  }[] = [
    {
      id: "kantor",
      title: "Kantor",
      shortTitle: "Kantor",
      summary: `${working} bekerja · ${board.items.length} misi`,
      icon: Building2,
    },
    {
      id: "distribusi",
      title: "Distribusi & Analitik",
      shortTitle: "Distribusi",
      summary: `${formatCompact(dashboard.totals.views7d)} views · ${dashboard.totals.queuedVideos} antrean`,
      icon: BarChart3,
    },
    {
      id: "lab",
      title: "Lab & Riset",
      shortTitle: "Lab & Riset",
      summary: `${dashboard.trends.length} tren · ${dashboard.playbook.length} rumus`,
      icon: Brain,
    },
    {
      id: "otomasi",
      title: "Otomasi & Tim",
      shortTitle: "Otomasi",
      summary: `${pendingCommentsCount} komen · ${chiefBriefings.length} briefing`,
      icon: Workflow,
    },
  ];

  const activeDockMeta = openDockSection
    ? dockSections.find((section) => section.id === openDockSection) ?? null
    : null;

  return (
    <div
      className="ko"
      data-night={night || Boolean(g.malam) || undefined}
      data-gaya={gaya}
      style={latar ? { background: latar } : undefined}
    >
      {/* 1. FULL-VIEWPORT 3D ISOMETRIC STAGE + HTML ANCHORED LAYER */}
      <div
        className="ko-stage"
        inert={anyModalOpen ? true : undefined}
        aria-hidden={anyModalOpen ? true : undefined}
      >
        <OfficeScene
          desks={desks}
          night={night}
          boardCount={Math.min(board.items.length, 8)}
          anchors={anchors}
          boardAnchor={boardAnchor}
          cinematic
          manual={urlParams.rec}
          drive={drive}
          gaya={gaya}
          screens={screens}
          wallScreen={wallScreen}
          quality={quality}
          freeCam={freeCam}
        />

        {g.tiltShift && <div className="ko-tilt" aria-hidden="true" />}
      </div>

      {/* 2. TOP HUD: LIVE BRAND STATUS + WIB CLOCK */}
      <header className="ko-hud">
        <div className="ko-brand">
          <span className="ko-live" />
          <div>
            <b>{KANTOR.nama}</b>
            <small>
              {working} bekerja · {idle} santai · {board.items.length} misi ·
              Cloud 24/7
            </small>
          </div>
        </div>

        <div className="ko-clock" suppressHydrationWarning>
          <b suppressHydrationWarning>{time.replace(":", ".")}</b>
          <small suppressHydrationWarning>
            {HARI[wib.dayOfWeek]}, {wib.dayNum} {BULAN[wib.monthIdx]} {wib.year}{" "}
            · WIB
          </small>
        </div>
      </header>

      {/* FREE CAMERA INTERACTION HINT PILL */}
      {freeCam && !urlParams.rec && !toastBanner && (
        <div className="pointer-events-none fixed top-[74px] left-1/2 z-[20] hidden -translate-x-1/2 rounded-full border border-sky-400/40 bg-slate-950/85 px-3.5 py-1 text-[11px] font-bold text-sky-200 shadow-lg backdrop-blur-md md:block">
          Geser/zoom bebas di layar 3D
        </div>
      )}

      {/* TOAST FEEDBACK BANNER */}
      {toastBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`pointer-events-none fixed top-20 left-1/2 flex w-[min(92vw,540px)] -translate-x-1/2 items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold shadow-2xl backdrop-blur-md ${
            anyModalOpen || pilihBuka ? "z-[40]" : "z-[80]"
          } ${
            toastBanner.tone === "emerald"
              ? "border-emerald-400/45 bg-slate-950/90 text-emerald-200"
              : "border-amber-400/45 bg-slate-950/90 text-amber-100"
          }`}
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <span>{toastBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToastBanner(null)}
            aria-label="Tutup notifikasi"
            className="pointer-events-auto rounded-lg p-1 text-slate-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* TIMELAPSE ACT BANNER */}
      {activeLapse && (!urlParams.rec || activeLapse.inAct < 3) && (
        <p
          key={activeLapse.act}
          className="ko-act"
          style={
            urlParams.rec
              ? {
                  animation: "none",
                  opacity: Math.max(
                    0,
                    Math.min(
                      1,
                      activeLapse.inAct * 3,
                      (3 - activeLapse.inAct) * 2
                    )
                  ),
                }
              : undefined
          }
        >
          {activeLapse.title}
        </p>
      )}

      {/* 3. COLLAPSIBLE MISSION BOARD (ko-mini) */}
      {!urlParams.rec && (
        <aside
          className={`ko-mini transition-all duration-200 ${
            openDockSection || pilihBuka
              ? "pointer-events-none invisible opacity-0"
              : ""
          }`}
          aria-hidden={openDockSection || pilihBuka ? true : undefined}
          inert={anyModalOpen ? true : undefined}
          style={
            miniCollapsed
              ? { width: "auto", maxWidth: "calc(100vw - 24px)", padding: "8px 13px" }
              : undefined
          }
        >
          <div
            className="flex items-center justify-between gap-3"
            style={{ marginBottom: miniCollapsed ? 0 : 8 }}
          >
            <h2 style={{ margin: 0 }}>
              Mission Board{" "}
              {miniCollapsed && (
                <span className="ml-1.5 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-extrabold text-[#ffe45e] normal-case tracking-normal">
                  {board.items.length} misi · {formatCompact(dashboard.totals.views7d)}
                </span>
              )}
            </h2>
            <button
              type="button"
              onClick={() => setMiniCollapsed((c) => !c)}
              aria-expanded={!miniCollapsed}
              aria-label={
                miniCollapsed
                  ? "Buka Mission Board"
                  : "Lipat Mission Board agar kantor 3D terlihat penuh"
              }
              className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-white/90 transition hover:bg-white/20"
            >
              {miniCollapsed ? (
                <>
                  <span>Buka</span>
                  <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  <span className="md:hidden">Lipat</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>

          {!miniCollapsed && (
            <>
              <ul>
                {board.items.slice(0, 3).map((it, i) => (
                  <li key={`${it.key}-${i}`}>
                    <button
                      type="button"
                      onClick={() =>
                        openOverlay({ kind: "agent", agentKey: it.key })
                      }
                      className="w-full cursor-pointer text-left transition hover:opacity-85"
                    >
                      <b style={{ color: it.color }}>{it.name}</b>{" "}
                      <span>{it.text}</span>
                    </button>
                  </li>
                ))}
              </ul>

              {board.metrics.length > 0 && (
                <dl>
                  {board.metrics.slice(0, 4).map((m, i) => (
                    <div key={`${m.label}-${i}`}>
                      <dd>{m.nilai}</dd>
                      <dt>{m.label}</dt>
                    </div>
                  ))}
                </dl>
              )}
            </>
          )}
        </aside>
      )}

      {/* 4. BOTTOM-RIGHT 17-STYLE 3D PICKER + SCENE CONTROL PILLS */}
      {TAMPIL_PEMILIH_GAYA && !urlParams.rec && (
        <nav
          className={`ko-gaya transition-opacity duration-200 ${
            openDockSection ? "pointer-events-none invisible opacity-0" : ""
          }`}
          aria-label="Kontrol & Gaya 3D"
          aria-hidden={openDockSection ? true : undefined}
          inert={anyModalOpen ? true : undefined}
        >
          {pilihBuka && (
            <ul>
              {DAFTAR_GAYA.map((x) => (
                <li key={x.id}>
                  <button
                    type="button"
                    aria-pressed={x.id === gaya}
                    title={x.ket}
                    onClick={() => gantiGaya(x.id as GayaId)}
                  >
                    <span>{x.nama}</span>
                    {x.jenis === "paduan" && <small>dunia</small>}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {/* Sleek Scene Toggles Right Above/Beside Style Picker */}
          <div className="flex max-w-[92vw] flex-wrap items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={toggleTimelapse}
              aria-pressed={lapseEnabled}
              aria-label={`Timelapse ${lapseEnabled ? "aktif" : "nonaktif"}`}
              title="Putar siklus pagi, siang, dan malam dalam 30 detik"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-bold backdrop-blur-md transition ${
                lapseEnabled
                  ? "border-rose-400/60 bg-rose-500/85 text-white shadow-lg shadow-rose-500/25"
                  : "border-white/15 bg-[#271b3f]/85 text-white/90 hover:border-white/35"
              }`}
            >
              <FastForward className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Timelapse</span>
            </button>

            <button
              type="button"
              onClick={cycleLightMode}
              aria-label={`Cahaya: ${lightMode === "auto" ? "Auto" : lightMode === "siang" ? "Siang" : "Malam"}`}
              title="Ubah pencahayaan Auto / Siang / Malam"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#271b3f]/85 px-2.5 py-1.5 text-[11px] font-bold text-white/90 backdrop-blur-md transition hover:border-white/35"
            >
              {lightMode === "auto" ? (
                <SunMoon className="h-3.5 w-3.5 text-amber-300" />
              ) : lightMode === "siang" ? (
                <Sun className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Moon className="h-3.5 w-3.5 text-indigo-300" />
              )}
              <span className="hidden xl:inline">
                {lightMode === "auto"
                  ? "Auto"
                  : lightMode === "siang"
                    ? "Siang"
                    : "Malam"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFreeCam((v) => !v)}
              aria-pressed={freeCam}
              aria-label={`Kamera: ${freeCam ? "Bebas" : "Sinematik"}`}
              title="Ganti antara kamera sutradara sinematik atau geser/zoom bebas"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-bold backdrop-blur-md transition ${
                freeCam
                  ? "border-sky-400/65 bg-sky-500/30 text-sky-100 shadow-lg shadow-sky-500/20"
                  : "border-white/15 bg-[#271b3f]/85 text-white/90 hover:border-white/35"
              }`}
            >
              {freeCam ? (
                <Move className="h-3.5 w-3.5 text-sky-300" />
              ) : (
                <Camera className="h-3.5 w-3.5 text-amber-300" />
              )}
              <span className="hidden xl:inline">
                Kamera: {freeCam ? "Bebas" : "Sinematik"}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setQuality((q) => (q === "tinggi" ? "hemat" : "tinggi"))
              }
              aria-label={`Kualitas: ${quality === "tinggi" ? "Tinggi" : "Hemat"}`}
              title="Ubah kualitas grafis 3D Tinggi / Hemat baterai"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-[#271b3f]/85 px-2.5 py-1.5 text-[11px] font-bold text-white/90 backdrop-blur-md transition hover:border-white/35"
            >
              <Cpu className="h-3.5 w-3.5 text-emerald-300" />
              <span className="hidden xl:inline">
                Kualitas: {quality === "tinggi" ? "Tinggi" : "Hemat"}
              </span>
            </button>
          </div>

          <button
            type="button"
            className="ko-gaya-btn inline-flex items-center gap-1.5"
            aria-expanded={pilihBuka}
            onClick={() => {
              setOpenDockSection(null);
              setPilihBuka((b) => !b);
            }}
          >
            <Palette className="h-3.5 w-3.5 text-[#ffe45e]" />
            <span>Gaya: {g.nama} (17)</span>
          </button>
        </nav>
      )}

      {/* 5. SECTION-BASED QUICK DOCK — ONE SECTION OPEN AT A TIME */}
      {!urlParams.rec && (
        <nav
          aria-label="Menu utama kantor"
          aria-hidden={anyModalOpen ? true : undefined}
          inert={anyModalOpen ? true : undefined}
          className="fixed inset-x-0 z-[30] flex flex-col items-center gap-2 px-2"
          style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 40px)" }}
        >
          {openDockSection && (
            <div
              aria-hidden="true"
              className="fixed inset-0 -z-10 bg-slate-950/35 backdrop-blur-[1px] md:hidden"
              onClick={() => setOpenDockSection(null)}
            />
          )}

          {openDockSection && (
            <section
              id="dock-section-panel"
              role="region"
              aria-label={`Detail menu ${activeDockMeta?.title ?? openDockSection}`}
              className="overflow-y-auto overscroll-contain rounded-3xl border border-white/15 bg-[#120d24]/95 text-slate-100 shadow-2xl backdrop-blur-xl"
              style={{
                width: "min(680px, calc(100vw - 16px))",
                maxHeight: toastBanner
                  ? "min(58dvh, 520px, calc(100dvh - 280px - env(safe-area-inset-bottom, 0px) - env(safe-area-inset-top, 0px)))"
                  : "min(58dvh, 520px, calc(100dvh - 190px - env(safe-area-inset-bottom, 0px) - env(safe-area-inset-top, 0px)))",
                animation: "ko-in 180ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
            >
              {openDockSection === "kantor" && (
                <>
                  <DockPanelHeader
                    icon={Building2}
                    title="Kantor"
                    summary={`${working} agen bekerja · ${idle} siaga · ${board.items.length} misi aktif`}
                    style={DOCK_SECTION_STYLE.kantor}
                    onClose={() => setOpenDockSection(null)}
                  />
                  <div className="space-y-1.5 p-2.5">
                    <DockActionRow
                      icon={Eye}
                      label="Kembali ke Kantor 3D"
                      description="Tutup semua panel dan kembali fokus ke stage kantor 3D."
                      style={DOCK_SECTION_STYLE.kantor}
                      onClick={focusOfficeStage}
                    />
                    <DockActionRow
                      icon={Activity}
                      label={
                        miniCollapsed
                          ? "Buka Mission Board"
                          : "Lipat Mission Board"
                      }
                      description={`${board.items.length} misi · ${formatCompact(dashboard.totals.views7d)} views 7 hari · ${working} agen bekerja.`}
                      badge={miniCollapsed ? "Tertutup" : "Terbuka"}
                      style={DOCK_SECTION_STYLE.kantor}
                      onClick={toggleMissionBoardFromDock}
                    />
                    <DockActionRow
                      icon={Camera}
                      label="Kontrol Tampilan 3D"
                      description={`Cahaya ${lightMode} · Kamera ${freeCam ? "bebas" : "sinematik"} · Kualitas ${quality} · Gaya ${g.nama}.`}
                      badge="Buka panel"
                      style={DOCK_SECTION_STYLE.kantor}
                      onClick={focusOfficeStage}
                    />
                  </div>
                </>
              )}

              {openDockSection === "distribusi" && (
                <>
                  <DockPanelHeader
                    icon={BarChart3}
                    title="Distribusi & Analitik"
                    summary={`${formatCompact(dashboard.totals.views7d)} views 7 hari · ${dashboard.totals.queuedVideos} video di antrean Cloud`}
                    style={DOCK_SECTION_STYLE.distribusi}
                    onClose={() => setOpenDockSection(null)}
                  />
                  <div className="space-y-1.5 p-2.5">
                    <DockActionRow
                      icon={BarChart3}
                      label="Statistik 3 Medsos"
                      description="TikTok · YouTube Shorts · Facebook Reels · auto-refresh tiap 60 detik."
                      badge={`${formatCompact(dashboard.totals.views7d)} views`}
                      style={DOCK_SECTION_STYLE.distribusi}
                      onClick={() =>
                        closeDockAndRun(() => openOverlay({ kind: "stats" }))
                      }
                    />
                    <DockActionRow
                      icon={CloudUpload}
                      label="Antrean Upload Cloud"
                      description={`${dashboard.totals.queuedVideos} video · slot ${nextSlotWib} · auto-publish GitHub Actions 24/7.`}
                      badge={`${dashboard.totals.queuedVideos} antrean`}
                      style={DOCK_SECTION_STYLE.distribusi}
                      onClick={() => closeDockAndRun(handleOpenUploadBlank)}
                    />
                  </div>
                </>
              )}

              {openDockSection === "lab" && (
                <>
                  <DockPanelHeader
                    icon={Brain}
                    title="Lab & Riset"
                    summary={`${dashboard.trends.length} tren harian · ${dashboard.playbook.length} rumus · ${themePackages.length} paket naskah`}
                    style={DOCK_SECTION_STYLE.lab}
                    onClose={() => setOpenDockSection(null)}
                  />
                  <div className="space-y-1.5 p-2.5">
                    <DockActionRow
                      icon={Brain}
                      label="Studio Tema & Naskah"
                      description="Tema → naskah voiceover → caption & hashtag 3 algoritma siap upload."
                      badge={`${themePackages.length} paket`}
                      style={DOCK_SECTION_STYLE.lab}
                      onClick={() =>
                        closeDockAndRun(() => openOverlay({ kind: "lab" }))
                      }
                    />
                    <DockActionRow
                      icon={Sparkles}
                      label="Radar Tren Harian"
                      description={`${dashboard.trends.length} topik tren Indonesia + ${dashboard.playbook.length} rumus playbook siap diracik.`}
                      badge={`${dashboard.trends.length} tren`}
                      style={DOCK_SECTION_STYLE.lab}
                      onClick={() =>
                        closeDockAndRun(() => openOverlay({ kind: "lab" }))
                      }
                    />
                  </div>
                </>
              )}

              {openDockSection === "otomasi" && (
                <>
                  <DockPanelHeader
                    icon={Workflow}
                    title="Otomasi & Tim"
                    summary={`${chiefBriefings.length} briefing Chief · ${commentsList.length} komentar · ${pendingCommentsCount} perlu balasan`}
                    style={DOCK_SECTION_STYLE.otomasi}
                    onClose={() => setOpenDockSection(null)}
                  />
                  <div className="space-y-1.5 p-2.5">
                    <DockActionRow
                      icon={Workflow}
                      label="Alur & Laporan Chief"
                      description="Briefing pagi/sore, alur kerja 6 agen, dan keputusan yang menunggu."
                      badge={`${chiefBriefings.length} briefing`}
                      style={DOCK_SECTION_STYLE.otomasi}
                      onClick={() =>
                        closeDockAndRun(() => openOverlay({ kind: "chief" }))
                      }
                    />
                    <DockActionRow
                      icon={MessageSquareText}
                      label="Balas Komentar"
                      description={`${commentsList.length} komentar 3 medsos · balasan manusiawi anti-AI-slop.`}
                      badge={`${pendingCommentsCount} pending`}
                      style={DOCK_SECTION_STYLE.otomasi}
                      onClick={() =>
                        closeDockAndRun(() => openOverlay({ kind: "comments" }))
                      }
                    />
                    <DockActionRow
                      icon={MessageCircle}
                      label="Telegram 2 Arah"
                      description="Kontrol dari HP · approval, status Cloud Queue, dan automation 24/7."
                      style={DOCK_SECTION_STYLE.otomasi}
                      onClick={() =>
                        closeDockAndRun(() => openOverlay({ kind: "telegram" }))
                      }
                    />
                    <DockActionRow
                      icon={BookOpenCheck}
                      label="Panduan Cloud Rp 0"
                      description="Supabase + GitHub Actions + Vercel free tier, tanpa kartu kredit."
                      badge="15 menit"
                      style={DOCK_SECTION_STYLE.otomasi}
                      onClick={() =>
                        closeDockAndRun(() => openOverlay({ kind: "setup" }))
                      }
                    />
                  </div>
                </>
              )}
            </section>
          )}

          <div
            role="toolbar"
            aria-label="Pilih section menu kantor"
            className="grid grid-cols-4 gap-1 rounded-[22px] border border-white/15 bg-[#120d24]/95 p-1.5 shadow-2xl backdrop-blur-xl"
            style={{ width: "min(680px, calc(100vw - 16px))" }}
          >
            {dockSections.map((section) => {
              const Icon = section.icon;
              const style = DOCK_SECTION_STYLE[section.id];
              const isOpen = openDockSection === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  aria-expanded={isOpen}
                  aria-controls={isOpen ? "dock-section-panel" : undefined}
                  onClick={() => toggleDockSection(section.id)}
                  className={`flex min-w-0 flex-col items-start gap-1 rounded-2xl border px-2 py-2 text-left transition sm:px-3 sm:py-2.5 ${
                    isOpen
                      ? style.activeTab
                      : "border-transparent text-slate-100 hover:bg-white/10"
                  }`}
                >
                  <span className="flex w-full min-w-0 items-center gap-1.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isOpen ? "text-slate-950" : style.tabIcon
                      }`}
                    />
                    <span className="truncate text-[11px] font-extrabold sm:text-xs">
                      <span className="sm:hidden">{section.shortTitle}</span>
                      <span className="hidden sm:inline">{section.title}</span>
                    </span>
                  </span>
                  <span
                    className={`w-full truncate text-[10px] font-semibold ${
                      isOpen ? "text-slate-950/70" : "text-slate-400"
                    }`}
                  >
                    {section.summary}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* 6. MANDATORY SUBTLE FOOTER CREDIT LINE (11px, non-intrusive) */}
      {!urlParams.rec && !openDockSection && (
        <footer
          className="pointer-events-auto fixed inset-x-0 z-[5] text-center leading-none"
          inert={anyModalOpen ? true : undefined}
          style={{
            fontSize: "11px",
            bottom: "max(3px, env(safe-area-inset-bottom, 0px))",
          }}
        >
          <span className="inline-block rounded-full bg-black/30 px-2.5 py-0.5 text-white/65 backdrop-blur-sm">
            Template 3D oleh Maliki Saputra (@malikisaputra) —{" "}
            <a
              href="https://malikisaputra.biz.id"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-white/30 underline-offset-2 transition hover:text-white"
            >
              malikisaputra.biz.id
            </a>{" "}
            ·{" "}
            <Link
              href="/privacy"
              className="underline decoration-white/30 underline-offset-2 transition hover:text-white"
            >
              Privacy
            </Link>{" "}
            ·{" "}
            <Link
              href="/terms"
              className="underline decoration-white/30 underline-offset-2 transition hover:text-white"
            >
              Terms
            </Link>
          </span>
        </footer>
      )}

      {/* 7. 3D AGENT DOSSIER MODAL (Clicking any 3D agent pill or ! badge) */}
      {selectedDesk && (
        <AgentDossierModal
          deskState={selectedDesk}
          idleSpot={
            selectedDesk.doing.activity === "siaga"
              ? idleAt(selectedDesk.desk.key, t).spot
              : null
          }
          agentCloud={
            selectedDesk.desk.key in agentById
              ? agentById[selectedDesk.desk.key as AgentDesk["id"]]
              : undefined
          }
          laporan={customLaporan[selectedDesk.desk.key]}
          screen={screens[selectedDesk.desk.key]}
          onClose={() => closeOverlay("agent")}
          onOpenPrimaryDrawer={() =>
            handleAgentPrimaryAction(selectedDesk.desk.key)
          }
          onOpenStats={() => openOverlay({ kind: "stats" })}
          onOpenSchedule={handleOpenUploadBlank}
        />
      )}

      {/* 8. DARK GLASS SLIDE-OVER MODAL: STATISTIK 3 MEDSOS */}
      {activeDrawer === "stats" && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Statistik 3 Medsos & Performa Video"
          onClick={() => closeOverlay("stats")}
        >
          <div
            className="flex h-full w-full max-w-4xl flex-col overflow-hidden border-l border-slate-700/80 bg-[#0B1120]/95 text-slate-100 shadow-2xl backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Slide-Over Header */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-5 py-4 pt-safe">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-sky-400/35 bg-sky-400/15 text-sky-300">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-extrabold text-white sm:text-lg">
                      Statistik Lintas 3 Medsos &amp; Performa Video
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                        isLiveConnected
                          ? "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                          : "border-amber-400/35 bg-amber-500/15 text-amber-200"
                      }`}
                    >
                      <Database className="h-3 w-3" />
                      {isLiveConnected
                        ? "Supabase Cloud Live"
                        : "Demo Preview Mode"}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">
                    TikTok · YouTube Shorts · Facebook Reels · Auto-refresh tiap
                    60 detik
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openOverlay({ kind: "setup" })}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-violet-400/35 bg-violet-500/15 px-3 py-2 text-xs font-bold text-violet-200 transition hover:bg-violet-500/25"
                >
                  <BookOpenCheck className="h-3.5 w-3.5" />
                  <span>Panduan Rp 0</span>
                </button>

                <button
                  type="button"
                  onClick={() => void fetchDashboard(true)}
                  disabled={isRefreshing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      isRefreshing ? "animate-spin text-sky-400" : ""
                    }`}
                  />
                  <span className="hidden sm:inline">Sinkronkan</span>
                </button>

                <button
                  type="button"
                  onClick={() => closeOverlay("stats")}
                  aria-label="Tutup panel statistik"
                  className="shrink-0 rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 transition hover:border-slate-600 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Slide-Over Body */}
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5 pb-safe-sheet">
              {/* 4 Macro Metrics */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <div className="rounded-2xl border border-slate-800/90 bg-[#111A2E] p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-semibold">Total Views (7H)</span>
                    <Eye className="h-4 w-4 text-sky-400" />
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-white">
                      {formatCompact(dashboard.totals.views7d)}
                    </span>
                    <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                      +{dashboard.totals.viewsDeltaPct}%
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800/90 bg-[#111A2E] p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-semibold">Avg Hold %</span>
                    <Activity className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-white">
                      {dashboard.totals.avgRetentionPct}%
                    </span>
                    <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[11px] font-bold text-sky-300">
                      &gt;75% Target
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800/90 bg-[#111A2E] p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-semibold">Total Share (7H)</span>
                    <Share2 className="h-4 w-4 text-violet-400" />
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-2">
                    <span className="text-xl font-extrabold text-white">
                      {dashboard.totals.totalShares7d.toLocaleString("id-ID")}
                    </span>
                    <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[11px] font-bold text-violet-300">
                      Organik
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-amber-400/25 bg-gradient-to-br from-[#172036] to-[#111A2E] p-3.5">
                  <div className="flex items-center justify-between text-xs text-amber-200/90">
                    <span className="font-semibold">Cloud Queue 24/7</span>
                    <CalendarClock className="h-4 w-4 text-[#FFE45E]" />
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <span className="text-xl font-extrabold text-[#FFE45E]">
                      {dashboard.totals.queuedVideos} Video
                    </span>
                    <button
                      type="button"
                      onClick={handleOpenUploadBlank}
                      className="rounded-lg border border-amber-400/35 bg-amber-400/15 px-2 py-0.5 text-[11px] font-bold text-[#FFE45E] hover:bg-amber-400/25"
                    >
                      + Tambah
                    </button>
                  </div>
                </div>
              </div>

              {/* 3 Platform KPI Cards */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {(["tiktok", "youtube", "facebook"] as const).map((platId) => {
                  const info = PLATFORM_STYLE[platId];
                  const stats = dashboard.platformBreakdown[platId];
                  const Icon = info.icon;
                  return (
                    <div
                      key={platId}
                      className="flex flex-col justify-between rounded-2xl border border-slate-800/90 bg-[#111A2E]/90 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${info.badgeClass}`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {info.name}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                          <Users className="h-3.5 w-3.5" />+
                          {stats.followersDelta.toLocaleString("id-ID")}
                        </span>
                      </div>

                      <div className="mt-3 flex items-baseline justify-between">
                        <div>
                          <div className="text-[11px] text-slate-400">
                            Views 7 Hari
                          </div>
                          <div className="text-lg font-extrabold text-white">
                            {stats.views.toLocaleString("id-ID")}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] text-slate-400">
                            Avg Retention
                          </div>
                          <div
                            className={`text-lg font-extrabold ${info.accentText}`}
                          >
                            {stats.avgRetentionPct}%
                          </div>
                        </div>
                      </div>

                      <p className="mt-2.5 border-t border-slate-800/80 pt-2 text-[11px] leading-relaxed text-slate-300">
                        {stats.topMetricNote}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Per-Video Performance Comparison */}
              <div className="space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-extrabold text-white sm:text-base">
                      Perbandingan Performa Per Video &amp; Antrean Cloud
                    </h3>
                    <p className="text-xs text-slate-400">
                      TikTok vs YouTube Shorts vs Facebook Reels
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-xl border border-slate-800 bg-slate-950/75 p-1">
                      {(
                        [
                          { id: "all", label: "Semua" },
                          { id: "scheduled", label: "Antrean Cloud" },
                          { id: "published", label: "Sudah Tayang" },
                        ] as const
                      ).map((flt) => (
                        <button
                          key={flt.id}
                          type="button"
                          onClick={() => setVideoFilter(flt.id)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            videoFilter === flt.id
                              ? "bg-sky-400 text-slate-950"
                              : "text-slate-400 hover:text-white"
                          }`}
                        >
                          {flt.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleOpenUploadBlank}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#FFE45E] px-3 py-1.5 text-xs font-extrabold text-slate-950 transition hover:bg-amber-300"
                    >
                      <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
                      Jadwalkan Video
                    </button>
                  </div>
                </div>

                <div className="space-y-3.5">
                  {filteredVideos.map((vid) => {
                    const isScheduled =
                      vid.status === "scheduled" ||
                      vid.status === "draft_inbox";
                    const totalVidViews =
                      vid.metrics.tiktok.views +
                      vid.metrics.youtube.views +
                      vid.metrics.facebook.views;

                    return (
                      <article
                        key={vid.id}
                        className="rounded-3xl border border-slate-800/90 bg-[#111A2E] p-4 shadow-lg"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                                  isScheduled
                                    ? "border-amber-400/35 bg-amber-400/15 text-[#FFE45E]"
                                    : "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                }`}
                              >
                                <Cloud className="h-3 w-3" />
                                {isScheduled
                                  ? "Terjadwal di Cloud Queue"
                                  : "Published Lintas Platform"}
                              </span>
                              <span className="text-xs text-slate-400">
                                {vid.publishedAt}
                              </span>
                            </div>

                            <h4 className="text-sm font-extrabold text-white sm:text-base">
                              {vid.title}
                            </h4>

                            {vid.hookLine && (
                              <div className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/25 bg-amber-500/10 px-2.5 py-1 text-xs font-bold text-amber-100">
                                <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#FFE45E]" />
                                <span>Frame-1: &ldquo;{vid.hookLine}&rdquo;</span>
                              </div>
                            )}
                          </div>

                          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 px-3.5 py-2 text-right">
                            <div className="text-[11px] text-slate-400">
                              Total Views 3 Medsos
                            </div>
                            <div className="text-base font-extrabold text-white">
                              {isScheduled && totalVidViews === 0
                                ? "Menunggu Jam Tayang"
                                : totalVidViews.toLocaleString("id-ID")}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3.5 grid grid-cols-1 gap-3 md:grid-cols-3">
                          {(["tiktok", "youtube", "facebook"] as const).map(
                            (platId) => {
                              const pInfo = PLATFORM_STYLE[platId];
                              const m = vid.metrics[platId];
                              const Icon = pInfo.icon;

                              return (
                                <div
                                  key={`${vid.id}-${platId}`}
                                  className="rounded-2xl border border-slate-800/90 bg-slate-950/65 p-3"
                                >
                                  <div className="flex items-center justify-between">
                                    <span
                                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${pInfo.badgeClass}`}
                                    >
                                      <Icon className="h-3 w-3" />
                                      {pInfo.name}
                                    </span>

                                    {m.url ? (
                                      <a
                                        href={m.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-300 hover:text-white"
                                      >
                                        Post
                                        <ExternalLink className="h-3 w-3" />
                                      </a>
                                    ) : (
                                      <span className="text-[11px] text-slate-500">
                                        {isScheduled
                                          ? "Siap Auto-Post"
                                          : "Tersinkron"}
                                      </span>
                                    )}
                                  </div>

                                  {isScheduled && m.views === 0 ? (
                                    <p className="mt-2.5 text-xs leading-relaxed text-slate-400">
                                      Akan dipublish otomatis oleh GitHub
                                      Actions Worker walaupun laptop mati total.
                                    </p>
                                  ) : (
                                    <>
                                      <div className="mt-2.5 flex items-baseline justify-between">
                                        <div>
                                          <div className="text-[10px] text-slate-400">
                                            Views
                                          </div>
                                          <div className="text-sm font-extrabold text-white">
                                            {m.views.toLocaleString("id-ID")}
                                          </div>
                                        </div>
                                        <div className="text-right">
                                          <div className="text-[10px] text-slate-400">
                                            Retention
                                          </div>
                                          <div
                                            className={`text-sm font-extrabold ${pInfo.accentText}`}
                                          >
                                            {m.retentionPct}%
                                          </div>
                                        </div>
                                      </div>

                                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                                        <div
                                          className={`h-full rounded-full ${pInfo.barClass}`}
                                          style={{
                                            width: `${Math.min(
                                              100,
                                              Math.max(0, m.retentionPct)
                                            )}%`,
                                          }}
                                        />
                                      </div>

                                      <div className="mt-2.5 flex items-center justify-between border-t border-slate-800/80 pt-2 text-[11px] text-slate-300">
                                        <span className="inline-flex items-center gap-1">
                                          <Heart className="h-3 w-3 text-rose-400" />
                                          {m.likes.toLocaleString("id-ID")}
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                          <MessageCircle className="h-3 w-3 text-sky-400" />
                                          {m.comments.toLocaleString("id-ID")}
                                        </span>
                                        <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                                          <Share2 className="h-3 w-3" />
                                          {m.shares.toLocaleString("id-ID")}
                                        </span>
                                      </div>
                                    </>
                                  )}
                                </div>
                              );
                            }
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 9. DARK GLASS SLIDE-OVER MODAL: STUDIO AGEN HUMAN BEHAVIOR */}
      {activeDrawer === "lab" && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Studio Agen Human Behavior & Alur 3 Algoritma"
          onClick={() => closeOverlay("lab")}
        >
          <div
            className="flex h-full w-full max-w-5xl flex-col overflow-hidden border-l border-violet-500/30 bg-[#0B1120]/95 text-slate-100 shadow-2xl backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-800 px-5 py-4 pt-safe">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-violet-400/35 bg-violet-500/15 text-violet-300">
                  <Brain className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-extrabold text-white sm:text-lg">
                    Studio Agen Human Behavior • Tema → Naskah → 3 Algoritma
                  </h2>
                  <p className="text-xs text-slate-400">
                    Sinyal komentar 3 medsos + tren harian disusun jadi paket
                    siap kirim ke Agen Upload
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => closeOverlay("lab")}
                  aria-label="Tutup Studio Behavior"
                  className="shrink-0 rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 transition hover:border-slate-600 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-safe-sheet sm:p-5">
              <BehaviorLabPanel
                themePackages={themePackages}
                trends={dashboard.trends}
                playbook={dashboard.playbook}
                onSendPackageToUpload={handleSendPackageToUpload}
                onPackageCreated={handlePackageCreated}
                onRefreshDashboard={() => fetchDashboard(true)}
              />
            </div>
          </div>
        </div>
      )}

      {/* 10. COLLABORATIVE UPLOAD QUEUE MODAL (3 ALGORITHMS) */}
      <UploadQueueModal
        isOpen={isUploadOpen}
        onClose={() => closeOverlay("upload")}
        onSuccess={handleVideoQueued}
        prefillPackage={selectedUploadPackage}
        availablePackages={themePackages}
      />

      {/* 10B. ANTI-AI-SLOP 3-PLATFORM COMMENTS REPLY MODAL */}
      <CommentsReplyModal
        isOpen={isCommentsOpen}
        onClose={() => closeOverlay("comments")}
        comments={commentsList}
        onRefreshDashboard={() => fetchDashboard(false)}
      />

      {/* 10C. 6-AGENT WORKFLOW & CHIEF ENGINEER MORNING/AFTERNOON REPORT MODAL */}
      <ChiefWorkflowModal
        isOpen={isChiefOpen}
        onClose={() => closeOverlay("chief")}
        briefings={chiefBriefings}
        onRefreshDashboard={() => fetchDashboard(false)}
        onOpenBehavior={() => openOverlay({ kind: "lab" })}
        onOpenComments={() => openOverlay({ kind: "comments" })}
        onOpenUpload={handleOpenUploadBlank}
      />

      {/* 10D. TELEGRAM BOT 2-WAY WIZARD & 24/7 AUTOMATION MODAL */}
      <TelegramAutomationModal
        isOpen={isTelegramOpen}
        onClose={() => closeOverlay("telegram")}
      />

      {/* 11. PANDUAN SETUP CLOUD GRATIS RP 0 MODAL (SETUP_GRATIS_RP0.md) */}
      {isSetupGuideOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="setup-guide-title"
          onClick={() => closeOverlay("setup")}
        >
          <div
            className="max-h-[88dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-700 bg-[#0F172A] p-5 pb-safe-sheet text-slate-100 shadow-2xl sm:rounded-3xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
              <div className="min-w-0">
                <span className="text-[11px] font-bold tracking-wider text-emerald-400 uppercase">
                  100% Free-Tier Cloud Stack · Tanpa Kartu Kredit
                </span>
                <h2
                  id="setup-guide-title"
                  className="mt-0.5 text-base font-extrabold text-white sm:text-lg"
                >
                  Panduan Aktivasi Cloud 24/7 (Rp 0 / Bulan)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => closeOverlay("setup")}
                aria-label="Tutup panduan"
                className="shrink-0 rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <ol className="mt-4 space-y-3 text-xs leading-relaxed text-slate-200 sm:text-sm">
              <li className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
                <strong className="text-[#FFE45E]">
                  1. Database &amp; Gudang MP4 (Supabase Free):
                </strong>{" "}
                Buat project di Supabase tanpa kartu kredit, jalankan{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300">
                  supabase/schema.sql
                </code>{" "}
                di SQL Editor, dan salin{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300">
                  NEXT_PUBLIC_SUPABASE_URL
                </code>{" "}
                serta{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-sky-300">
                  NEXT_PUBLIC_SUPABASE_ANON_KEY
                </code>
                .
              </li>
              <li className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
                <strong className="text-violet-300">
                  2. Otak Riset &amp; Mesin Cron 24/7 (GitHub Actions + AI Studio):
                </strong>{" "}
                Ambil kunci gratis{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-violet-300">
                  GEMINI_API_KEY
                </code>{" "}
                di Google AI Studio serta token resmi YouTube Data API v3, Meta
                Graph Reels API, TikTok Content Posting API (mode{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-amber-200">
                  INBOX_DRAFT
                </code>{" "}
                /{" "}
                <code className="rounded bg-slate-800 px-1.5 py-0.5 text-emerald-300">
                  DIRECT_POST
                </code>
                ), dan Telegram Bot ke GitHub Secrets.
              </li>
              <li className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5">
                <strong className="text-sky-300">
                  3. Deploy 1-Klik &amp; Pasang PWA di HP (Vercel Hobby):
                </strong>{" "}
                Hubungkan repository GitHub ke Vercel gratis, lalu pilih{" "}
                <em>Add to Home Screen / Install App</em> di Chrome atau Safari
                HP. Halaman resmi{" "}
                <Link
                  href="/privacy"
                  className="text-sky-300 underline underline-offset-2"
                >
                  /privacy
                </Link>{" "}
                &amp;{" "}
                <Link
                  href="/terms"
                  className="text-sky-300 underline underline-offset-2"
                >
                  /terms
                </Link>{" "}
                otomatis aktif.
              </li>
            </ol>

            <p className="mt-4 rounded-2xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
              Ceklis lengkap 15 menit langkah demi langkah tersedia di berkas{" "}
              <code className="rounded bg-slate-900 px-1.5 py-0.5 font-bold text-white">
                SETUP_GRATIS_RP0.md
              </code>{" "}
              di folder utama proyek ini.
            </p>

            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => closeOverlay("setup")}
                className="rounded-xl bg-[#FFE45E] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                Siap, Mengerti!
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
 * 3D FLOATING DESK TAG (Name Pill, Activity, Thought Bubble, ! & Urgent Badges)
 * ========================================================================== */
function Tag({
  d,
  spot,
  idle,
  refFn,
  onOpen,
}: {
  d: DeskState;
  spot: boolean;
  idle: IdleSpot | null;
  refFn: (el: HTMLElement | null) => void;
  onOpen: () => void;
}) {
  const label = idle ? IDLE_LABEL[idle] : d.doing.label;
  const a = d.doing.activity;
  const think =
    a === "kerja"
      ? "</>"
      : a === "laporan"
        ? "•••"
        : a === "belajar"
          ? "📖"
          : idle === "kopi"
            ? "☕"
            : idle === "papan"
              ? "📌"
              : idle === "sofa"
                ? "💬"
                : null;

  return (
    <div
      className="ko-tag"
      ref={refFn}
      data-act={a}
      style={{ ["--agent" as string]: d.desk.color }}
    >
      <div className="ko-tag-in">
        {d.bubble && spot && a !== "pulang" && (
          <p className="ko-bubble">{d.bubble}</p>
        )}
        {think && !(d.bubble && spot) && (
          <span className="ko-think">{think}</span>
        )}
        <div className="ko-tag-row">
          <button type="button" className="ko-name" onClick={onOpen}>
            <span className="ko-dot" />
            <span>{d.agen.nama}</span>
            <span className="ko-name-act">{label}</span>
          </button>
          {d.waiting.length > 0 && (
            <button
              type="button"
              className="ko-bang"
              onClick={onOpen}
              aria-label={`${d.waiting.length} butir menunggu keputusan`}
            >
              !
            </button>
          )}
          {d.urgent.length > 0 && (
            <button
              type="button"
              onClick={onOpen}
              className="ko-urgent border-0 cursor-pointer"
              aria-label="Peringatan mendesak"
            >
              ⚠
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * RICH DARK-GLASS 3D AGENT DOSSIER MODAL
 * ========================================================================== */
function AgentDossierModal({
  deskState,
  idleSpot,
  agentCloud,
  laporan,
  screen,
  onClose,
  onOpenPrimaryDrawer,
  onOpenStats,
  onOpenSchedule,
}: {
  deskState: DeskState;
  idleSpot: IdleSpot | null;
  agentCloud?: AgentDesk;
  laporan?: Laporan;
  screen?: ScreenMetric;
  onClose: () => void;
  onOpenPrimaryDrawer: () => void;
  onOpenStats: () => void;
  onOpenSchedule: () => void;
}) {
  const roomMeta = RUANGAN.find((r) => r.key === deskState.agen.ruang);
  const currentNowLabel = idleSpot
    ? `${IDLE_LABEL[idleSpot]} (Siaga Kantor)`
    : deskState.doing.label;

  const isSocialAgent =
    deskState.desk.key === "tiktok" ||
    deskState.desk.key === "youtube" ||
    deskState.desk.key === "facebook";

  const primaryCtaLabel =
    deskState.desk.key === "chief"
      ? "Buka Alur & Laporan Chief"
      : deskState.desk.key === "behavior_lab"
        ? "Buka Studio Tema & Naskah"
        : deskState.desk.key === "uploader"
          ? "Buka Agen Upload 3 Medsos"
          : isSocialAgent
            ? "Buka Balas Komentar Manusia"
            : "Buka Statistik 3 Medsos";

  const fullSummary =
    laporan?.ringkasan ||
    agentCloud?.latestSummary ||
    deskState.bubble ||
    "Agen sedang aktif memantau metrik dan antrean Cloud 24/7.";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Dossier ${deskState.agen.nama}`}
      onClick={onClose}
    >
      <div
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/15 bg-[#120d26]/95 p-5 pb-safe-sheet text-slate-100 shadow-2xl backdrop-blur-xl sm:rounded-3xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex min-w-0 items-start gap-3">
            <span
              className="mt-1 h-4 w-4 shrink-0 rounded-full shadow-lg"
              style={{
                backgroundColor: deskState.desk.color,
                boxShadow: `0 0 0 5px ${deskState.desk.color}33`,
              }}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-extrabold text-white">
                  {deskState.agen.nama}
                </h3>
                {roomMeta && (
                  <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-slate-200 uppercase">
                    {roomMeta.label}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-300">
                {deskState.agen.tugas}
              </p>
              {agentCloud?.lastRunAt && (
                <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-slate-400">
                  <Clock className="h-3 w-3 text-emerald-400" />
                  <span>Sinkron Cloud: {agentCloud.lastRunAt}</span>
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dossier agen"
            className="shrink-0 rounded-xl border border-white/15 bg-white/5 p-2 text-slate-300 transition hover:bg-white/15 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Activity + KPI Strip */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5">
            <div className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              Aktivitas Saat Ini
            </div>
            <div className="mt-1 text-sm font-extrabold text-white">
              {currentNowLabel}
            </div>
            {agentCloud?.currentActivity && (
              <p className="mt-1 text-[11px] leading-snug text-slate-300">
                {agentCloud.currentActivity}
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-amber-400/25 bg-amber-400/10 p-3.5">
            <div className="text-[10px] font-bold tracking-wider text-amber-200/80 uppercase">
              {laporan?.angka?.[0]?.label ||
                agentCloud?.kpiLabel ||
                screen?.label ||
                "KPI Utama"}
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-2xl font-black text-[#ffe45e]">
                {screen?.value ||
                  laporan?.angka?.[0]?.nilai ||
                  agentCloud?.kpiValue ||
                  "—"}
              </span>
              {agentCloud?.kpiDelta && (
                <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300">
                  {agentCloud.kpiDelta}
                </span>
              )}
            </div>
            {screen?.label && (
              <p className="mt-1 text-[11px] text-amber-100/80">
                Layar 3D: {screen.label}
              </p>
            )}
          </div>
        </div>

        {/* Urgent Banner */}
        {deskState.urgent.length > 0 && (
          <div className="mt-3.5 flex items-center gap-2 rounded-2xl border border-rose-500/45 bg-rose-500/15 px-3.5 py-2.5 text-xs font-bold text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
            <span>Mendesak: {deskState.urgent.join(" · ")}</span>
          </div>
        )}

        {/* Summary Report */}
        <div className="mt-3.5 rounded-2xl border border-white/10 bg-slate-950/65 p-3.5">
          <div className="text-[11px] font-bold text-sky-300">
            Ringkasan Laporan Agen
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-200 sm:text-sm">
            {fullSummary}
          </p>
        </div>

        {/* Waiting Decisions */}
        {deskState.waiting.length > 0 && (
          <div className="mt-3.5 space-y-2">
            <div className="text-[11px] font-bold tracking-wider text-[#ffe45e] uppercase">
              ! Menunggu Keputusan Mahi ({deskState.waiting.length})
            </div>
            <ul className="space-y-1.5">
              {deskState.waiting.map((w, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-100"
                >
                  <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ffe45e]" />
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Action Items from Cloud Agent */}
        {agentCloud?.actionItems && agentCloud.actionItems.length > 0 && (
          <div className="mt-3.5 space-y-2">
            <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              Rekomendasi Taktis Berikutnya
            </div>
            <ul className="space-y-1.5">
              {agentCloud.actionItems.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-200"
                >
                  <span className="mt-0.5 font-bold text-emerald-400">•</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Footer 1-Click Drawer CTA */}
        <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-4">
          {deskState.desk.key === "chief" && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSchedule();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-400/15 px-3.5 py-2.5 text-xs font-bold text-[#ffe45e] transition hover:bg-amber-400/25"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Upload 3 Medsos
            </button>
          )}

          {isSocialAgent && (
            <button
              type="button"
              onClick={onOpenStats}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-400/15 px-3.5 py-2.5 text-xs font-bold text-sky-200 transition hover:bg-sky-400/25"
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Statistik 3 Medsos
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-bold text-slate-300 transition hover:bg-white/15 hover:text-white"
          >
            Tutup
          </button>

          <button
            type="button"
            onClick={onOpenPrimaryDrawer}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#ffe45e] px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-lg transition hover:bg-amber-300"
          >
            <span>{primaryCtaLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
 * SECTION DOCK HEADER & ACTION ROW (progressive disclosure menu)
 * ========================================================================== */
function DockPanelHeader({
  icon: Icon,
  title,
  summary,
  style,
  onClose,
}: {
  icon: typeof Video;
  title: string;
  summary: string;
  style: DockSectionStyle;
  onClose: () => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-white/10 px-3.5 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${style.tile}`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-white">{title}</h2>
          <p className="mt-0.5 text-[11px] leading-snug text-slate-400">
            {summary}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={`Tutup menu ${title}`}
        className="shrink-0 rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-400 transition hover:border-white/25 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function DockActionRow({
  icon: Icon,
  label,
  description,
  badge,
  style,
  onClick,
}: {
  icon: typeof Video;
  label: string;
  description: string;
  badge?: string;
  style: DockSectionStyle;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-2.5 rounded-2xl border border-white/10 bg-white/5 px-2.5 py-2.5 text-left transition hover:border-white/20 hover:bg-white/10 focus-visible:border-sky-400/60 focus-visible:outline-none"
    >
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-slate-950/40 ${style.rowIcon}`}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-extrabold text-white">{label}</span>
          {badge && (
            <span
              className={`rounded-full border px-1.5 py-0.5 text-[9px] font-bold ${style.badge}`}
            >
              {badge}
            </span>
          )}
        </span>
        <span className="mt-0.5 block text-[10px] leading-snug text-slate-400 sm:text-[11px]">
          {description}
        </span>
      </span>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition group-hover:translate-x-0.5 group-hover:text-white" />
    </button>
  );
}
