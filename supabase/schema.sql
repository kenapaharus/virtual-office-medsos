-- ============================================================================
-- MAHI VIRTUAL OFFICE — 3 MEDSOS HQ (TikTok, YouTube Shorts, Facebook Reels)
-- Idempotent PostgreSQL Schema + Storage Bucket + Initial Seed Data
-- Target: Supabase Free Tier (100% Gratis, Tanpa Kartu Kredit)
-- Cara Pakai: Copy seluruh isi file ini -> Buka Supabase SQL Editor -> Klik RUN
-- Aman dijalankan berulang kali (Idempotent: IF NOT EXISTS + ON CONFLICT)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABEL ANTREAN & KATALOG VIDEO LINTAS 3 PLATFORM (videos_queue)
-- ----------------------------------------------------------------------------
create table if not exists public.videos_queue (
  id text primary key default ('vid-' || substr(gen_random_uuid()::text, 1, 8)),
  title text not null,
  hook_line text not null default '',
  caption text not null default '',
  storage_path text not null default '',
  status text not null default 'scheduled',
  scheduled_for timestamptz,
  tiktok_id text,
  youtube_id text,
  fb_id text,
  created_at timestamptz not null default now()
);

create index if not exists idx_videos_queue_status_scheduled
  on public.videos_queue (status, scheduled_for asc);

create index if not exists idx_videos_queue_created_at
  on public.videos_queue (created_at desc);

-- ----------------------------------------------------------------------------
-- 2. TABEL METRIK PERFORMA HARIAN PER PLATFORM (platform_metrics)
-- ----------------------------------------------------------------------------
create table if not exists public.platform_metrics (
  id text primary key default ('met-' || substr(gen_random_uuid()::text, 1, 8)),
  video_id text not null references public.videos_queue(id) on delete cascade,
  platform text not null check (platform in ('tiktok', 'youtube', 'facebook')),
  views integer not null default 0,
  likes integer not null default 0,
  comments integer not null default 0,
  shares integer not null default 0,
  retention_pct numeric(5,2) not null default 0,
  followers_delta integer not null default 0,
  captured_at timestamptz not null default now()
);

create index if not exists idx_platform_metrics_video_platform_time
  on public.platform_metrics (video_id, platform, captured_at desc);

create index if not exists idx_platform_metrics_captured_at
  on public.platform_metrics (captured_at desc);

-- ----------------------------------------------------------------------------
-- 3. TABEL STATUS & LAPORAN MEJA 5 AGEN AI (agent_reports)
-- ----------------------------------------------------------------------------
create table if not exists public.agent_reports (
  agent_id text primary key,
  name text not null,
  role text not null,
  badge_color text not null default '#FFE45E',
  status text not null default 'standby',
  current_activity text not null default '',
  kpi_label text not null default '',
  kpi_value text not null default '',
  kpi_delta text not null default '',
  latest_summary text not null default '',
  action_items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 4. TABEL OTAK PSIKOLOGI & BUKU RUMUS ILMIAH (agent_brain_playbook)
-- ----------------------------------------------------------------------------
create table if not exists public.agent_brain_playbook (
  id text primary key default ('rule-' || substr(gen_random_uuid()::text, 1, 8)),
  principle_name text not null,
  psychology_mechanism text not null,
  empirical_finding text not null,
  win_rate_lift text not null default '',
  confidence_score integer not null default 80 check (confidence_score between 0 and 100),
  paper_citation jsonb not null default '{}'::jsonb,
  status text not null default 'testing',
  updated_at timestamptz not null default now()
);

create index if not exists idx_playbook_confidence
  on public.agent_brain_playbook (confidence_score desc, updated_at desc);

-- ----------------------------------------------------------------------------
-- 5. TABEL RADAR TREN HARIAN INDONESIA (trend_radar)
-- ----------------------------------------------------------------------------
create table if not exists public.trend_radar (
  id text primary key default ('tr-' || substr(gen_random_uuid()::text, 1, 8)),
  trend_topic text not null,
  source text not null default 'Google Trends ID',
  velocity_label text not null default '',
  behavior_angle text not null default '',
  ready_hook text not null default '',
  outline_beats jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_trend_radar_created_at
  on public.trend_radar (created_at desc);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RLS) UNTUK DASHBOARD & WORKER CLOUD
-- ----------------------------------------------------------------------------
alter table public.videos_queue enable row level security;
alter table public.platform_metrics enable row level security;
alter table public.agent_reports enable row level security;
alter table public.agent_brain_playbook enable row level security;
alter table public.trend_radar enable row level security;

drop policy if exists "Allow public read videos_queue" on public.videos_queue;
create policy "Allow public read videos_queue"
  on public.videos_queue for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow queue insert videos_queue" on public.videos_queue;
create policy "Allow queue insert videos_queue"
  on public.videos_queue for insert
  to anon, authenticated
  with check (true);

drop policy if exists "Allow public read platform_metrics" on public.platform_metrics;
create policy "Allow public read platform_metrics"
  on public.platform_metrics for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow public read agent_reports" on public.agent_reports;
create policy "Allow public read agent_reports"
  on public.agent_reports for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow public read agent_brain_playbook" on public.agent_brain_playbook;
create policy "Allow public read agent_brain_playbook"
  on public.agent_brain_playbook for select
  to anon, authenticated
  using (true);

drop policy if exists "Allow public read trend_radar" on public.trend_radar;
create policy "Allow public read trend_radar"
  on public.trend_radar for select
  to anon, authenticated
  using (true);

grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant select on public.videos_queue, public.platform_metrics, public.agent_reports, public.agent_brain_playbook, public.trend_radar to anon, authenticated;
grant insert on public.videos_queue to anon, authenticated;

-- Catatan: GitHub Actions Worker menggunakan SUPABASE_SERVICE_ROLE_KEY
-- yang secara otomatis memiliki hak penuh baca/tulis ke seluruh tabel & bucket.

-- ----------------------------------------------------------------------------
-- 7. STORAGE BUCKET PRIVATE UNTUK FILE MP4 ANTREAN CLOUD (videos-queue)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('videos-queue', 'videos-queue', false)
on conflict (id) do nothing;

-- ============================================================================
-- 8. SEED DATA AWAL — AGAR KANTOR LANGSUNG HIDUP BEGITU SQL DIJALANKAN!
-- ============================================================================

-- 8A. Seed 5 Meja Agen AI
insert into public.agent_reports (
  agent_id, name, role, badge_color, status, current_activity,
  kpi_label, kpi_value, kpi_delta, latest_summary, action_items, updated_at
)
values
  (
    'chief',
    'Chief Manager HQ',
    'Koordinator Lintas 3 Platform',
    '#FFE45E',
    'working',
    'Menyusun rangkuman performa harian & mengecek antrean jam 18:30 WIB',
    'Total Views 7H',
    '84.6K',
    '+34.8%',
    'Video edukasi infrastruktur sehari-hari dengan gaya Ghibli 2.5D menghasilkan rata-rata hold-rate 77.4% di 3 platform. Video "Underpass Gak Kelelep" siap tayang terjadwal jam 18:30 WIB dari Cloud tanpa perlu laptop menyala.',
    '["Pastikan slot prime-time 18:30 WIB terisi minimal 1 video di Supabase Queue", "Pertahankan pola visual cross-section bawah tanah di detik ke-12 s/d ke-28", "Balas 3 pertanyaan teratas di komentar TikTok dengan format video lanjutan"]'::jsonb,
    now() - interval '15 minutes'
  ),
  (
    'tiktok',
    'Agent TikTok',
    'Spesialis FYP, Hook & Inbox/Direct Post',
    '#38BDF8',
    'analyzing',
    'Memantau velocity views 2 jam pertama & klaster pertanyaan komentar',
    '3s Hold Rate',
    '84.1%',
    '+6.2%',
    'Kartu pembuka Frame-1 "KENAPA KITA HARUS..." terbukti menekan drop-off detik pertama karena penonton muted langsung membaca konflik sebelum audio masuk.',
    '["Gunakan kata bunyi onomatope (\"JEGLUG!\") di tengah video sebagai pattern interrupt", "41 komentar menanyakan \"gimana cara kerja sumur resapan jalan tol?\" -> masuk kandidat ide"]'::jsonb,
    now() - interval '28 minutes'
  ),
  (
    'youtube',
    'Agent YouTube Shorts',
    'Spesialis Retention Curve & SEO Judul',
    '#EF4444',
    'working',
    'Menarik laporan Viewed vs Swiped Away dari YouTube Analytics API v3',
    'Viewed Ratio',
    '78.4%',
    '+5.4%',
    'Judul dengan struktur kontradiksi ("Hujan Deres Tapi Kok Gak Kelelep?") mengalahkan judul deskriptif biasa sebesar +21% rasio klik/tahan di Shorts shelf.',
    '["Jaga durasi Shorts edukasi di rentang 55–72 detik untuk maksimalisasi watch-time kumulatif", "Tambahkan kata kunci \"Rahasia\" atau \"Ternyata\" di 45 karakter pertama judul"]'::jsonb,
    now() - interval '28 minutes'
  ),
  (
    'facebook',
    'Agent Facebook Reels',
    'Spesialis Shareability & Grup Komunitas',
    '#60A5FA',
    'standby',
    'Mengevaluasi rasio Share per 1.000 tayangan via Meta Graph API',
    'Total Shares',
    '1,180',
    '+42.0%',
    'Audiens Facebook Reels sangat responsif pada penutup berbentuk "3 Penyebab Praktis" — memicu orang men-share ke grup warga/keluarga sebagai informasi bermanfaat.',
    '["Selalu tutup naskah dengan 3 poin ringkas yang mudah diingat & dibagikan", "Sertakan kalimat tanya ringan di akhir caption FB Page untuk memancing diskusi warga"]'::jsonb,
    now() - interval '28 minutes'
  ),
  (
    'behavior_lab',
    'Lab Human Behavior & Tren',
    'Peneliti Psikologi Penonton & Radar Tren Harian',
    '#A78BFA',
    'analyzing',
    'Mengawinkan Google Trends ID hari ini dengan riset Curiosity Gap (OpenAlex)',
    'Aturan Teruji',
    '12 Rumus',
    '+2 Baru',
    'Riset hari ini mengonfirmasi efek "Everyday Anomaly" (fenomena yang sering dilihat di jalan tapi jarang dipahami cara kerjanya, seperti besi jeglug underpass & selang AC) memicu Information-Gap paling kuat pada penonton usia 18–38 tahun.',
    '["3 draf hook berbasis tren cuaca & listrik hari ini sudah siap dipakai produksi", "Aturan \"pembukaan definisi buku teks\" resmi dipensiunkan karena menurunkan retensi -19%"]'::jsonb,
    now() - interval '5 hours'
  )
on conflict (agent_id) do update set
  name = excluded.name,
  role = excluded.role,
  badge_color = excluded.badge_color,
  status = excluded.status,
  current_activity = excluded.current_activity,
  kpi_label = excluded.kpi_label,
  kpi_value = excluded.kpi_value,
  kpi_delta = excluded.kpi_delta,
  latest_summary = excluded.latest_summary,
  action_items = excluded.action_items,
  updated_at = excluded.updated_at;

-- 8B. Seed Antrean & Riwayat Video
insert into public.videos_queue (
  id, title, hook_line, caption, storage_path, status,
  scheduled_for, tiktok_id, youtube_id, fb_id, created_at
)
values
  (
    'vid-underpass-001',
    'Kenapa Underpass Gak Kelelep Saat Hujan Deres? (Ghibli 2.5D)',
    'KENAPA KITA HARUS TAHU RAHASIA UNDERPASS GAK KELELEP?',
    'Hujan deres berjam-jam tapi jalan kolong underpass tetap bisa dilewati motor & mobil. Rahasianya ada di ruang pompa bawah tanah otomatis! #edukasi #infrastruktur #kenapakitaharus',
    'videos-queue/underpass-ghibli-9x16.mp4',
    'scheduled',
    date_trunc('day', now()) + interval '18 hours 30 minutes',
    null,
    null,
    null,
    now() - interval '2 hours'
  ),
  (
    'vid-ac-drain-002',
    'AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?',
    'KENAPA KITA HARUS PASANG SELANG PEMBUANGAN AC?',
    'Padahal kita gak pernah isi air ke dalam AC, tapi tiap hari netes berliter-liter! Ternyata itu uap lembap kamar yang diperas evaporator dingin. #sainsseharihari #edukasi #kenapakitaharus',
    'videos-queue/selang-ac-ghibli-9x16.mp4',
    'published',
    now() - interval '2 days',
    'tt-demo-743910291',
    'dQw4w9WgXcQ',
    'fb-reel-918273645',
    now() - interval '2 days'
  )
on conflict (id) do update set
  title = excluded.title,
  hook_line = excluded.hook_line,
  caption = excluded.caption,
  storage_path = excluded.storage_path,
  status = excluded.status,
  scheduled_for = excluded.scheduled_for,
  tiktok_id = excluded.tiktok_id,
  youtube_id = excluded.youtube_id,
  fb_id = excluded.fb_id;

-- 8C. Seed Metrik Performa 3 Platform
insert into public.platform_metrics (
  id, video_id, platform, views, likes, comments, shares, retention_pct, followers_delta, captured_at
)
values
  ('met-underpass-tt', 'vid-underpass-001', 'tiktok', 0, 0, 0, 0, 0, 0, now()),
  ('met-underpass-yt', 'vid-underpass-001', 'youtube', 0, 0, 0, 0, 0, 0, now()),
  ('met-underpass-fb', 'vid-underpass-001', 'facebook', 0, 0, 0, 0, 0, 0, now()),
  ('met-ac-tt', 'vid-ac-drain-002', 'tiktok', 48200, 4310, 186, 890, 79.20, 640, now() - interval '30 minutes'),
  ('met-ac-yt', 'vid-ac-drain-002', 'youtube', 23950, 1820, 94, 340, 76.80, 310, now() - interval '30 minutes'),
  ('met-ac-fb', 'vid-ac-drain-002', 'facebook', 12470, 910, 112, 1180, 74.10, 145, now() - interval '30 minutes')
on conflict (id) do update set
  views = excluded.views,
  likes = excluded.likes,
  comments = excluded.comments,
  shares = excluded.shares,
  retention_pct = excluded.retention_pct,
  followers_delta = excluded.followers_delta,
  captured_at = excluded.captured_at;

-- 8D. Seed Buku Rumus Human Behavior (Peer-Reviewed Papers)
insert into public.agent_brain_playbook (
  id, principle_name, psychology_mechanism, empirical_finding,
  win_rate_lift, confidence_score, paper_citation, status, updated_at
)
values
  (
    'rule-01',
    'Information-Gap pada Benda Sehari-hari (Everyday Anomaly)',
    'Otak mengalami disonansi ringan saat disadarkan bahwa benda yang dilewati tiap hari (besi underpass, selang AC, lubang jembatan) punya fungsi tersembunyi.',
    'Meningkatkan 3-second hold rate ke >82% dibanding topik abstrak yang jauh dari keseharian penonton.',
    '+26% Hold Rate',
    94,
    '{"title": "The Psychology of Curiosity: A Review and Reinterpretation", "authors": "George Loewenstein", "year": 1994, "journal": "Psychological Bulletin, 116(1), 75–98", "doiOrUrl": "https://doi.org/10.1037/0033-2909.116.1.75"}'::jsonb,
    'proven_winner',
    now()
  ),
  (
    'rule-02',
    'High-Arousal Practical Utility (Social Currency Share)',
    'Orang membagikan konten edukasi singkat ke grup WA/FB ketika isinya memberi "aha moment" praktis yang membuat pengirim terlihat informatif & peduli keselamatan.',
    'Penutup dengan "3 Penyebab Praktis" menggandakan rasio Share di Facebook Reels & TikTok.',
    '+2.4x Shares',
    91,
    '{"title": "What Makes Online Content Viral?", "authors": "Jonah Berger & Katherine L. Milkman", "year": 2012, "journal": "Journal of Marketing Research, 49(2), 192–205", "doiOrUrl": "https://doi.org/10.1509/jmr.10.0353"}'::jsonb,
    'proven_winner',
    now()
  ),
  (
    'rule-03',
    'Multi-Modal Onomatopoeia Pattern Interrupt',
    'Kombinasi teks ledakan visual + bunyi fisik nyata ("JEGLUG!") di detik ke-12 me-reset habituasi atensi tepat sebelum titik rawan swipe tengah video.',
    'Menahan kurva retensi tengah (detik 10–25) tetap datar di atas 75%.',
    '+17% Mid-Retention',
    87,
    '{"title": "Event Perception: A Mind-Brain Perspective", "authors": "Jeffrey M. Zacks, Nicole K. Speer, Khena M. Swallow, Todd S. Braver & Jeremy R. Reynolds", "year": 2007, "journal": "Psychological Bulletin, 133(2), 273–293", "doiOrUrl": "https://doi.org/10.1037/0033-2909.133.2.273"}'::jsonb,
    'testing',
    now()
  )
on conflict (id) do update set
  principle_name = excluded.principle_name,
  psychology_mechanism = excluded.psychology_mechanism,
  empirical_finding = excluded.empirical_finding,
  win_rate_lift = excluded.win_rate_lift,
  confidence_score = excluded.confidence_score,
  paper_citation = excluded.paper_citation,
  status = excluded.status,
  updated_at = excluded.updated_at;

-- 8E. Seed Radar Tren Harian Indonesia
insert into public.trend_radar (
  id, trend_topic, source, velocity_label, behavior_angle, ready_hook, outline_beats, created_at
)
values
  (
    'tr-01',
    'Musim Hujan Deras & Banjir Perkotaan / Drainase Jalan',
    'Google Trends ID',
    'Naik +320% hari ini',
    'Gabungkan kecemasan musim hujan + benda jalan raya yang sering diinjak ban motor/mobil.',
    'Kenapa kita harus tahu fungsi lubang kotak di pinggir flyover pas hujan deres?',
    '["0–3s: Kartu KenapaOpening + visual air mengucur deras dari atas flyover", "4–18s: Bahaya kalau air menggenang di sambungan jembatan (expansion joint)", "19–45s: Potongan pipa drainase jembatan (deck drain) & kemiringan aspal", "46–60s: 3 alasan kenapa kadang tetap muncrat seperti air terjun ke jalan bawah"]'::jsonb,
    now() - interval '3 hours'
  ),
  (
    'tr-02',
    'Tagihan Listrik & Petir Saat Hujan Badai',
    'YouTube Trending ID',
    'Top 12 Sains & Tekno ID',
    'Rasa takut barang elektronik rusak saat petir (Loss Aversion) + miskonsepsi cabut colokan.',
    'Kenapa kita harus kenal besi runcing di atap gedung yang sengaja nantangin petir?',
    '["0–3s: Kartu KenapaOpening + kilat menyambar atap rumah Ghibli", "4–20s: Mitos penangkal petir menolak petir — padahal justru mengundang & menuntunnya!", "21–45s: Animasi kabel grounding tembaga tembus jauh ke dalam tanah basah", "46–62s: Kenapa TV/router tetap bisa kena sambar kalau grounding rumah salah"]'::jsonb,
    now() - interval '2 hours'
  ),
  (
    'tr-03',
    'Rel Kereta Api & Batu Kerikil (Ballast)',
    'Wikipedia ID',
    '+85K pembaca minggu ini',
    'Everyday Anomaly: semua orang pernah lihat batu kerikil di rel kereta tapi jarang tahu kenapa bukan dicor aspal mulus.',
    'Kenapa kita harus naruh jutaan batu kerikil tajam di bawah rel kereta api?',
    '["0–3s: Kartu KenapaOpening + kereta melintas kencang, batu kerikil bergetar sedikit", "4–22s: Apa jadinya kalau rel langsung ditaruh di tanah atau aspal biasa (amblas & memuai bengkok!)", "23–48s: Potongan fungsi batu tajam saling mengunci + meredam getaran ratusan ton + menguras air hujan", "49–64s: Cara mesin khusus memadatkan ulang batu rel setiap beberapa bulan"]'::jsonb,
    now() - interval '1 hour'
  )
on conflict (id) do update set
  trend_topic = excluded.trend_topic,
  source = excluded.source,
  velocity_label = excluded.velocity_label,
  behavior_angle = excluded.behavior_angle,
  ready_hook = excluded.ready_hook,
  outline_beats = excluded.outline_beats;
