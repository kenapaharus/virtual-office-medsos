// Template oleh Maliki Saputra (@malikisaputra) — https://malikisaputra.biz.id
// Dikembangkan & diintegrasikan untuk Kantor AI 3 Medsos HQ + Lab Human Behavior (Mahi Studio)

import type { GayaId } from "./gaya/daftar";

export const KANTOR = {
  nama: "Kantor AI Medsos",
  subjudul: "Mahi Studio · TikTok · YT Shorts · FB Reels",
};

export const GAYA: GayaId = "asli";
export const TAMPIL_PEMILIH_GAYA = true;

export const RUANGAN = [
  { key: "distribusi", label: "Distribusi 3 Medsos", x0: -7, x1: -1.8, warna: "#e9d9c4", karpet: "#3a86ff" },
  { key: "komando", label: "Komando HQ", x0: -1.8, x1: 2, warna: "#efe3cf", karpet: "#f2b134" },
  { key: "lab", label: "Lab Behavior & Studio", x0: 2, x1: 7, warna: "#e3d6c6", karpet: "#8e6bd8" },
] as const;

export type RoomKey = (typeof RUANGAN)[number]["key"];

export interface Agen {
  key: string;
  nama: string;
  tugas: string;
  ruang: RoomKey;
  warna: string;
  x: number;
  z: number;
}

export const AGEN: Agen[] = [
  { key: "tiktok", nama: "Agen TikTok", tugas: "FYP, Hook 3s & Inbox/Direct Post", ruang: "distribusi", warna: "#00b4d8", x: -5.2, z: -1.4 },
  { key: "youtube", nama: "Agen YT Shorts", tugas: "Retention, Swiped Away & SEO #shorts", ruang: "distribusi", warna: "#e63946", x: -3.2, z: -1.4 },
  { key: "facebook", nama: "Agen FB Reels", tugas: "Share Komunitas & Meta Graph Reels", ruang: "distribusi", warna: "#2563eb", x: -4.2, z: 1.2 },
  { key: "chief", nama: "Chief Manager", tugas: "Koordinator 3 Medsos & Alert Telegram", ruang: "komando", warna: "#f2b134", x: 0.6, z: -0.2 },
  { key: "behavior_lab", nama: "Agen Behavior", tugas: "Riset Psikologi Penonton & Tren Harian", ruang: "lab", warna: "#8e6bd8", x: 3.6, z: -1.2 },
  { key: "uploader", nama: "Agen Scheduler", tugas: "Antrean Upload Cloud 24/7 (Laptop Mati)", ruang: "lab", warna: "#2a9d8f", x: 5.4, z: 0.8 },
];

export type Aktivitas = "kerja" | "laporan" | "belajar";

const SEMUA_HARI = [1, 2, 3, 4, 5, 6, 7];

export const JADWAL: {
  agen: string[] | "*";
  mulai: string;
  menit: number;
  hari: number[];
  aktivitas: Aktivitas;
  label: string;
}[] = [
  // Pagi: Riset tren & psikologi penonton + cek antrean pagi
  { agen: ["behavior_lab"], mulai: "05:30", menit: 180, hari: SEMUA_HARI, aktivitas: "belajar", label: "riset Google Trends & OpenAlex…" },
  { agen: ["chief"], mulai: "06:30", menit: 120, hari: SEMUA_HARI, aktivitas: "laporan", label: "rekap brief pagi ke HP…" },
  { agen: ["tiktok", "youtube"], mulai: "07:00", menit: 150, hari: SEMUA_HARI, aktivitas: "kerja", label: "audit hook & rasio swipe…" },
  { agen: ["uploader"], mulai: "07:30", menit: 120, hari: SEMUA_HARI, aktivitas: "kerja", label: "cek antrean cloud Supabase…" },

  // Siang & Sore: Staggered supaya sebagian mengetik fokus, 1-2 jalan ngopi / lihat Mission Board / sofa
  { agen: ["tiktok"], mulai: "10:00", menit: 180, hari: SEMUA_HARI, aktivitas: "kerja", label: "pantau velocity FYP & komentar…" },
  { agen: ["youtube"], mulai: "10:30", menit: 165, hari: SEMUA_HARI, aktivitas: "kerja", label: "tarik YouTube Analytics v3…" },
  { agen: ["facebook"], mulai: "11:00", menit: 180, hari: SEMUA_HARI, aktivitas: "kerja", label: "pantau share grup FB Reels…" },
  { agen: ["behavior_lab"], mulai: "12:30", menit: 160, hari: SEMUA_HARI, aktivitas: "kerja", label: "racik 3 hook Kenapa Kita Harus…" },
  { agen: ["chief", "uploader"], mulai: "13:30", menit: 165, hari: SEMUA_HARI, aktivitas: "kerja", label: "sinkron metrik 3 platform…" },
  { agen: ["tiktok", "facebook"], mulai: "14:30", menit: 150, hari: SEMUA_HARI, aktivitas: "kerja", label: "analisis jam ramai penonton…" },
  { agen: ["youtube", "behavior_lab"], mulai: "15:15", menit: 135, hari: SEMUA_HARI, aktivitas: "laporan", label: "evaluasi kurva retensi detik 12…" },

  // Prime-Time Upload & Laporan Malam
  { agen: ["uploader", "tiktok", "youtube", "facebook"], mulai: "17:30", menit: 120, hari: SEMUA_HARI, aktivitas: "kerja", label: "auto-publish slot prime-time…" },
  { agen: "*", mulai: "19:30", menit: 75, hari: SEMUA_HARI, aktivitas: "laporan", label: "menulis laporan harian 3 medsos…" },

  // Malam: Self-learning Human Behavior & Tren
  { agen: ["behavior_lab", "tiktok", "youtube", "chief"], mulai: "20:45", menit: 195, hari: SEMUA_HARI, aktivitas: "belajar", label: "belajar pola human behavior…" },
  { agen: ["facebook", "uploader"], mulai: "21:15", menit: 165, hari: SEMUA_HARI, aktivitas: "belajar", label: "eksperimen playbook esok hari…" },
];

export const JAM_KANTOR = { buka: "05:00", tutup: "23:59" };

export interface Laporan {
  ringkasan?: string;
  menunggu?: string[];
  mendesak?: string[];
  angka?: { label: string; nilai: string }[];
}

export const DEFAULT_LAPORAN: Record<string, Laporan> = {
  tiktok: {
    ringkasan: "Hook Frame-1 'Kenapa kita harus...' menahan 84.1% penonton di 3 detik pertama; 41 komentar tanya topik jalan tol.",
    menunggu: ["Jadikan komentar 'sumur resapan tol' video besok?"],
    angka: [{ label: "Views TikTok", nilai: "48.2K" }],
  },
  youtube: {
    ringkasan: "Rasio Viewed vs Swiped Away tembus 78.4% (di atas ambang distribusi algoritma Shorts 73%).",
    angka: [{ label: "Viewed Ratio", nilai: "78.4%" }],
  },
  facebook: {
    ringkasan: "1.180 share organik di grup warga; penutup '3 penyebab praktis' mendongkrak share 2.4x lipat.",
    angka: [{ label: "Total Share", nilai: "2.41K" }],
  },
  chief: {
    ringkasan: "Total 84.6K views lintas 3 platform (+34.8%). Semua cron GitHub Actions 24/7 berjalan normal saat laptop mati.",
    menunggu: ["Review jadwal tayang Underpass 18:30 WIB"],
    angka: [{ label: "Views 7 Hari", nilai: "84.6K" }],
  },
  behavior_lab: {
    ringkasan: "Tren musim hujan naik +320% di ID; dipadukan efek Everyday Anomaly (Loewenstein 1994) untuk 3 draf hook baru.",
    menunggu: ["Pilih 1 dari 3 hook tren hari ini"],
    angka: [{ label: "Rumus Teruji", nilai: "12 pola" }],
  },
  uploader: {
    ringkasan: "1 video MP4 siap di antrean Cloud Supabase Storage; otomatis hapus file usai tayang agar kuota 1GB tetap kosong.",
    angka: [{ label: "Antrean Cloud", nilai: "1 video" }],
  },
};

export const LAPORAN: Record<string, Laporan> = DEFAULT_LAPORAN;

export const BABAK = [
  { dari: "06:00", sampai: "09:00", detik: 10, judul: "Pagi · Riset Tren & Human Behavior" },
  { dari: "13:30", sampai: "16:30", detik: 10, judul: "Siang · Pantau Views, Retention & Antrean" },
  { dari: "19:45", sampai: "21:30", detik: 10, judul: "Malam · Laporan 3 Medsos & Belajar Mandiri" },
];
