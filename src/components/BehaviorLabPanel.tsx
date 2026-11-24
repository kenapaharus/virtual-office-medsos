"use client";

import React, { useState } from "react";
import {
  Award,
  BookOpen,
  Brain,
  Check,
  Copy,
  ExternalLink,
  Flame,
  FlaskConical,
  Layers,
  Sparkles,
  TrendingUp,
  Video,
} from "lucide-react";
import type { BehaviorPlaybookRule, TrendIdea } from "@/lib/types";

interface BehaviorLabPanelProps {
  trends: TrendIdea[];
  playbook: BehaviorPlaybookRule[];
  onCreateFromTrend?: (trend: TrendIdea) => void;
}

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

export default function BehaviorLabPanel({
  trends,
  playbook,
  onCreateFromTrend,
}: BehaviorLabPanelProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sectionFilter, setSectionFilter] = useState<
    "all" | "trends" | "playbook"
  >("all");

  const copyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 2200);
    } catch {
      // Fallback for older webviews
      const textarea = document.createElement("textarea");
      textarea.value = value;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopiedId(key);
      setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 2200);
    }
  };

  return (
    <section className="space-y-6">
      {/* Lab Intro & Mobile Sub-Filter */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl border border-violet-500/25 bg-gradient-to-br from-[#161332] via-[#111A2E] to-[#0D1527] p-4 sm:flex-row sm:items-center sm:p-6">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/15 px-3 py-1 text-[11px] font-bold text-violet-200">
            <FlaskConical className="h-3.5 w-3.5 text-violet-300" />
            Lab Psikologi Penonton & Radar Tren Indonesia
          </div>
          <h2 className="text-lg font-extrabold text-white sm:text-xl">
            Rumus Retensi Berbasis Paper Ilmiah + Hook &ldquo;Kenapa kita harus...&rdquo;
          </h2>
          <p className="max-w-3xl text-xs leading-relaxed text-slate-300 sm:text-sm">
            Setiap pagi pukul 05:30 WIB, Cloud Lab menggabungkan lonjakan pencarian Indonesia
            dengan mekanisme kognitif dari jurnal terverifikasi (<em>Psychological Bulletin</em>,{" "}
            <em>Journal of Marketing Research</em>) menjadi ide siap produksi.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/75 p-1">
          {(
            [
              { id: "all", label: "Semua" },
              { id: "trends", label: `Tren (${trends.length})` },
              { id: "playbook", label: `Playbook (${playbook.length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionFilter(tab.id)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                sectionFilter === tab.id
                  ? "bg-violet-500 text-slate-950"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1: RADAR TREN INDONESIA */}
      {(sectionFilter === "all" || sectionFilter === "trends") && (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-[#FFE45E]" />
              <h3 className="text-base font-extrabold text-white sm:text-lg">
                Radar Tren Indonesia • {trends.length} Ide Siap Syuting Hari Ini
              </h3>
            </div>
            <span className="text-xs text-slate-400">
              Lengkap dengan Frame-1 Hook & Storyboard 4-Beat
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {trends.map((trend) => {
              const srcStyle = SOURCE_BADGE[trend.source];
              const hookCopyKey = `hook-${trend.id}`;
              const fullCopyKey = `full-${trend.id}`;
              const isHookCopied = copiedId === hookCopyKey;
              const isFullCopied = copiedId === fullCopyKey;

              const fullOutlineText = [
                `TOPIK: ${trend.trendTopic} (${trend.source} • ${trend.velocityLabel})`,
                `HOOK FRAME-1: ${trend.readyHook}`,
                `SUDUT PSIKOLOGI: ${trend.behaviorAngle}`,
                `STORYBOARD 4-BEAT:`,
                ...trend.outlineBeats.map((b, i) => `${i + 1}. ${b}`),
              ].join("\n");

              return (
                <article
                  key={trend.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-800/90 bg-[#111A2E] p-4 shadow-xl transition hover:border-slate-700 sm:p-5"
                >
                  <div>
                    {/* Source & Velocity Row */}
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

                    {/* Trend Topic */}
                    <h4 className="mt-3 text-base font-extrabold leading-snug text-white">
                      {trend.trendTopic}
                    </h4>

                    {/* Psychology Angle */}
                    <div className="mt-3 rounded-2xl border border-violet-500/20 bg-violet-950/25 p-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-violet-300">
                        <Brain className="h-3.5 w-3.5" />
                        Sudut Psikologi Penonton
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-200">
                        {trend.behaviorAngle}
                      </p>
                    </div>

                    {/* Signature "Kenapa kita harus..." Ready Hook + Copy */}
                    <div className="mt-3 rounded-2xl border border-[#FFE45E]/35 bg-amber-500/10 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-[#FFE45E] uppercase">
                          <Sparkles className="h-3 w-3" />
                          Signature Frame-1 Hook
                        </span>

                        <button
                          type="button"
                          onClick={() => copyText(hookCopyKey, trend.readyHook)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            isHookCopied
                              ? "bg-emerald-400 text-slate-950"
                              : "bg-[#FFE45E] text-slate-950 hover:bg-amber-300"
                          }`}
                        >
                          {isHookCopied ? (
                            <>
                              <Check className="h-3 w-3" />
                              Hook Disalin!
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Salin Hook
                            </>
                          )}
                        </button>
                      </div>

                      <p className="mt-2 text-sm font-bold leading-snug text-amber-50">
                        &ldquo;{trend.readyHook}&rdquo;
                      </p>
                    </div>

                    {/* 4-Beat Storyboard Outline */}
                    <div className="mt-4">
                      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                        <Layers className="h-3.5 w-3.5 text-sky-400" />
                        Alur Naskah 4-Beat
                      </div>
                      <ol className="space-y-2">
                        {trend.outlineBeats.map((beat, idx) => (
                          <li
                            key={`${trend.id}-beat-${idx}`}
                            className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-xs leading-relaxed text-slate-200"
                          >
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-slate-800 text-[10px] font-bold text-sky-300">
                              {idx + 1}
                            </span>
                            <span>{beat}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-800/80 pt-3.5">
                    <button
                      type="button"
                      onClick={() => copyText(fullCopyKey, fullOutlineText)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-slate-500 hover:text-white"
                    >
                      {isFullCopied ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          4-Beat Tersalin!
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Salin Paket 4-Beat
                        </>
                      )}
                    </button>

                    {onCreateFromTrend && (
                      <button
                        type="button"
                        onClick={() => onCreateFromTrend(trend)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-400/15 px-3 py-2 text-xs font-bold text-sky-200 transition hover:bg-sky-400/25"
                      >
                        <Video className="h-3.5 w-3.5" />
                        Antrekan
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: HUMAN BEHAVIOR PLAYBOOK (ACADEMIC CITATIONS) */}
      {(sectionFilter === "all" || sectionFilter === "playbook") && (
        <div className="space-y-3.5 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Award className="h-5 w-5 text-violet-400" />
              <h3 className="text-base font-extrabold text-white sm:text-lg">
                Human Behavior Playbook • Rumus Teruji & Jejak Paper Ilmiah
              </h3>
            </div>
            <span className="text-xs text-slate-400">
              Standar Riset Peer-Reviewed (DOI Terverifikasi)
            </span>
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
                    {/* Status & Win-Rate Lift */}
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

                    {/* Principle Name */}
                    <h4 className="mt-3 text-base font-extrabold leading-snug text-white">
                      {rule.principleName}
                    </h4>

                    {/* Confidence Score Bar */}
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
                            width: `${Math.min(100, Math.max(0, rule.confidenceScore))}%`,
                          }}
                        />
                      </div>
                    </div>

                    {/* Mechanism & Empirical Finding */}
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

                  {/* Academic Paper Citation Footer */}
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
