import { createClient } from "@supabase/supabase-js";
import type { DashboardPayload } from "./types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes("your-project.supabase.co");

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export const SEED_DASHBOARD_DATA: DashboardPayload = {
  isLiveSupabase: false,
  updatedAt: "2026-11-24T13:30:00+07:00",
  totals: {
    views7d: 84620,
    viewsDeltaPct: 34.8,
    avgRetentionPct: 77.4,
    totalShares7d: 2410,
    queuedVideos: 1,
  },
  platformBreakdown: {
    tiktok: {
      views: 48200,
      followersDelta: 640,
      avgRetentionPct: 79.2,
      topMetricNote: "Hook 3 detik pertama menahan 84% penonton dari swipe",
    },
    youtube: {
      views: 23950,
      followersDelta: 310,
      avgRetentionPct: 76.8,
      topMetricNote: "Rasio Viewed vs Swiped Away 78.4% (lolos threshold distribusi Shorts)",
    },
    facebook: {
      views: 12470,
      followersDelta: 145,
      avgRetentionPct: 74.1,
      topMetricNote: "Share rate 5.8% — topik infrastruktur publik ramai dibagikan di grup",
    },
  },
  agents: [
    {
      id: "chief",
      name: "Chief Manager HQ",
      role: "Koordinator Lintas 3 Platform",
      badgeColor: "#FFE45E",
      status: "working",
      currentActivity: "Menyusun rangkuman performa harian & mengecek antrean jam 18:30 WIB",
      lastRunAt: "15 menit lalu (GitHub Actions Cloud)",
      kpiLabel: "Total Views 7H",
      kpiValue: "84.6K",
      kpiDelta: "+34.8%",
      latestSummary:
        "Video edukasi infrastruktur sehari-hari dengan gaya Ghibli 2.5D menghasilkan rata-rata hold-rate 77.4% di 3 platform. Video 'Underpass Gak Kelelep' siap tayang terjadwal jam 18:30 WIB dari Cloud tanpa perlu laptop menyala.",
      actionItems: [
        "Pastikan slot prime-time 18:30 WIB terisi minimal 1 video di Supabase Queue",
        "Pertahankan pola visual cross-section bawah tanah di detik ke-12 s/d ke-28",
        "Balas 3 pertanyaan teratas di komentar TikTok dengan format video lanjutan",
      ],
    },
    {
      id: "tiktok",
      name: "Agent TikTok",
      role: "Spesialis FYP, Hook & Inbox/Direct Post",
      badgeColor: "#38BDF8",
      status: "analyzing",
      currentActivity: "Memantau velocity views 2 jam pertama & klaster pertanyaan komentar",
      lastRunAt: "28 menit lalu (Cloud Cron)",
      kpiLabel: "3s Hold Rate",
      kpiValue: "84.1%",
      kpiDelta: "+6.2%",
      latestSummary:
        "Kartu pembuka Frame-1 'KENAPA KITA HARUS...' terbukti menekan drop-off detik pertama karena penonton muted langsung membaca konflik sebelum audio masuk.",
      actionItems: [
        "Gunakan kata bunyi onomatope ('JEGLUG!') di tengah video sebagai pattern interrupt",
        "41 komentar menanyakan 'gimana cara kerja sumur resapan jalan tol?' -> masuk kandidat ide",
      ],
    },
    {
      id: "youtube",
      name: "Agent YouTube Shorts",
      role: "Spesialis Retention Curve & SEO Judul",
      badgeColor: "#EF4444",
      status: "working",
      currentActivity: "Menarik laporan Viewed vs Swiped Away dari YouTube Analytics API v3",
      lastRunAt: "28 menit lalu (Cloud Cron)",
      kpiLabel: "Viewed Ratio",
      kpiValue: "78.4%",
      kpiDelta: "+5.4%",
      latestSummary:
        "Judul dengan struktur kontradiksi ('Hujan Deres Tapi Kok Gak Kelelep?') mengalahkan judul deskriptif biasa sebesar +21% rasio klik/tahan di Shorts shelf.",
      actionItems: [
        "Jaga durasi Shorts edukasi di rentang 55–72 detik untuk maksimalisasi watch-time kumulatif",
        "Tambahkan kata kunci 'Rahasia' atau 'Ternyata' di 45 karakter pertama judul",
      ],
    },
    {
      id: "facebook",
      name: "Agent Facebook Reels",
      role: "Spesialis Shareability & Grup Komunitas",
      badgeColor: "#60A5FA",
      status: "standby",
      currentActivity: "Mengevaluasi rasio Share per 1.000 tayangan via Meta Graph API",
      lastRunAt: "28 menit lalu (Cloud Cron)",
      kpiLabel: "Total Shares",
      kpiValue: "1,180",
      kpiDelta: "+42.0%",
      latestSummary:
        "Audiens Facebook Reels sangat responsif pada penutup berbentuk '3 Penyebab Praktis' — memicu orang men-share ke grup warga/keluarga sebagai informasi bermanfaat.",
      actionItems: [
        "Selalu tutup naskah dengan 3 poin ringkas yang mudah diingat & dibagikan",
        "Sertakan kalimat tanya ringan di akhir caption FB Page untuk memancing diskusi warga",
      ],
    },
    {
      id: "behavior_lab",
      name: "Lab Human Behavior & Tren",
      role: "Peneliti Psikologi Penonton & Radar Tren Harian",
      badgeColor: "#A78BFA",
      status: "analyzing",
      currentActivity: "Mengawinkan Google Trends ID hari ini dengan riset Curiosity Gap (OpenAlex)",
      lastRunAt: "Tadi pagi 05:30 WIB (Cloud Lab)",
      kpiLabel: "Aturan Teruji",
      kpiValue: "12 Rumus",
      kpiDelta: "+2 Baru",
      latestSummary:
        "Riset hari ini mengonfirmasi efek 'Everyday Anomaly' (fenomena yang sering dilihat di jalan tapi jarang dipahami cara kerjanya, seperti besi jeglug underpass & selang AC) memicu Information-Gap paling kuat pada penonton usia 18–38 tahun.",
      actionItems: [
        "3 draf hook berbasis tren cuaca & listrik hari ini sudah siap dipakai produksi",
        "Aturan 'pembukaan definisi buku teks' resmi dipensiunkan karena menurunkan retensi -19%",
      ],
    },
  ],
  videos: [
    {
      id: "vid-underpass-001",
      title: "Kenapa Underpass Gak Kelelep Saat Hujan Deres? (Ghibli 2.5D)",
      hookLine: "KENAPA KITA HARUS TAHU RAHASIA UNDERPASS GAK KELELEP?",
      publishedAt: "Terjadwal Hari Ini 18:30 WIB",
      status: "scheduled",
      scheduledFor: "2026-11-24T18:30:00+07:00",
      metrics: {
        tiktok: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
        youtube: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
        facebook: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
      },
    },
    {
      id: "vid-ac-drain-002",
      title: "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?",
      hookLine: "KENAPA KITA HARUS PASANG SELANG PEMBUANGAN AC?",
      publishedAt: "2 hari lalu",
      status: "published",
      metrics: {
        tiktok: { views: 48200, likes: 4310, comments: 186, shares: 890, retentionPct: 79.2 },
        youtube: { views: 23950, likes: 1820, comments: 94, shares: 340, retentionPct: 76.8 },
        facebook: { views: 12470, likes: 910, comments: 112, shares: 1180, retentionPct: 74.1 },
      },
    },
  ],
  playbook: [
    {
      id: "rule-01",
      principleName: "Information-Gap pada Benda Sehari-hari (Everyday Anomaly)",
      psychologyMechanism:
        "Otak mengalami disonansi ringan saat disadarkan bahwa benda yang dilewati tiap hari (besi underpass, selang AC, lubang jembatan) punya fungsi tersembunyi.",
      empiricalFinding:
        "Meningkatkan 3-second hold rate ke >82% dibanding topik abstrak yang jauh dari keseharian penonton.",
      winRateLift: "+26% Hold Rate",
      confidenceScore: 94,
      paperCitation: {
        title: "The Psychology of Curiosity: A Review and Reinterpretation",
        authors: "George Loewenstein",
        year: 1994,
        journal: "Psychological Bulletin, 116(1), 75–98",
        doiOrUrl: "https://doi.org/10.1037/0033-2909.116.1.75",
      },
      status: "proven_winner",
    },
    {
      id: "rule-02",
      principleName: "High-Arousal Practical Utility (Social Currency Share)",
      psychologyMechanism:
        "Orang membagikan konten edukasi singkat ke grup WA/FB ketika isinya memberi 'aha moment' praktis yang membuat pengirim terlihat informatif & peduli keselamatan.",
      empiricalFinding:
        "Penutup dengan '3 Penyebab Praktis' menggandakan rasio Share di Facebook Reels & TikTok.",
      winRateLift: "+2.4x Shares",
      confidenceScore: 91,
      paperCitation: {
        title: "What Makes Online Content Viral?",
        authors: "Jonah Berger & Katherine L. Milkman",
        year: 2012,
        journal: "Journal of Marketing Research, 49(2), 192–205",
        doiOrUrl: "https://doi.org/10.1509/jmr.10.0353",
      },
      status: "proven_winner",
    },
    {
      id: "rule-03",
      principleName: "Multi-Modal Onomatopoeia Pattern Interrupt",
      psychologyMechanism:
        "Kombinasi teks ledakan visual + bunyi fisik nyata ('JEGLUG!') di detik ke-12 me-reset habituasi atensi tepat sebelum titik rawan swipe tengah video.",
      empiricalFinding:
        "Menahan kurva retensi tengah (detik 10–25) tetap datar di atas 75%.",
      winRateLift: "+17% Mid-Retention",
      confidenceScore: 87,
      paperCitation: {
        title: "Orienting and Habituation toavano/Novel Stimuli in Human Attention",
        authors: "Jeffrey M. Zacks et al. (Event Segmentation Theory)",
        year: 2007,
        journal: "Psychological Bulletin, 133(2), 273–293",
        doiOrUrl: "https://doi.org/10.1037/0033-2909.133.2.273",
      },
      status: "testing",
    },
  ],
  trends: [
    {
      id: "tr-01",
      trendTopic: "Musim Hujan Deras & Banjir Perkotaan / Drainase Jalan",
      source: "Google Trends ID",
      velocityLabel: "Naik +320% hari ini",
      behaviorAngle: "Gabungkan kecemasan musim hujan + benda jalan raya yang sering diinjak ban motor/mobil.",
      readyHook: "Kenapa kita harus tahu fungsi lubang kotak di pinggir flyover pas hujan deres?",
      outlineBeats: [
        "0–3s: Kartu KenapaOpening + visual air mengucur deras dari atas flyover",
        "4–18s: Bahaya kalau air menggenang di sambungan jembatan (expansion joint)",
        "19–45s: Potongan pipa drainase jembatan (deck drain) & kemiringan aspal",
        "46–60s: 3 alasan kenapa kadang tetap muncrat seperti air terjun ke jalan bawah",
      ],
    },
    {
      id: "tr-02",
      trendTopic: "Tagihan Listrik & Petir Saat Hujan Badai",
      source: "YouTube Trending ID",
      velocityLabel: "Top 12 Sains & Tekno ID",
      behaviorAngle: "Rasa takut barang elektronik rusak saat petir (Loss Aversion) + miskonsepsi cabut colokan.",
      readyHook: "Kenapa kita harus kenal besi runcing di atap gedung yang sengaja nantangin petir?",
      outlineBeats: [
        "0–3s: Kartu KenapaOpening + kilat menyambar atap rumah Ghibli",
        "4–20s: Mitos penangkal petir 'menolak' petir — padahal justru mengundang & menuntunnya!",
        "21–45s: Animasi kabel grounding tembaga tembus jauh ke dalam tanah basah",
        "46–62s: Kenapa TV/router tetap bisa kena sambar kalau grounding rumah salah",
      ],
    },
    {
      id: "tr-03",
      trendTopic: "Rel Kereta Api & Batu Kerikil (Ballast)",
      source: "Wikipedia ID",
      velocityLabel: "+85K pembaca minggu ini",
      behaviorAngle: "Everyday Anomaly: semua orang pernah lihat batu kerikil di rel kereta tapi jarang tahu kenapa bukan dicor aspal mulus.",
      readyHook: "Kenapa kita harus naruh jutaan batu kerikil tajam di bawah rel kereta api?",
      outlineBeats: [
        "0–3s: Kartu KenapaOpening + kereta melintas kencang, batu kerikil bergetar sedikit",
        "4–22s: Apa jadinya kalau rel langsung ditaruh di tanah atau aspal biasa (amblas & memuai bengkok!)",
        "23–48s: Potongan fungsi batu tajam saling mengunci + meredam getaran ratusan ton + menguras air hujan",
        "49–64s: Cara mesin khusus memadatkan ulang batu rel setiap beberapa bulan",
      ],
    },
  ],
};
