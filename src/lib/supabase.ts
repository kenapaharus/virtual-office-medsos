import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DashboardPayload } from "./types";

/** Nama bucket privat untuk file MP4 yang masuk antrean upload. */
export const QUEUE_STORAGE_BUCKET = "videos-queue";

/** Batas ukuran file video antrean (50 MB, sama dengan batas paket gratis Supabase). */
export const QUEUE_MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const isSupabaseConfigured =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  !supabaseUrl.includes("your-project.supabase.co");

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null;

export function getSupabaseWriteClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";

  const hasValidServiceRole =
    Boolean(url) &&
    !url.includes("your-project.supabase.co") &&
    Boolean(serviceKey) &&
    serviceKey !== "your-service-role-key";

  if (hasValidServiceRole) {
    return createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }

  if (isSupabaseConfigured && supabase) {
    return supabase;
  }

  return null;
}

export const SEED_DASHBOARD_DATA: DashboardPayload = {
  isLiveSupabase: false,
  updatedAt: "2026-11-25T09:15:00+07:00",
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
      topMetricNote:
        "Rasio Viewed vs Swiped Away 78.4% (lolos threshold distribusi Shorts)",
    },
    facebook: {
      views: 12470,
      followersDelta: 145,
      avgRetentionPct: 74.1,
      topMetricNote:
        "Share rate 5.8% — topik infrastruktur publik ramai dibagikan di grup",
    },
  },
  agents: [
    {
      id: "chief",
      name: "Chief Manager HQ",
      role: "Koordinator Lintas 3 Platform",
      badgeColor: "#FFE45E",
      status: "working",
      currentActivity:
        "Menyusun briefing pagi 07:00 WIB & evaluasi sore 17:30 WIB lintas 6 agen",
      lastRunAt: "15 menit lalu (GitHub Actions Cloud)",
      kpiLabel: "Total Views 7H",
      kpiValue: "84.6K",
      kpiDelta: "+34.8%",
      latestSummary:
        "Video edukasi infrastruktur sehari-hari dengan gaya Ghibli 2.5D menghasilkan rata-rata hold-rate 77.4% di 3 platform. Video 'Underpass Gak Kelelep' siap tayang terjadwal jam 18:30 WIB lengkap dengan 3 paket caption & hashtag berbeda per algoritma.",
      actionItems: [
        "Pastikan slot prime-time 18:30 WIB terisi minimal 1 video ber-metadata 3 algoritma di Supabase Queue",
        "Setujui 3 draf balasan komentar manusia (skor Anti-AI-Slop 95+) di menu Balas Komentar",
        "Kirim naskah siap pakai 'Drainase AC Mampet Lendir' dari Lab Behavior ke Agen Upload",
      ],
    },
    {
      id: "tiktok",
      name: "Agent TikTok",
      role: "Spesialis FYP, Hook & Balasan CHV",
      badgeColor: "#38BDF8",
      status: "analyzing",
      currentActivity:
        "Memantau velocity views 2 jam pertama & meracik draf balasan CHV anti-robot",
      lastRunAt: "28 menit lalu (Cloud Cron)",
      kpiLabel: "3s Hold Rate",
      kpiValue: "84.1%",
      kpiDelta: "+6.2%",
      latestSummary:
        "Kartu pembuka Frame-1 'KENAPA KITA HARUS...' terbukti menekan drop-off detik pertama karena penonton muted langsung membaca konflik sebelum audio masuk.",
      actionItems: [
        "Gunakan kata bunyi onomatope ('JEGLUG!') di tengah video sebagai pattern interrupt",
        "Request @dika_teknik soal lendir jeli selang AC sudah dikirim otomatis ke meja Lab Behavior",
      ],
    },
    {
      id: "youtube",
      name: "Agent YouTube Shorts",
      role: "Spesialis Retention Curve & SEO Judul",
      badgeColor: "#EF4444",
      status: "working",
      currentActivity:
        "Menarik laporan Viewed vs Swiped Away & membalas diskusi teknis penonton",
      lastRunAt: "28 menit lalu (Cloud Cron)",
      kpiLabel: "Viewed Ratio",
      kpiValue: "78.4%",
      kpiDelta: "+5.4%",
      latestSummary:
        "Judul dengan struktur kontradiksi <65 karakter ('Hujan Deras Tapi Underpass Gak Banjir? #Shorts') mengalahkan judul deskriptif biasa sebesar +21% rasio tahan di Shorts shelf.",
      actionItems: [
        "Jaga durasi Shorts edukasi di rentang 55–72 detik untuk maksimalisasi watch-time kumulatif",
        "Tangkap pertanyaan @nanda_railfans soal drainase jalan tol layang menjadi kandidat naskah",
      ],
    },
    {
      id: "facebook",
      name: "Agent Facebook Reels",
      role: "Spesialis Shareability & Grup Komunitas",
      badgeColor: "#60A5FA",
      status: "standby",
      currentActivity:
        "Mengevaluasi rasio Share per 1.000 tayangan & menjaga diskusi warga yang hangat",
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
      role: "Peneliti Psikologi, Naskah & Kolaborasi 3 Algoritma",
      badgeColor: "#A78BFA",
      status: "analyzing",
      currentActivity:
        "Mengolah kemauan penonton dari kolom komentar menjadi Paket Tema -> Naskah -> 3 Caption",
      lastRunAt: "Tadi pagi 05:30 WIB (Cloud Lab)",
      kpiLabel: "Paket Naskah",
      kpiValue: "2 Siap",
      kpiDelta: "+12 Rumus",
      latestSummary:
        "Riset hari ini mengonfirmasi efek 'Everyday Anomaly' (fenomena yang sering dilihat di jalan/rumah tapi jarang dipahami cara kerjanya, seperti besi jeglug underpass & lendir selang AC) memicu Information-Gap paling kuat pada penonton usia 18–38 tahun.",
      actionItems: [
        "Paket naskah 'Drainase AC Mampet Lendir' sudah lengkap dengan 4 scene & siap antre upload",
        "Aturan 'pembukaan definisi buku teks' resmi dipensiunkan karena menurunkan retensi -19%",
      ],
    },
  ],
  videos: [
    {
      id: "vid-underpass-001",
      title: "Kenapa Underpass Gak Kelelep Saat Hujan Deres? (Ghibli 2.5D)",
      hookLine: "Kenapa kita harus tahu rahasia jalan underpass gak kelelep pas hujan deres?",
      publishedAt: "Terjadwal Hari Ini 18:30 WIB",
      status: "scheduled",
      scheduledFor: "2026-11-25T18:30:00+07:00",
      scriptText:
        "Kenapa kita harus tahu rahasia jalan underpass gak kelelep pas hujan deres? Setiap kali ban mobil lewat besi melintang yang bunyi JEGLUG di mulut underpass, itu sebenarnya grill penyaring gelombang air hujan pertama. Air dari selokan itu gak dibuang ke sungai biasa karena posisi kolong jalan lebih rendah dari permukaan tanah, melainkan ditampung ke ruang sump pit raksasa di balik dinding beton lalu ditembak naik otomatis oleh pompa pelampung begitu air naik beberapa senti!",
      uploadPack: {
        tiktok: {
          caption:
            'Hujan deres berjam-jam tapi jalan kolong underpass gak kelelep kayak kolam renang. Pernah denger bunyi "JEGLUG" pas lewat besi melintangnya? Itu gerbang pertamanya!',
          hashtags: [
            "#kenapakitaharus",
            "#infrastruktur",
            "#caraKerja",
            "#underpass",
            "#edukasisains",
          ],
          searchKeywords: [
            "kenapa underpass tidak banjir",
            "cara kerja pompa underpass",
            "fungsi besi melintang di jalan underpass",
          ],
          algorithmFitNote:
            "Onomatope bunyi 'JEGLUG' memancing memori pengendara motor/mobil + keyword pencarian TikTok SEO alami.",
        },
        youtube: {
          title: "Hujan Deras Tapi Underpass Gak Banjir? Ini Rahasianya! #Shorts",
          description:
            "Kenapa kita harus tahu cara kerja ruang pompa otomatis bawah tanah (sump pit) dan grill besi underpass saat hujan deras? Simak potongan mekanismenya dalam 60 detik.",
          hashtags: [
            "#Shorts",
            "#Infrastruktur",
            "#SainsSehariHari",
            "#CaraKerja",
          ],
          algorithmFitNote:
            "Judul kontradiksi 62 karakter dengan #Shorts mengoptimalkan rasio Viewed vs Swiped Away di feed Shorts.",
        },
        facebook: {
          caption:
            "Sering lewat jalan kolong underpass pas hujan deras dan kepikiran kenapa airnya gak ngumpul jadi banjir? Ternyata di balik dinding betonnya ada ruang penampung raksasa & pompa pelampung otomatis yang nyala sendiri tanpa nunggu petugas datang.\n\nPernah ngalamin underpass dekat rumah yang pompanya telat nyala?",
          hashtags: [
            "#EdukasiWarga",
            "#InfrastrukturKota",
            "#InfoBermanfaat",
            "#KenapaKitaHarus",
          ],
          shareTriggerQuestion:
            "Pernah ngalamin underpass dekat rumah yang pompanya telat nyala waktu hujan deras?",
          algorithmFitNote:
            "Narasi akrab komuter kota + pertanyaan pengalaman warga mendongkrak komentar dan share ke grup komunitas.",
        },
      },
      metrics: {
        tiktok: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
        youtube: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
        facebook: { views: 0, likes: 0, comments: 0, shares: 0, retentionPct: 0 },
      },
    },
    {
      id: "vid-ac-drain-002",
      title: "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?",
      hookLine: "Kenapa kita harus pasang selang pembuangan air di setiap AC kamar?",
      publishedAt: "2 hari lalu",
      status: "published",
      scriptText:
        "Kenapa kita harus pasang selang pembuangan air di setiap AC kamar padahal kita gak pernah isi air ke dalamnya? Setiap kali udara kamar yang lembap lewat kisi evaporator super dingin, uap air di udara langsung mengembun persis kayak dinding gelas es teh, lalu menetes lewat talang kondensat ke selang luar!",
      uploadPack: {
        tiktok: {
          caption:
            "Padahal gak pernah diisi galon, tapi selang AC bisa netes air berliter-liter tiap malam. Ternyata itu uap lembap kamar kita sendiri yang diperas kisi dingin!",
          hashtags: [
            "#kenapakitaharus",
            "#selangac",
            "#carakerjaac",
            "#sainsseharihari",
            "#edukasirumah",
          ],
          searchKeywords: [
            "asal air pembuangan ac",
            "kenapa ac mengeluarkan air",
            "apakah air ac aman",
          ],
          algorithmFitNote:
            "Kontradiksi sehari-hari ('gak pernah isi air tapi keluar air') menahan 84.1% penonton di 3 detik pertama.",
        },
        youtube: {
          title: "AC Gak Pernah Diisi Air, Kok Netes Berliter-Liter? #Shorts",
          description:
            "Kenapa kita harus memasang selang pembuangan pada AC? Begini proses kondensasi uap lembap udara kamar pada kisi evaporator dingin.",
          hashtags: ["#Shorts", "#CaraKerjaAC", "#SainsSehariHari", "#Fisika"],
          algorithmFitNote:
            "Pertanyaan paradoks singkat 58 karakter memicu CTR tinggi di tab Shorts & rekomendasi pencarian.",
        },
        facebook: {
          caption:
            "Banyak yang mengira tetesan air dari selang AC berasal dari freon yang mencair, padahal freon berputar di pipa tembaga tertutup. Air yang menetes di teras rumah itu murni uap lembap udara kamar yang diperas kisi dingin AC.\n\nDi rumah biasanya air tetesan selang AC ditampung buat nyiram tanaman atau langsung dialirkan ke selokan?",
          hashtags: [
            "#TipsRumahTangga",
            "#InfoKeluarga",
            "#SainsSehariHari",
            "#KenapaKitaHarus",
          ],
          shareTriggerQuestion:
            "Di rumah biasanya air tetesan selang AC dimanfaatkan buat nyiram tanaman atau langsung ke got?",
          algorithmFitNote:
            "Topik peralatan rumah tangga menghasilkan 1.180 shares organik ke grup keluarga.",
        },
      },
      metrics: {
        tiktok: {
          views: 48200,
          likes: 4310,
          comments: 186,
          shares: 890,
          retentionPct: 79.2,
        },
        youtube: {
          views: 23950,
          likes: 1820,
          comments: 94,
          shares: 340,
          retentionPct: 76.8,
          url: "https://youtube.com/shorts/dQw4w9WgXcQ",
        },
        facebook: {
          views: 12470,
          likes: 910,
          comments: 112,
          shares: 1180,
          retentionPct: 74.1,
          url: "https://facebook.com/reel/fb-reel-918273645",
        },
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
        title: "Event Perception: A Mind-Brain Perspective",
        authors:
          "Jeffrey M. Zacks, Nicole K. Speer, Khena M. Swallow, Todd S. Braver & Jeremy R. Reynolds",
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
      behaviorAngle:
        "Gabungkan kecemasan musim hujan + benda jalan raya yang sering diinjak ban motor/mobil.",
      readyHook:
        "Kenapa kita harus tahu fungsi lubang kotak di pinggir flyover pas hujan deres?",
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
      behaviorAngle:
        "Rasa takut barang elektronik rusak saat petir (Loss Aversion) + miskonsepsi cabut colokan.",
      readyHook:
        "Kenapa kita harus kenal besi runcing di atap gedung yang sengaja nantangin petir?",
      outlineBeats: [
        "0–3s: Kartu KenapaOpening + kilat menyambar atap rumah Ghibli",
        "4–20s: Mitos penangkal petir 'menolak' petir, padahal justru mengundang & menuntunnya!",
        "21–45s: Animasi kabel grounding tembaga tembus jauh ke dalam tanah basah",
        "46–62s: Kenapa TV/router tetap bisa kena sambar kalau grounding rumah salah",
      ],
    },
    {
      id: "tr-03",
      trendTopic: "Rel Kereta Api & Batu Kerikil (Ballast)",
      source: "Wikipedia ID",
      velocityLabel: "+85K pembaca minggu ini",
      behaviorAngle:
        "Everyday Anomaly: semua orang pernah lihat batu kerikil di rel kereta tapi jarang tahu kenapa bukan dicor aspal mulus.",
      readyHook:
        "Kenapa kita harus naruh jutaan batu kerikil tajam di bawah rel kereta api?",
      outlineBeats: [
        "0–3s: Kartu KenapaOpening + kereta melintas kencang, batu kerikil bergetar sedikit",
        "4–22s: Apa jadinya kalau rel langsung ditaruh di tanah atau aspal biasa (amblas & memuai bengkok!)",
        "23–48s: Potongan fungsi batu tajam saling mengunci + meredam getaran ratusan ton + menguras air hujan",
        "49–64s: Cara mesin khusus memadatkan ulang batu rel setiap beberapa bulan",
      ],
    },
  ],
  themePackages: [
    {
      id: "pkg-drainase-ac-01",
      themeTitle:
        "Drainase AC: Kenapa Selang Air AC Bisa Mampet Lendir Padahal Cuma Uap Udara?",
      hookLine:
        "Kenapa kita harus pasang pipa drainase AC miring dan gak boleh asal ditekuk?",
      status: "script_ready",
      sourceLabel: "47 Komentar Penonton Lintas 3 Medsos + Tren Cuaca Panas Lembap",
      audienceDemandSummary:
        'Banyak penonton video AC sebelumnya kaget pas tahu air AC berasal dari uap lembap kamar, lalu nanya: "Bang kalau itu cuma embun udara bersih, kok selang AC rumah gue bisa mampet lendir jeli sampai bocor netes ke kasur?"',
      threePlatformSignals: {
        tiktok:
          "Komentar ramai debat soal selang AC ditiup mulut vs disedot vakum, cocok buat pancing diskusi di 3 detik awal.",
        youtube:
          'Pencarian tinggi kata kunci "AC bocor netes air di indoor", penonton YT Shorts betah nonton potongan cara kerja talang kondensat.',
        facebook:
          "Topik masalah rumah tangga paling sering di-share bapak/ibu ke grup keluarga supaya hemat biaya panggil tukang cuci AC.",
      },
      psychologicalAngle:
        "Everyday Anomaly + Loss Aversion Rumah Tangga (Loewenstein, 1994; Berger & Milkman, 2012): gabungan rasa penasaran asal-usul lendir jeli (biofilm debu + embun dingin) dan solusi praktis anti-bocor.",
      scriptScenes: [
        {
          timeRange: "0–3s",
          voiceoverLine:
            "Kenapa kita harus pasang pipa drainase AC miring dan gak boleh asal ditekuk sedikit pun?",
          visualDirection:
            "Kartu pembuka KENAPA KITA HARUS + tetesan air tiba-tiba jatuh dari unit AC indoor tepat ke atas bantal kasur.",
          retentionTrigger: "Frame-1 Visual Conflict + Brand Hook",
        },
        {
          timeRange: "4–18s",
          voiceoverLine:
            "Padahal air yang keluar dari AC itu cuma uap lembap udara kamar yang mengembun di kisi dingin. Tapi anehnya, selang pembuangannya sering mampet lendir bening kayak jeli!",
          visualDirection:
            "Zoom masuk ke dalam kisi evaporator dingin lalu potongan penampang selang drainase transparan yang tersumbat gumpalan jeli biofilm.",
          retentionTrigger:
            "Curiosity Gap: dari mana datangnya jeli kalau cuma embun?",
        },
        {
          timeRange: "19–42s",
          voiceoverLine:
            "Tersangkanya adalah debu halus dan sel kulit mati di kamar yang lolos dari filter, nempel di talang air dingin AC, lalu jadi makanan bakteri pembentuk lendir biofilm. Begitu selang drainase dipasang agak mendatar atau melengkung naik sedikit aja, air gak kuat dorong lendir itu keluar!",
          visualDirection:
            "Animasi 2.5D perbandingan pipa miring lancar (kemiringan 1–2 derajat) vs pipa melengkung yang bikin air menggenang balik dan tumpah dari talang indoor.",
          retentionTrigger: "Dual-Channel Visual Cross-Section (Mayer)",
        },
        {
          timeRange: "43–60s",
          voiceoverLine:
            "Makanya ada tiga aturan wajib biar AC gak ngompol di kamar: bersihin saringan debu dua minggu sekali, pastiin selang pembuangan turun terus tanpa cekungan air, dan jangan taruh ujung selang nempel langsung ke got berlumut. Di rumah kalian pernah kejadian AC tiba-tiba netes tengah malam?",
          visualDirection:
            "3 kartu ikon ringkas + adegan penutup karakter lega tidur nyenyak.",
          retentionTrigger:
            "3 Poin Praktis (FB Share Trigger) + Pertanyaan Komentar",
        },
      ],
      fullVoiceoverText:
        "Kenapa kita harus pasang pipa drainase AC miring dan gak boleh asal ditekuk sedikit pun? Padahal air yang keluar dari AC itu cuma uap lembap udara kamar yang mengembun di kisi dingin. Tapi anehnya, selang pembuangannya sering mampet lendir bening kayak jeli! Tersangkanya adalah debu halus dan sel kulit mati di kamar yang lolos dari filter, nempel di talang air dingin AC, lalu jadi makanan bakteri pembentuk lendir biofilm. Begitu selang drainase dipasang agak mendatar atau melengkung naik sedikit aja, air gak kuat dorong lendir itu keluar! Makanya ada tiga aturan wajib biar AC gak ngompol di kamar: bersihin saringan debu dua minggu sekali, pastiin selang pembuangan turun terus tanpa cekungan air, dan jangan taruh ujung selang nempel langsung ke got berlumut. Di rumah kalian pernah kejadian AC tiba-tiba netes tengah malam?",
      uploadPack: {
        tiktok: {
          caption:
            "Kirain cuma embun udara bersih, kok selang drainase AC bisa mampet lendir jeli sampai netes ke kasur? Ternyata ini biang kerok di balik talang indoor AC. Tim pernah niup selang AC sendiri mana suaranya?",
          hashtags: [
            "#kenapakitaharus",
            "#drainaseac",
            "#acbocor",
            "#caraKerjaAC",
            "#edukasirumah",
          ],
          searchKeywords: [
            "kenapa ac netes air di dalam",
            "cara kerja drainase ac",
            "selang ac mampet lendir",
          ],
          algorithmFitNote:
            'Kalimat pembuka mengandung keyword pencarian TikTok SEO ("selang drainase AC mampet lendir") + kalimat akhir memancing cerita pengalaman penonton di komentar untuk mendongkrak rasio interaksi FYP.',
        },
        youtube: {
          title: "AC Tiba-Tiba Netes Air di Kamar? Rahasia Pipa Drainase! #Shorts",
          description:
            "Kenapa kita harus memasang pipa drainase AC miring tanpa cekungan? Pelajari dari mana asal lendir jeli (biofilm) penyumbat talang pembuangan air AC dan 3 cara mencegah AC bocor di kamar tidur.",
          hashtags: [
            "#Shorts",
            "#CaraKerjaAC",
            "#MasalahRumah",
            "#SainsSehariHari",
          ],
          algorithmFitNote:
            "Judul 63 karakter menaruh masalah utama di 4 kata pertama untuk menahan rasio Viewed vs Swiped Away >78% dan menangkap trafik YouTube Search sepanjang tahun.",
        },
        facebook: {
          caption:
            "Bapak/Ibu di rumah pernah kaget AC kamar tiba-tiba netes air deras padahal freon masih dingin? Masalahnya hampir selalu bukan di mesin, tapi di lendir biofilm yang menyumbat kemiringan pipa drainase pembuangan airnya.\n\nSimpan 3 cek cepat di akhir video ini biar gak panik panggil tukang tengah malam. Di rumah biasanya cuci AC berapa bulan sekali?",
          hashtags: [
            "#TipsRumahTangga",
            "#RawatAC",
            "#InfoKeluarga",
            "#KenapaKitaHarus",
          ],
          shareTriggerQuestion:
            "Di rumah biasanya cuci AC berapa bulan sekali biar selang gak mampet?",
          algorithmFitNote:
            "Gaya bahasa akrab keluarga + nilai hemat biaya servis memicu penonton Facebook Reels membagikan video ke grup WhatsApp keluarga & grup warga komplek.",
        },
      },
      createdAt: "2026-11-25T08:35:00+07:00",
    },
    {
      id: "pkg-sumur-tol-02",
      themeTitle:
        "Drainase Flyover & Jembatan: Kenapa Air Hujan di Atas Tol Gak Menggenang Licin?",
      hookLine:
        "Kenapa kita harus bikin lubang kotak besi di pinggir jalan layang dan flyover?",
      status: "suggested_theme",
      sourceLabel: "41 Komentar TikTok & YouTube + Google Trends Musim Hujan",
      audienceDemandSummary:
        "Penonton TikTok & YouTube penasaran setelah bahas underpass: kalau jalan di kolong pakai pompa bawah tanah, gimana cara buang air hujan di atas jembatan layang biar mobil gak kena aquaplaning?",
      threePlatformSignals: {
        tiktok:
          'Visual air muncrat dari pipa bawah flyover sangat familiar bagi pemotor kota, langsung memicu efek "gue sering lihat ini!".',
        youtube:
          "Topik aquaplaning & struktur deck drain jembatan punya retensi tinggi di segmen penonton otomotif & teknik.",
        facebook:
          "Edukasi keselamatan berkendara saat hujan deras sangat kuat memicu share antar komuter.",
      },
      psychologicalAngle:
        "Spatial Presence + Everyday Infrastructure Curiosity (Wirth et al., 2007): mengaktifkan bayangan visual pengalaman berkendara waktu hujan deras.",
      scriptScenes: [
        {
          timeRange: "0–3s",
          voiceoverLine:
            "Kenapa kita harus bikin deretan lubang kotak besi di pinggir flyover dan jalan tol layang?",
          visualDirection:
            "Kartu KENAPA KITA HARUS + ban mobil melintas cepat membelah air tipis menuju lubang deck drain besi.",
          retentionTrigger: "Hook Visual Jalan Layang Hujan",
        },
        {
          timeRange: "4–18s",
          voiceoverLine:
            "Kalau aspal jalan layang dibuat rata kayak lantai keramik rumah, genangan air setebal setengah senti aja udah cukup bikin ban mobil melayang kehilangan cengkeraman alias aquaplaning!",
          visualDirection: "Simulasi ban kehilangan traksi di atas lapisan air.",
          retentionTrigger: "High-Arousal Safety Stakes",
        },
        {
          timeRange: "19–42s",
          voiceoverLine:
            "Rahasianya, permukaan jalan layang sengaja dicor miring dua persen ke arah samping menuju lubang deck drain, lalu disalurkan lewat pipa panjang yang menempel di tiang pancang sampai ke saluran bawah.",
          visualDirection:
            "Potongan melintang kemiringan beton flyover + jalur pipa vertikal di tiang jembatan.",
          retentionTrigger: "Diagram Cross-Section Mekanisme",
        },
        {
          timeRange: "43–60s",
          voiceoverLine:
            "Kalau lubang besi itu ketutup sampah plastik atau daun kering, air langsung meluap jadi kolam berbahaya di atas jembatan. Pernah kena guyuran air terjun dadakan waktu lewat di kolong jalan tol?",
          visualDirection:
            "3 dampak mampet + adegan humor ringan pemotor menghindar cipratan.",
          retentionTrigger: "Relatable Everyday Closing Question",
        },
      ],
      fullVoiceoverText:
        "Kenapa kita harus bikin deretan lubang kotak besi di pinggir flyover dan jalan tol layang? Kalau aspal jalan layang dibuat rata kayak lantai keramik rumah, genangan air setebal setengah senti aja udah cukup bikin ban mobil melayang kehilangan cengkeraman alias aquaplaning! Rahasianya, permukaan jalan layang sengaja dicor miring dua persen ke arah samping menuju lubang deck drain, lalu disalurkan lewat pipa panjang yang menempel di tiang pancang sampai ke saluran bawah. Kalau lubang besi itu ketutup sampah plastik atau daun kering, air langsung meluap jadi kolam berbahaya di atas jembatan. Pernah kena guyuran air terjun dadakan waktu lewat di kolong jalan tol?",
      uploadPack: {
        tiktok: {
          caption:
            "Pernah kehujanan dua kali gara-gara lewat di bawah pipa jalan layang yang bocor? Ini cara kerja lubang deck drain di atas flyover biar mobil gak selip aquaplaning.",
          hashtags: [
            "#kenapakitaharus",
            "#jalantol",
            "#flyover",
            "#aquaplaning",
            "#infrastruktur",
          ],
          searchKeywords: [
            "fungsi lubang di pinggir jalan tol",
            "apa itu aquaplaning jalan tol",
            "pipa air flyover",
          ],
          algorithmFitNote:
            "Mengaitkan pengalaman lucu/kesal pemotor di kolong flyover untuk memancing komentar cerita pribadi.",
        },
        youtube: {
          title: "Kenapa Jalan Tol Layang Gak Rata? Bahaya Aquaplaning! #Shorts",
          description:
            "Cara kerja kemiringan aspal jembatan layang dan lubang deck drain mencegah ban mobil melayang (aquaplaning) saat hujan deras.",
          hashtags: [
            "#Shorts",
            "#Otomotif",
            "#Infrastruktur",
            "#EdukasiJalanRaya",
          ],
          algorithmFitNote:
            'Kata kunci "Aquaplaning" & "Jalan Tol" memiliki volume pencarian stabil di YouTube Shorts Indonesia.',
        },
        facebook: {
          caption:
            "Buat yang tiap hari nyetir mobil atau naik motor lewat flyover pas hujan deras: ternyata aspal jalan layang sengaja dibuat miring ke pinggir demi mencegah ban melayang (aquaplaning).\n\nHati-hati kalau lihat genangan di bahu kiri flyover karena tandanya lubang deck drain sedang tersumbat. Share ke keluarga yang sering pulang kerja malam waktu hujan!",
          hashtags: [
            "#KeselamatanBerkendara",
            "#InfoJalanRaya",
            "#MusimHujan",
            "#KenapaKitaHarus",
          ],
          shareTriggerQuestion:
            "Jalur flyover mana di kota kalian yang paling sering menggenang kalau hujan deras?",
          algorithmFitNote:
            "Peringatan keselamatan komuter memicu share tinggi ke grup keluarga & komunitas pengemudi.",
        },
      },
      createdAt: "2026-11-25T08:55:00+07:00",
    },
  ],
  comments: [
    {
      id: "cmt-tt-01",
      videoId: "vid-ac-drain-002",
      videoTitle: "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?",
      platform: "tiktok",
      authorName: "@rizky_pratama99",
      commentText:
        "Lah kirain selama ini air AC itu gara2 freonnya bocor mencair bang wkwk",
      intentType: "debate",
      draftReply:
        "Banyak yang ngira gitu bang, padahal kalau freon yang bocor mah wujudnya gas langsung nguap abis dan AC-nya langsung panas, bukan netes air berember-ember gini.",
      finalReply:
        "Banyak yang ngira gitu bang, padahal kalau freon yang bocor mah wujudnya gas langsung nguap abis dan AC-nya langsung panas, bukan netes air berember-ember gini.",
      antiSlopScore: 97,
      antiSlopNotes:
        'CHV Partikel Lisan ("mah", "gini") + Fakta Spesifik Kontras Gas vs Embun • 0% pembuka robotik Jakesch et al. (2023) & Liebrecht et al. (2021)',
      replyStatus: "auto_replied",
      isAudienceRequest: false,
      createdAt: "2026-11-25T06:15:00+07:00",
      repliedAt: "2026-11-25T06:25:00+07:00",
    },
    {
      id: "cmt-tt-02",
      videoId: "vid-ac-drain-002",
      videoTitle: "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?",
      platform: "tiktok",
      authorName: "@dika_teknik",
      commentText:
        "Bang kalau itu cuma embun udara bersih, kok selang AC kamar gue bisa mampet lendir bening kayak agar-agar ya?",
      intentType: "topic_request",
      draftReply:
        "Nah itu gara-gara debu halus kamar yang lolos filter kecampur air dingin di talang, jadinya lumut biofilm kayak jeli. Menarik nih, gue bikinin animasi potongannya di video berikutnya ya!",
      antiSlopScore: 96,
      antiSlopNotes:
        "Langsung jawab inti mekanisme 1 kalimat + jadikan umpan video baru tanpa basa-basi AI (Reinikainen et al., 2020)",
      replyStatus: "pending_review",
      isAudienceRequest: true,
      createdAt: "2026-11-25T07:55:00+07:00",
    },
    {
      id: "cmt-yt-01",
      videoId: "vid-ac-drain-002",
      videoTitle: "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?",
      platform: "youtube",
      authorName: "@hendra_wijaya",
      commentText:
        "Berarti air tetesan AC itu murni kayak air suling dong? Aman buat ngisi air aki atau nyiram tanaman gak?",
      intentType: "question",
      draftReply:
        "Buat nyiram tanaman aman banget karena mineralnya rendah mirip air hujan, tapi jangan dipakai buat air aki atau diminum ya soalnya udah kecampur debu dan bakteri dari sirip evaporator.",
      finalReply:
        "Buat nyiram tanaman aman banget karena mineralnya rendah mirip air hujan, tapi jangan dipakai buat air aki atau diminum ya soalnya udah kecampur debu dan bakteri dari sirip evaporator.",
      antiSlopScore: 95,
      antiSlopNotes:
        "Substantif 2 klausa proporsional untuk penonton YouTube + batas keamanan jelas (Javornik et al., 2020; Barcelos et al., 2018)",
      replyStatus: "replied",
      isAudienceRequest: false,
      createdAt: "2026-11-25T05:15:00+07:00",
      repliedAt: "2026-11-25T05:30:00+07:00",
    },
    {
      id: "cmt-fb-01",
      videoId: "vid-ac-drain-002",
      videoTitle: "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?",
      platform: "facebook",
      authorName: "Pak Bambang Suryono",
      commentText:
        "Pantesan pas musim hujan kemarin air dari selang AC di teras makin deras netesnya dibanding musim kemarau. Penjelasannya gampang dipahami mas.",
      intentType: "praise",
      draftReply:
        "Betul banget Pak Bambang, pas musim hujan kelembapan udara luar jauh lebih tinggi jadi uap air yang diperas kisi dingin AC ikut naik berkali lipat.",
      antiSlopScore: 96,
      antiSlopNotes:
        "Sapaan kontekstual sopan-hangat khas kultur Facebook Reels tanpa emoji berlebihan (Gretry et al., 2017)",
      replyStatus: "pending_review",
      isAudienceRequest: false,
      createdAt: "2026-11-25T08:20:00+07:00",
    },
    {
      id: "cmt-yt-02",
      videoId: "vid-ac-drain-002",
      videoTitle: "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?",
      platform: "youtube",
      authorName: "@nanda_railfans",
      commentText:
        "Bahas juga dong bang kenapa jalan layang tol kalau hujan airnya gak ngumpul jadi kolam padahal tinggi di atas!",
      intentType: "topic_request",
      draftReply:
        "Siap, rahasianya ada di kemiringan cor beton 2 persen sama lubang deck drain di pinggir bahu tol. Udah masuk antrean riset minggu ini ya!",
      antiSlopScore: 94,
      antiSlopNotes:
        "Teaser spesifik 1 fakta + konfirmasi masuk antrean riset Behavior Lab (Reinikainen et al., 2020)",
      replyStatus: "pending_review",
      isAudienceRequest: true,
      createdAt: "2026-11-25T08:40:00+07:00",
    },
  ],
  chiefBriefings: [
    {
      id: "brief-morning-today",
      slot: "morning",
      reportDate: "2026-11-25",
      timeWibLabel: "07:00 WIB • Laporan Pagi Tim",
      headline:
        'Tema & Naskah "Drainase AC Mampet Lendir" Siap + 2 Komentar Semalam Sudah Dibalas',
      summaryText:
        "Selamat pagi Mahi! Pagi ini tim 6 agen sudah menyelesaikan riset lintas 3 medsos. Dari 47 komentar penonton + tren hari ini, Agen Behavior sudah menyiapkan 2 Saran Tema lengkap beserta Naskah Utuh & Paket Caption/Hashtag khusus algoritma TikTok, YouTube Shorts, dan Facebook Reels. Agen TikTok & YouTube juga sudah membalas komentar teknis semalam dengan gaya manusia asli (skor Anti-AI-Slop 96/100).",
      teamWorkRecap: {
        behaviorLab:
          'Menyelesaikan paket Tema -> Naskah -> Caption 3 Algoritma untuk "Drainase AC Mampet Lendir" & "Lubang Deck Drain Flyover" dari request penonton.',
        uploadAgent:
          'Menyiapkan slot tayang prime-time 18:30 WIB untuk "Underpass Gak Kelelep" dengan 3 caption & hashtag berbeda sesuai algoritma masing-masing medsos.',
        tiktokAgent:
          "Membalas komentar miskonsepsi freon bocor & menandai request topik lendir selang AC dari @dika_teknik.",
        youtubeAgent:
          "Membalas pertanyaan pemanfaatan air kondensat AC & menangkap request topik drainase jalan tol layang.",
        facebookAgent:
          "Menyiapkan balasan hangat untuk diskusi warga soal debit air AC saat musim hujan.",
      },
      uploadResults: {
        videoTitle:
          "Kenapa Underpass Gak Kelelep Saat Hujan Deres? (Siap Tayang Hari Ini)",
        tiktokStatus: "Caption FYP + 5 Hashtag Niche Siap (18:30 WIB)",
        youtubeStatus: "Judul SEO <65 Karakter + #Shorts Siap (18:30 WIB)",
        facebookStatus:
          "Caption Shareability Warga + Pertanyaan Diskusi Siap (18:30 WIB)",
        topPerformerNote:
          'Video referensi "Selang Pembuangan AC" masih mencetak +1.180 shares di FB & 79.2% retensi di TikTok.',
      },
      commentStats: {
        incomingCount: 5,
        repliedCount: 2,
        newTopicRequests: [
          "Kenapa selang drainase AC bisa mampet lendir jeli?",
          "Cara kerja pembuangan air hujan di atas jalan tol layang / flyover",
        ],
      },
      nextActions: [
        "Cek & setujui 3 draf balasan komentar manusia di menu Balas Komentar (1 klik)",
        'Buka Studio Behavior -> cek Naskah Utuh "Drainase AC" atau kirim langsung ke Agen Upload',
        "Pastikan video antrean 18:30 WIB siap dievaluasi pada Laporan Sore jam 17:30 WIB",
      ],
      createdAt: "2026-11-25T07:00:00+07:00",
    },
    {
      id: "brief-afternoon-today",
      slot: "afternoon",
      reportDate: "2026-11-24",
      timeWibLabel: "17:30 WIB • Laporan Sore & Evaluasi Upload",
      headline:
        "Evaluasi Upload Lintas 3 Algoritma & Rekap Respon Penonton Sore Ini",
      summaryText:
        "Laporan sore Mahi: Paket metadata khusus 3 algoritma terbukti bekerja beda karakter namun saling menguatkan: TikTok unggul di kecepatan komentar 2 jam pertama berkat kalimat pancingan pengalaman, YouTube Shorts stabil di rasio Viewed vs Swiped Away 78.4% berkat judul kontradiksi, dan Facebook Reels menyumbang share grup tertinggi. Semua komentar pertanyaan teknis yang masuk sore ini sudah disiapkan balasan manusianya.",
      teamWorkRecap: {
        behaviorLab:
          "Mengunci 2 pertanyaan komentar sore ini menjadi antrean tema esok pagi.",
        uploadAgent:
          "Memastikan setiap video yang diupload memakai 3 racikan caption/judul/hashtag berbeda (TikTok SEO, YT Title Hook, FB Community Share).",
        tiktokAgent:
          "Velocity awal kencang; komentar debat ringan soal pengalaman cuci AC mendongkrak distribusi For You.",
        youtubeAgent:
          'Trafik pencarian kata kunci "cara kerja drainase AC" mulai masuk stabil dari tab Shorts & Search.',
        facebookAgent:
          "Rasio share per tayangan tertinggi berasal dari segmen keluarga berkat penutup 3 poin praktis.",
      },
      uploadResults: {
        videoTitle:
          "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya? + Antrean Underpass",
        tiktokStatus: "Tayang • 48.2K Views • 79.2% Hold Rate",
        youtubeStatus: "Tayang • 23.9K Views • 78.4% Viewed Ratio",
        facebookStatus: "Tayang • 12.4K Views • 1.180 Shares Grup",
        topPerformerNote:
          "TikTok memimpin jumlah tayangan & komentar baru, sedangkan Facebook memimpin rasio Share (9.4% share-to-view).",
      },
      commentStats: {
        incomingCount: 5,
        repliedCount: 2,
        newTopicRequests: [
          "Lendir biofilm di pipa drainase AC",
          "Lubang air deck drain jalan layang",
        ],
      },
      nextActions: [
        'Gunakan tema "Drainase AC Mampet Lendir" untuk produksi video berikutnya karena permintaannya muncul organik dari komentar',
        "Pertahankan format 3 caption berbeda tiap kali upload ke TikTok, YouTube Shorts, dan Facebook Reels",
      ],
      createdAt: "2026-11-24T17:30:00+07:00",
    },
  ],
};
