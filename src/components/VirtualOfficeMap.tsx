"use client";

import React, { useRef, useState } from "react";
import {
  Activity,
  ArrowUpRight,
  Brain,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  Crown,
  Flame,
  Radio,
  Share2,
  Sparkles,
  Tv,
  Video,
} from "lucide-react";
import type { AgentDesk, AgentId } from "@/lib/types";

interface VirtualOfficeMapProps {
  agents: AgentDesk[];
  onNavigateTab?: (tab: "office" | "lab" | "videos") => void;
  onOpenUploadModal?: () => void;
}

const STATUS_META: Record<
  AgentDesk["status"],
  { label: string; dotClass: string; pillClass: string }
> = {
  working: {
    label: "Working",
    dotClass: "bg-emerald-400",
    pillClass:
      "border-emerald-500/35 bg-emerald-500/15 text-emerald-300",
  },
  analyzing: {
    label: "Analyzing",
    dotClass: "bg-amber-400",
    pillClass: "border-amber-500/35 bg-amber-500/15 text-amber-200",
  },
  standby: {
    label: "Standby",
    dotClass: "bg-sky-400",
    pillClass: "border-sky-500/35 bg-sky-500/15 text-sky-200",
  },
};

const ROOM_THEME: Record<
  AgentId,
  {
    zoneCode: string;
    roomLabel: string;
    borderSelected: string;
    glowStyle: string;
    accentText: string;
    accentBg: string;
  }
> = {
  chief: {
    zoneCode: "HQ-01 • RUANG UTAMA",
    roomLabel: "Executive Command Glass Room",
    borderSelected: "border-[#FFE45E]/80 ring-2 ring-[#FFE45E]/25",
    glowStyle:
      "radial-gradient(circle at 50% 0%, rgba(255,228,94,0.18), rgba(15,23,42,0.92) 72%)",
    accentText: "text-[#FFE45E]",
    accentBg: "bg-[#FFE45E]/15 border-[#FFE45E]/35 text-[#FFE45E]",
  },
  tiktok: {
    zoneCode: "ST-02 • SAYAP KIRI ATAS",
    roomLabel: "Cyan FYP & Hook Studio",
    borderSelected: "border-sky-400/80 ring-2 ring-sky-400/25",
    glowStyle:
      "radial-gradient(circle at 20% 0%, rgba(56,189,248,0.20), rgba(15,23,42,0.92) 72%)",
    accentText: "text-sky-300",
    accentBg: "bg-sky-400/15 border-sky-400/35 text-sky-300",
  },
  youtube: {
    zoneCode: "AN-03 • SAYAP KANAN ATAS",
    roomLabel: "Red Retention & SEO Desk",
    borderSelected: "border-red-400/80 ring-2 ring-red-400/25",
    glowStyle:
      "radial-gradient(circle at 80% 0%, rgba(239,68,68,0.20), rgba(15,23,42,0.92) 72%)",
    accentText: "text-red-300",
    accentBg: "bg-red-500/15 border-red-500/35 text-red-300",
  },
  facebook: {
    zoneCode: "CM-04 • SAYAP KIRI BAWAH",
    roomLabel: "Blue Community & Share Lounge",
    borderSelected: "border-blue-400/80 ring-2 ring-blue-400/25",
    glowStyle:
      "radial-gradient(circle at 20% 100%, rgba(96,165,250,0.20), rgba(15,23,42,0.92) 72%)",
    accentText: "text-blue-300",
    accentBg: "bg-blue-500/15 border-blue-400/35 text-blue-300",
  },
  behavior_lab: {
    zoneCode: "LB-05 • SAYAP KANAN BAWAH",
    roomLabel: "Violet Psychology & Trend Radar Lab",
    borderSelected: "border-violet-400/80 ring-2 ring-violet-400/25",
    glowStyle:
      "radial-gradient(circle at 80% 100%, rgba(167,139,250,0.22), rgba(15,23,42,0.92) 72%)",
    accentText: "text-violet-300",
    accentBg: "bg-violet-500/15 border-violet-400/35 text-violet-300",
  },
};

function getAgentIcon(id: AgentId) {
  switch (id) {
    case "chief":
      return Crown;
    case "tiktok":
      return Video;
    case "youtube":
      return Tv;
    case "facebook":
      return Share2;
    case "behavior_lab":
      return Brain;
  }
}

function MiniStickmanDeskSvg({
  id,
  color,
  status,
}: {
  id: AgentId;
  color: string;
  status: AgentDesk["status"];
}) {
  const isActive = status === "working" || status === "analyzing";

  return (
    <svg
      viewBox="0 0 180 104"
      className="h-24 w-full select-none overflow-visible"
      aria-hidden="true"
    >
      {/* Cozy rug / floor shadow */}
      <ellipse
        cx="90"
        cy="92"
        rx="68"
        ry="9"
        fill={color}
        fillOpacity="0.12"
      />

      {/* Room-specific background props */}
      {id === "behavior_lab" && (
        <g>
          {/* Glowing Academic Bookshelf */}
          <rect
            x="12"
            y="18"
            width="34"
            height="62"
            rx="4"
            fill="#1E1B4B"
            stroke="#A78BFA"
            strokeOpacity="0.5"
            strokeWidth="1.2"
          />
          <rect x="16" y="24" width="6" height="14" rx="1" fill="#C4B5FD" />
          <rect x="24" y="26" width="5" height="12" rx="1" fill="#FDE047" />
          <rect x="31" y="23" width="8" height="15" rx="1" fill="#38BDF8" />
          <line
            x1="14"
            y1="41"
            x2="44"
            y2="41"
            stroke="#A78BFA"
            strokeOpacity="0.4"
          />
          <rect x="16" y="45" width="7" height="13" rx="1" fill="#F472B6" />
          <rect x="25" y="47" width="9" height="11" rx="1" fill="#A78BFA" />
          <rect x="36" y="44" width="5" height="14" rx="1" fill="#34D399" />

          {/* Animated Trend Radar Dish */}
          <g transform="translate(150, 32)">
            <circle
              cx="0"
              cy="0"
              r="16"
              fill="#1E1B4B"
              stroke="#A78BFA"
              strokeOpacity="0.65"
              strokeWidth="1.4"
            />
            <circle
              cx="0"
              cy="0"
              r="9"
              fill="none"
              stroke="#A78BFA"
              strokeOpacity="0.3"
              strokeDasharray="2 2"
            />
            <g className="animate-radar">
              <line
                x1="0"
                y1="0"
                x2="13"
                y2="-7"
                stroke="#DDD6FE"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              <circle cx="8" cy="-4" r="2" fill="#34D399" />
            </g>
          </g>
        </g>
      )}

      {id === "chief" && (
        <g>
          {/* Warm Ghibli Hanging Lantern */}
          <line
            x1="28"
            y1="4"
            x2="28"
            y2="20"
            stroke="#94A3B8"
            strokeWidth="1.2"
          />
          <circle
            cx="28"
            cy="26"
            r="11"
            fill="#FFE45E"
            fillOpacity="0.22"
            className="animate-lantern"
          />
          <rect
            x="23"
            y="20"
            width="10"
            height="12"
            rx="3"
            fill="#FEF08A"
            stroke="#F59E0B"
            strokeWidth="1"
          />
          {/* Potted Ghibli Leaf Plant */}
          <rect x="144" y="64" width="14" height="14" rx="3" fill="#92400E" />
          <path
            d="M151 64 C143 56, 143 46, 150 44 C151 52, 151 58, 151 64 Z"
            fill="#34D399"
          />
          <path
            d="M151 64 C159 56, 161 47, 154 43 C152 51, 152 58, 151 64 Z"
            fill="#10B981"
          />
        </g>
      )}

      {id === "tiktok" && (
        <g>
          {/* Studio Ring Light */}
          <circle
            cx="28"
            cy="36"
            r="11"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2.5"
            strokeOpacity="0.85"
          />
          <line
            x1="28"
            y1="47"
            x2="28"
            y2="78"
            stroke="#475569"
            strokeWidth="2"
          />
          <line
            x1="20"
            y1="78"
            x2="36"
            y2="78"
            stroke="#475569"
            strokeWidth="2"
          />
        </g>
      )}

      {id === "youtube" && (
        <g>
          {/* Red Play Wall Plaque */}
          <rect
            x="18"
            y="22"
            width="28"
            height="20"
            rx="5"
            fill="#450A0A"
            stroke="#EF4444"
            strokeOpacity="0.7"
            strokeWidth="1.3"
          />
          <polygon points="29,28 29,36 37,32" fill="#FCA5A5" />
        </g>
      )}

      {id === "facebook" && (
        <g>
          {/* Community Share Nodes */}
          <circle cx="24" cy="30" r="4" fill="#60A5FA" fillOpacity="0.8" />
          <circle cx="38" cy="22" r="3.5" fill="#93C5FD" fillOpacity="0.8" />
          <circle cx="39" cy="39" r="3.5" fill="#38BDF8" fillOpacity="0.8" />
          <line
            x1="24"
            y1="30"
            x2="38"
            y2="22"
            stroke="#60A5FA"
            strokeWidth="1.2"
          />
          <line
            x1="24"
            y1="30"
            x2="39"
            y2="39"
            stroke="#60A5FA"
            strokeWidth="1.2"
          />
        </g>
      )}

      {/* Animated Stickman Character behind/at Desk */}
      <g className={isActive ? "animate-avatar-work" : "animate-float-slow"}>
        {/* Head */}
        <circle
          cx="76"
          cy="36"
          r="11.5"
          fill="#0F172A"
          stroke="#F8FAFC"
          strokeWidth="2.2"
        />
        {/* Cute Eyes */}
        <circle cx="73" cy="35" r="1.5" fill="#F8FAFC" />
        <circle cx="80" cy="35" r="1.5" fill="#F8FAFC" />
        {/* Subtle Blush */}
        <circle cx="70" cy="38" r="1.8" fill={color} fillOpacity="0.55" />
        <circle cx="83" cy="38" r="1.8" fill={color} fillOpacity="0.55" />

        {/* Agent Headgear */}
        {id === "chief" && (
          <polygon
            points="68,25 72,18 76,23 80,18 84,25"
            fill="#FFE45E"
            stroke="#F59E0B"
            strokeWidth="0.8"
          />
        )}
        {id === "tiktok" && (
          <path
            d="M64 36 A12 12 0 0 1 88 36"
            fill="none"
            stroke="#38BDF8"
            strokeWidth="2.6"
          />
        )}
        {id === "behavior_lab" && (
          <g stroke="#C4B5FD" strokeWidth="1.4" fill="none">
            <rect x="69" y="32" width="6" height="4.5" rx="1" />
            <rect x="77" y="32" width="6" height="4.5" rx="1" />
          </g>
        )}

        {/* Torso */}
        <line
          x1="76"
          y1="48"
          x2="76"
          y2="69"
          stroke="#F8FAFC"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        {/* Typing Arms reaching to desk */}
        <path
          d="M76 53 L64 64 L71 67"
          fill="none"
          stroke="#F8FAFC"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M76 53 L90 63 L98 65"
          fill="none"
          stroke="#F8FAFC"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Warm Studio Wooden/Sleek Desk */}
      <rect
        x="46"
        y="68"
        width="92"
        height="7"
        rx="3.5"
        fill="#1E293B"
        stroke={color}
        strokeOpacity="0.65"
        strokeWidth="1.3"
      />
      <line
        x1="56"
        y1="75"
        x2="56"
        y2="91"
        stroke="#334155"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <line
        x1="128"
        y1="75"
        x2="128"
        y2="91"
        stroke="#334155"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Glowing Monitor on Desk */}
      <g>
        <rect
          x="96"
          y="44"
          width="34"
          height="21"
          rx="3.5"
          fill="#090D16"
          stroke={color}
          strokeWidth="1.6"
        />
        {/* Screen Content Wave / Bars */}
        <polyline
          points="101,58 107,53 113,55 119,49 125,51"
          fill="none"
          stroke={color}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <line
          x1="113"
          y1="65"
          x2="113"
          y2="68"
          stroke="#64748B"
          strokeWidth="2.4"
        />
        {/* Warm Coffee Mug */}
        <rect x="54" y="61" width="7" height="7" rx="1.5" fill="#F8FAFC" />
        <path
          d="M57 58 Q59 55 57 53"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1"
          strokeLinecap="round"
        />
      </g>
    </svg>
  );
}

export default function VirtualOfficeMap({
  agents,
  onNavigateTab,
  onOpenUploadModal,
}: VirtualOfficeMapProps) {
  const [selectedId, setSelectedId] = useState<AgentId>("chief");
  const [completedActions, setCompletedActions] = useState<
    Record<string, boolean>
  >({});
  const detailRef = useRef<HTMLDivElement | null>(null);

  const agentById = (id: AgentId): AgentDesk | undefined =>
    agents.find((a) => a.id === id);

  const selectedAgent =
    agentById(selectedId) ?? agents[0];

  const handleSelectRoom = (id: AgentId, scrollOnMobile = false) => {
    setSelectedId(id);
    if (
      scrollOnMobile &&
      typeof window !== "undefined" &&
      window.innerWidth < 1024 &&
      detailRef.current
    ) {
      setTimeout(() => {
        detailRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 80);
    }
  };

  const toggleActionItem = (key: string) => {
    setCompletedActions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const renderRoomCard = (agent: AgentDesk | undefined, isCenter = false) => {
    if (!agent) return null;
    const isSelected = selectedAgent?.id === agent.id;
    const statusInfo = STATUS_META[agent.status];
    const roomTheme = ROOM_THEME[agent.id];
    const IconComp = getAgentIcon(agent.id);

    return (
      <button
        key={agent.id}
        type="button"
        onClick={() => handleSelectRoom(agent.id, true)}
        style={{ background: roomTheme.glowStyle }}
        className={`group relative flex w-full flex-col justify-between rounded-2xl border p-3.5 text-left transition-all duration-200 sm:p-4 ${
          isSelected
            ? `${roomTheme.borderSelected} shadow-lg shadow-black/40`
            : "border-slate-800/90 hover:border-slate-600/80 hover:-translate-y-0.5"
        } ${isCenter ? "md:px-5" : ""}`}
      >
        {/* Top Architectural Zone Code & Status Pill */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
            <IconComp className={`h-3.5 w-3.5 ${roomTheme.accentText}`} />
            {roomTheme.zoneCode}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusInfo.pillClass}`}
          >
            <span className="relative flex h-2 w-2">
              {agent.status !== "standby" && (
                <span
                  className={`animate-soft-ping absolute inline-flex h-full w-full rounded-full ${statusInfo.dotClass}`}
                />
              )}
              <span
                className={`relative inline-flex h-2 w-2 rounded-full ${statusInfo.dotClass}`}
              />
            </span>
            {statusInfo.label}
          </span>
        </div>

        {/* Agent Name + KPI Pill Row */}
        <div className="mt-2 flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-50 sm:text-base">
              {agent.name}
            </h3>
            <p className="text-xs text-slate-400">{agent.role}</p>
          </div>

          <div className="shrink-0 rounded-xl border border-slate-700/70 bg-slate-950/80 px-2.5 py-1 text-right">
            <div className="text-[10px] font-medium text-slate-400">
              {agent.kpiLabel}
            </div>
            <div className="flex items-center justify-end gap-1">
              <span className="text-xs font-extrabold text-slate-50 sm:text-sm">
                {agent.kpiValue}
              </span>
              <span className="text-[10px] font-bold text-emerald-400">
                {agent.kpiDelta}
              </span>
            </div>
          </div>
        </div>

        {/* Cute Animated Stickman Desk Illustration */}
        <div className="my-1">
          <MiniStickmanDeskSvg
            id={agent.id}
            color={agent.badgeColor}
            status={agent.status}
          />
        </div>

        {/* Live Speech / Activity Bubble */}
        <div className="relative rounded-xl border border-slate-700/60 bg-slate-950/85 px-3 py-2">
          <div
            className=" -top-1.5 left-6 absolute h-2.5 w-2.5 rotate-45 border-t border-l border-slate-700/60 bg-slate-950"
            aria-hidden="true"
          />
          <p className="line-clamp-2 text-xs leading-relaxed text-slate-200">
            <span className={`mr-1.5 font-bold ${roomTheme.accentText}`}>
              ● Live:
            </span>
            {agent.currentActivity}
          </p>
        </div>
      </button>
    );
  };

  if (!selectedAgent) return null;

  const selectedTheme = ROOM_THEME[selectedAgent.id];
  const selectedStatus = STATUS_META[selectedAgent.status];
  const SelectedIcon = getAgentIcon(selectedAgent.id);

  return (
    <section className="space-y-4">
      {/* Quick Mobile/Desktop Room Selector Strip */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {agents.map((agent) => {
          const active = agent.id === selectedAgent.id;
          const Icon = getAgentIcon(agent.id);
          return (
            <button
              key={agent.id}
              type="button"
              onClick={() => handleSelectRoom(agent.id, false)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                active
                  ? "border-slate-500 bg-slate-800/95 text-white shadow-sm"
                  : "border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-200"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: agent.badgeColor }}
              />
              <Icon className="h-3.5 w-3.5" />
              <span>{agent.name}</span>
            </button>
          );
        })}
      </div>

      {/* Main Split Grid: 2D Floorplan HQ (Left 7 cols) + Agent Report Inspector (Right 5 cols) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* 2D Interactive Floorplan Blueprint */}
        <div className="floorplan-grid relative overflow-hidden rounded-3xl border border-slate-800/90 bg-[#0D1527] p-3.5 shadow-2xl sm:p-5 lg:col-span-7">
          {/* Floorplan Top Header */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-[#FFE45E]">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-100 sm:text-base">
                  Denah 2D Virtual Office • 5 Ruangan Agent
                </h2>
                <p className="text-[11px] text-slate-400">
                  Klik ruangan mana saja untuk membuka Laporan Kerja & Action Items
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Working
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-amber-400" />
                Analyzing
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                Standby
              </span>
            </div>
          </div>

          {/* Top Wing: TikTok Studio + YouTube Shorts Analytics */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {renderRoomCard(agentById("tiktok"))}
            {renderRoomCard(agentById("youtube"))}
          </div>

          {/* Architectural Corridor Connector (Top -> Chief HQ) */}
          <div
            className="my-2.5 hidden items-center justify-center gap-3 sm:flex"
            aria-hidden="true"
          >
            <div className="h-4 w-px bg-gradient-to-b from-sky-400/50 to-amber-300/60" />
            <span className="rounded-full border border-slate-800 bg-slate-950/90 px-3 py-0.5 text-[10px] font-medium tracking-wider text-slate-400 uppercase">
              Koridor Sinkronisasi Data Lintas Platform
            </span>
            <div className="h-4 w-px bg-gradient-to-b from-red-400/50 to-amber-300/60" />
          </div>

          {/* Center Executive Room: Chief Manager HQ */}
          <div className="my-3 sm:my-0">
            {renderRoomCard(agentById("chief"), true)}
          </div>

          {/* Architectural Corridor Connector (Chief HQ -> Bottom Wing) */}
          <div
            className="my-2.5 hidden items-center justify-center gap-3 sm:flex"
            aria-hidden="true"
          >
            <div className="h-4 w-px bg-gradient-to-b from-amber-300/60 to-blue-400/50" />
            <span className="rounded-full border border-slate-800 bg-slate-950/90 px-3 py-0.5 text-[10px] font-medium tracking-wider text-slate-400 uppercase">
              Jalur Riset Psikologi & Distribusi Komunitas
            </span>
            <div className="h-4 w-px bg-gradient-to-b from-amber-300/60 to-violet-400/60" />
          </div>

          {/* Bottom Wing: Facebook Reels + Lab Human Behavior & Tren */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {renderRoomCard(agentById("facebook"))}
            {renderRoomCard(agentById("behavior_lab"))}
          </div>
        </div>

        {/* Right Panel: Selected Agent Laporan Kerja & Action Items */}
        <div
          ref={detailRef}
          className="rounded-3xl border border-slate-800/90 bg-[#111A2E] p-4 shadow-2xl sm:p-6 lg:sticky lg:top-20 lg:col-span-5"
        >
          {/* Agent Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-start gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border"
                style={{
                  borderColor: `${selectedAgent.badgeColor}55`,
                  backgroundColor: `${selectedAgent.badgeColor}18`,
                  color: selectedAgent.badgeColor,
                }}
              >
                <SelectedIcon className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    {selectedTheme.roomLabel}
                  </span>
                </div>
                <h3 className="mt-0.5 text-lg font-extrabold text-white">
                  {selectedAgent.name}
                </h3>
                <p className="text-xs text-slate-300">{selectedAgent.role}</p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${selectedStatus.pillClass}`}
            >
              <span
                className={`h-2 w-2 rounded-full ${selectedStatus.dotClass}`}
              />
              {selectedStatus.label}
            </span>
          </div>

          {/* Last Cloud Run + Primary KPI Strip */}
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-slate-800 bg-slate-950/65 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <Activity className="h-3.5 w-3.5 text-sky-400" />
                {selectedAgent.kpiLabel}
              </div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-2xl font-extrabold text-white">
                  {selectedAgent.kpiValue}
                </span>
                <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-xs font-bold text-emerald-300">
                  {selectedAgent.kpiDelta}
                </span>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-950/65 p-3.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
                <Clock className="h-3.5 w-3.5 text-amber-300" />
                Eksekusi Terakhir
              </div>
              <p className="mt-1.5 text-xs font-semibold leading-snug text-slate-200">
                {selectedAgent.lastRunAt}
              </p>
            </div>
          </div>

          {/* Current Live Activity */}
          <div className="mt-4 rounded-2xl border border-slate-800 bg-slate-950/65 p-3.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
              <Radio className="h-3.5 w-3.5 text-emerald-400" />
              Aktivitas Meja Saat Ini
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200 sm:text-sm">
              {selectedAgent.currentActivity}
            </p>
          </div>

          {/* Laporan Kerja Terbaru */}
          <div className="mt-4">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-300 uppercase">
              <Sparkles className="h-3.5 w-3.5 text-[#FFE45E]" />
              Laporan Kerja & Analisis Terbaru
            </div>
            <div
              className="rounded-2xl border border-slate-800/90 bg-slate-900/75 p-4 text-xs leading-relaxed text-slate-200 sm:text-sm"
              style={{
                borderLeftWidth: "4px",
                borderLeftColor: selectedAgent.badgeColor,
              }}
            >
              {selectedAgent.latestSummary}
            </div>
          </div>

          {/* Interactive Action Items Checklist */}
          <div className="mt-5">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-300 uppercase">
                <Flame className="h-3.5 w-3.5 text-amber-400" />
                Action Items Prioritas ({selectedAgent.actionItems.length})
              </span>
              <span className="text-[11px] text-slate-400">
                Klik untuk tandai selesai
              </span>
            </div>

            <div className="space-y-2">
              {selectedAgent.actionItems.map((item, idx) => {
                const key = `${selectedAgent.id}-${idx}`;
                const checked = Boolean(completedActions[key]);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleActionItem(key)}
                    className={`flex w-full items-start gap-2.5 rounded-xl border p-3 text-left text-xs transition sm:text-sm ${
                      checked
                        ? "border-emerald-500/30 bg-emerald-950/20 text-slate-400 line-through"
                        : "border-slate-800 bg-slate-950/60 text-slate-100 hover:border-slate-700"
                    }`}
                  >
                    {checked ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <span className="leading-relaxed">{item}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Contextual Shortcut CTA */}
          <div className="mt-5 flex flex-wrap gap-2.5 border-t border-slate-800 pt-4">
            {selectedAgent.id === "behavior_lab" && onNavigateTab && (
              <button
                type="button"
                onClick={() => onNavigateTab("lab")}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-violet-500 px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-violet-400"
              >
                <Brain className="h-4 w-4" />
                Buka Radar Tren & Playbook Lengkap
                <ArrowUpRight className="h-4 w-4" />
              </button>
            )}

            {selectedAgent.id !== "behavior_lab" && onOpenUploadModal && (
              <button
                type="button"
                onClick={onOpenUploadModal}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#FFE45E] px-4 py-2.5 text-xs font-bold text-slate-950 transition hover:bg-amber-300"
              >
                <Video className="h-4 w-4" />
                Jadwalkan Video ke Cloud Queue
              </button>
            )}

            {onNavigateTab && (
              <button
                type="button"
                onClick={() =>
                  onNavigateTab(
                    selectedAgent.id === "behavior_lab" ? "videos" : "lab"
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
              >
                {selectedAgent.id === "behavior_lab"
                  ? "Cek Performa Video"
                  : "Intip Ide Tren Hari Ini"}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
