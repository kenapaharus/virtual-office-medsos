// Template oleh Maliki Saputra (@malikisaputra) — https://malikisaputra.biz.id

import { AGEN, BABAK, DEFAULT_LAPORAN, JADWAL, JAM_KANTOR, type Agen, type Laporan, type RoomKey } from "./config";

export type Activity = "kerja" | "laporan" | "belajar" | "siaga" | "pulang";
export interface Doing {
  activity: Activity;
  label: string;
}
export interface Desk {
  key: string;
  room: RoomKey;
  color: string;
  x: number;
  z: number;
}
export interface DeskState {
  desk: Desk;
  agen: Agen;
  doing: Doing;
  bubble: string | null;
  waiting: string[];
  urgent: string[];
}

export const toMin = (hm: string) => {
  const [h, m] = hm.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

export const isoDay = (d: Date) => (d.getDay() === 0 ? 7 : d.getDay());

export function agentDoing(key: string, hari: number, time: string, selaluKerja = true): Doing {
  const wd = selaluKerja && hari > 5 ? 4 : hari;
  const t = toMin(time);
  for (const j of JADWAL) {
    if (j.agen !== "*" && !j.agen.includes(key)) continue;
    if (!j.hari.includes(wd)) continue;
    const s = toMin(j.mulai);
    if (t >= s && t < s + j.menit) return { activity: j.aktivitas, label: j.label };
  }
  if (t >= toMin(JAM_KANTOR.buka) && t <= toMin(JAM_KANTOR.tutup)) {
    return { activity: "siaga", label: "keliling kantor & pantau" };
  }
  return { activity: "siaga", label: "jaga shift cloud 24/7" };
}

export const isNight = (time: string) => toMin(time) >= toMin("18:30") || toMin(time) < toMin("06:00");

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, "")}…`);

export function officeDesks(
  hari: number,
  time: string,
  selaluKerja = true,
  customLaporan?: Record<string, Laporan>,
): DeskState[] {
  const src = customLaporan ?? DEFAULT_LAPORAN;
  return AGEN.map((a) => {
    const r = src[a.key] ?? DEFAULT_LAPORAN[a.key] ?? {};
    return {
      desk: { key: a.key, room: a.ruang, color: a.warna, x: a.x, z: a.z },
      agen: a,
      doing: agentDoing(a.key, hari, time, selaluKerja),
      bubble: r.ringkasan ? clip(r.ringkasan, 115) : null,
      waiting: r.menunggu ?? [],
      urgent: r.mendesak ?? [],
    };
  });
}

export function missionBoard(
  desks: readonly DeskState[],
  customLaporan?: Record<string, Laporan>,
) {
  const src = customLaporan ?? DEFAULT_LAPORAN;
  return {
    items: desks.flatMap((d) =>
      d.waiting.map((text) => ({ key: d.agen.key, name: d.agen.nama, color: d.agen.warna, text })),
    ),
    metrics: desks.flatMap((d) =>
      (src[d.agen.key]?.angka ?? DEFAULT_LAPORAN[d.agen.key]?.angka ?? []).map((m) => ({
        ...m,
        name: d.agen.nama,
      })),
    ),
  };
}

export const LAPSE_SECONDS = BABAK.reduce((n, a) => n + a.detik, 0);

export function lapseAt(t: number): { time: string; act: number; title: string; inAct: number } {
  let s = ((t % LAPSE_SECONDS) + LAPSE_SECONDS) % LAPSE_SECONDS;
  for (let i = 0; i < BABAK.length; i++) {
    const a = BABAK[i]!;
    if (s < a.detik || i === BABAK.length - 1) {
      const m = Math.min(
        Math.floor(toMin(a.dari) + Math.min(1, s / a.detik) * (toMin(a.sampai) - toMin(a.dari))),
        toMin(a.sampai),
      );
      return {
        time: `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
        act: i,
        title: a.judul,
        inAct: s,
      };
    }
    s -= a.detik;
  }
  return { time: BABAK[0]!.dari, act: 0, title: BABAK[0]!.judul, inAct: 0 };
}

export type IdleSpot = "meja" | "papan" | "kopi" | "sofa";
export const IDLE_LABEL: Record<IdleSpot, string> = {
  meja: "pantau dashboard",
  papan: "cek Mission Board",
  kopi: "ngopi sebentar",
  sofa: "diskusi tren di sofa",
};
const SPOTS: readonly IdleSpot[] = ["papan", "kopi", "sofa"];

export function idleAt(key: string, t: number): { spot: IdleSpot; k: number; walking: boolean } {
  const i = Math.max(0, AGEN.findIndex((a) => a.key === key));
  const shifted = t + i * 5.3;
  const cycle = ((shifted % 16) + 16) % 16;
  const n = Math.floor(shifted / 16);
  const spot = SPOTS[(((n + i) % 3) + 3) % 3]!;
  const ease = (x: number) => x * x * (3 - 2 * x);
  if (cycle < 2.5) return { spot, k: ease(cycle / 2.5), walking: true };
  if (cycle < 8) return { spot, k: 1, walking: false };
  if (cycle < 10.5) return { spot, k: 1 - ease((cycle - 8) / 2.5), walking: true };
  return { spot: "meja", k: 0, walking: false };
}

export function params(q: URLSearchParams) {
  const jam = q.get("jam");
  return {
    lapse: q.get("timelapse") === "1",
    rec: q.get("rekam") === "1",
    time: jam && /^([01]\d|2[0-3])[:.][0-5]\d$/.test(jam) ? jam.replace(".", ":") : null,
    alwaysWork: q.get("libur") !== "1",
  };
}
