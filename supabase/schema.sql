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
    'scheduled',
    now() - interval '2 days',
    null,
    null,
    null,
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


-- ============================================================================
-- 9. COLLABORATIVE 6-AGENT UPGRADE:
--    - Per-Platform Upload Metadata on videos_queue
--    - Theme -> Full Script -> 3-Algorithm Caption Packages (theme_script_packages)
--    - Anti-AI-Slop Comment Reply Inbox & Auto-Reply Log (social_comments)
--    - Chief Engineer Morning (07:00 WIB) & Afternoon (17:30 WIB) Reports (chief_briefings)
-- ============================================================================

alter table public.videos_queue add column if not exists script_text text not null default '';
alter table public.videos_queue add column if not exists tiktok_caption text not null default '';
alter table public.videos_queue add column if not exists tiktok_hashtags text not null default '';
alter table public.videos_queue add column if not exists youtube_title text not null default '';
alter table public.videos_queue add column if not exists youtube_description text not null default '';
alter table public.videos_queue add column if not exists youtube_hashtags text not null default '';
alter table public.videos_queue add column if not exists fb_caption text not null default '';
alter table public.videos_queue add column if not exists fb_hashtags text not null default '';
alter table public.videos_queue add column if not exists algorithm_notes jsonb not null default '{}'::jsonb;

update public.videos_queue
set storage_path = 'videos-queue/tiktok-underpass-ghibli.mp4',
    tiktok_caption = 'Hujan deres berjam-jam tapi jalan kolong underpass gak kelelep kayak kolam renang. Pernah denger bunyi "JEGLUG" pas lewat besi melintangnya? Itu gerbang pertamanya!',
    tiktok_hashtags = '#kenapakitaharus #infrastruktur #caraKerja #underpass #edukasisains',
    youtube_title = 'Hujan Deras Tapi Underpass Gak Banjir? Ini Rahasianya! #Shorts',
    youtube_description = 'Kenapa kita harus tahu cara kerja ruang pompa otomatis bawah tanah (sump pit) dan grill besi underpass saat hujan deras? Simak potongan mekanismenya dalam 60 detik.',
    youtube_hashtags = '#Shorts #Infrastruktur #SainsSehariHari #CaraKerja',
    fb_caption = 'Sering lewat jalan kolong underpass pas hujan deras dan kepikiran kenapa airnya gak ngumpul jadi banjir? Ternyata di balik dinding betonnya ada ruang penampung raksasa & pompa pelampung otomatis yang nyala sendiri tanpa nunggu petugas datang. Pernah ngalamin underpass dekat rumah yang pompanya telat nyala?',
    fb_hashtags = '#EdukasiWarga #InfrastrukturKota #InfoBermanfaat #KenapaKitaHarus'
where id = 'vid-underpass-001';

-- 9A. Tabel Paket Kolaborasi Agen Behavior: Saran Tema -> Saran Naskah -> Paket Caption 3 Medsos
create table if not exists public.theme_script_packages (
  id text primary key default ('pkg-' || substr(gen_random_uuid()::text, 1, 8)),
  theme_title text not null,
  hook_line text not null,
  status text not null default 'script_ready',
  source_label text not null default 'Riset 3 Medsos + Komentar Penonton',
  audience_demand_summary text not null default '',
  three_platform_signals jsonb not null default '{}'::jsonb,
  psychological_angle text not null default '',
  script_scenes jsonb not null default '[]'::jsonb,
  full_voiceover_text text not null default '',
  upload_pack jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_theme_script_packages_created
  on public.theme_script_packages (created_at desc);

-- 9B. Tabel Kotak Komentar & Balasan Manusia Anti-AI-Slop (3 Medsos)
create table if not exists public.social_comments (
  id text primary key default ('cmt-' || substr(gen_random_uuid()::text, 1, 8)),
  video_id text not null default 'vid-ac-drain-002',
  video_title text not null default '',
  platform text not null check (platform in ('tiktok', 'youtube', 'facebook')),
  external_comment_id text,
  author_name text not null default '@penonton',
  comment_text text not null,
  intent_type text not null default 'question',
  draft_reply text not null default '',
  final_reply text,
  anti_slop_score integer not null default 95,
  anti_slop_notes text not null default 'Conversational Human Voice (Liebrecht et al., 2021) — tanpa template pembuka AI',
  reply_status text not null default 'pending_review',
  is_audience_request boolean not null default false,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);

create index if not exists idx_social_comments_created
  on public.social_comments (created_at desc);

-- 9C. Tabel Laporan Chief Engineer / Manager (Pagi 07:00 WIB & Sore 17:30 WIB)
create table if not exists public.chief_briefings (
  id text primary key default ('brief-' || substr(gen_random_uuid()::text, 1, 8)),
  slot text not null check (slot in ('morning', 'afternoon')),
  report_date date not null default current_date,
  time_wib_label text not null default '07:00 WIB',
  headline text not null,
  summary_text text not null,
  team_work_recap jsonb not null default '{}'::jsonb,
  upload_results jsonb not null default '{}'::jsonb,
  comment_stats jsonb not null default '{}'::jsonb,
  next_actions jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_chief_briefings_created
  on public.chief_briefings (created_at desc);

alter table public.theme_script_packages enable row level security;
alter table public.social_comments enable row level security;
alter table public.chief_briefings enable row level security;

drop policy if exists "Allow public read theme_script_packages" on public.theme_script_packages;
create policy "Allow public read theme_script_packages"
  on public.theme_script_packages for select to anon, authenticated using (true);

drop policy if exists "Allow public write theme_script_packages" on public.theme_script_packages;
create policy "Allow public write theme_script_packages"
  on public.theme_script_packages for all to anon, authenticated using (true) with check (true);

drop policy if exists "Allow public read social_comments" on public.social_comments;
create policy "Allow public read social_comments"
  on public.social_comments for select to anon, authenticated using (true);

drop policy if exists "Allow public write social_comments" on public.social_comments;
create policy "Allow public write social_comments"
  on public.social_comments for all to anon, authenticated using (true) with check (true);

drop policy if exists "Allow public read chief_briefings" on public.chief_briefings;
create policy "Allow public read chief_briefings"
  on public.chief_briefings for select to anon, authenticated using (true);

drop policy if exists "Allow public write chief_briefings" on public.chief_briefings;
create policy "Allow public write chief_briefings"
  on public.chief_briefings for all to anon, authenticated using (true) with check (true);

grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant select, insert, update on public.videos_queue, public.theme_script_packages, public.social_comments, public.chief_briefings to anon, authenticated;
grant select on public.platform_metrics, public.agent_reports, public.agent_brain_playbook, public.trend_radar to anon, authenticated;

-- 9D. Seed Paket Kolaborasi Lengkap (Tema -> Naskah Utuh -> Caption 3 Algoritma)
insert into public.theme_script_packages (
  id, theme_title, hook_line, status, source_label, audience_demand_summary,
  three_platform_signals, psychological_angle, script_scenes, full_voiceover_text, upload_pack, created_at
)
values
  (
    'pkg-drainase-ac-01',
    'Drainase AC: Kenapa Selang Air AC Bisa Mampet Lendir Padahal Cuma Uap Udara?',
    'Kenapa kita harus pasang pipa drainase AC miring dan gak boleh asal ditekuk?',
    'script_ready',
    '47 Komentar Penonton Lintas 3 Medsos + Tren Cuaca Panas Lembap',
    'Banyak penonton video AC sebelumnya kaget pas tahu air AC berasal dari uap lembap kamar, lalu nanya: "Bang kalau itu cuma embun udara bersih, kok selang AC rumah gue bisa mampet lendir jeli sampai bocor netes ke kasur?"',
    '{"tiktok": "Komentar ramai debat soal selang AC ditiup mulut vs disedot vakum — cocok buat pancing diskusi di 3 detik awal.", "youtube": "Pencarian tinggi kata kunci \"AC bocor netes air di indoor\" — penonton YT Shorts betah nonton potongan cara kerja talang kondensat.", "facebook": "Topik masalah rumah tangga paling sering di-share bapak/ibu ke grup keluarga supaya hemat biaya panggil tukang cuci AC."}'::jsonb,
    'Everyday Anomaly + Loss Aversion Rumah Tangga (Loewenstein, 1994; Berger & Milkman, 2012): gabungan rasa penasaran asal-usul lendir jeli (biofilm debu + embun dingin) dan solusi praktis anti-bocor.',
    '[
      {"timeRange": "0–3s", "voiceoverLine": "Kenapa kita harus pasang pipa drainase AC miring dan gak boleh asal ditekuk sedikit pun?", "visualDirection": "Kartu pembuka KENAPA KITA HARUS + tetesan air tiba-tiba jatuh dari unit AC indoor tepat ke atas bantal kasur.", "retentionTrigger": "Frame-1 Visual Conflict + Brand Hook"},
      {"timeRange": "4–16s", "voiceoverLine": "Padahal air yang keluar dari AC itu cuma uap lembap udara kamar yang mengembun di kisi dingin. Tapi anehnya, selang pembuangannya sering mampet lendir bening kayak jeli!", "visualDirection": "Zoom masuk ke dalam kisi evaporator dingin lalu potongan penampang selang drainase transparan yang tersumbat gumpalan jeli biofilm.", "retentionTrigger": "Curiosity Gap — dari mana datangnya jeli kalau cuma embun?"},
      {"timeRange": "17–38s", "voiceoverLine": "Tersangkanya adalah debu halus dan sel kulit mati di kamar yang lolos dari filter, nempel di talang air dingin AC, lalu jadi makanan bakteri pembentuk lendir biofilm. Begitu selang drainase dipasang agak mendatar atau melengkung naik sedikit aja, air gak kuat dorong lendir itu keluar!", "visualDirection": "Animasi 2.5D perbandingan pipa miring lancar (kemiringan 1–2 derajat) vs pipa melengkung yang bikin air menggenang balik dan tumpah dari talang indoor.", "retentionTrigger": "Dual-Channel Visual Cross-Section (Mayer)"},
      {"timeRange": "39–58s", "voiceoverLine": "Makanya ada tiga aturan wajib biar AC gak ngompol di kamar: bersihin saringan debu dua minggu sekali, pastiin selang pembuangan turun terus tanpa cekungan air, dan jangan taruh ujung selang nempel langsung ke got berlumut. Di rumah kalian pernah kejadian AC tiba-tiba netes tengah malam?", "visualDirection": "3 kartu ikon ringkas + adegan penutup karakter lega tidur nyenyak.", "retentionTrigger": "3 Poin Praktis (FB Share Trigger) + Pertanyaan Komentar"}
    ]'::jsonb,
    'Kenapa kita harus pasang pipa drainase AC miring dan gak boleh asal ditekuk sedikit pun? Padahal air yang keluar dari AC itu cuma uap lembap udara kamar yang mengembun di kisi dingin. Tapi anehnya, selang pembuangannya sering mampet lendir bening kayak jeli! Tersangkanya adalah debu halus dan sel kulit mati di kamar yang lolos dari filter, nempel di talang air dingin AC, lalu jadi makanan bakteri pembentuk lendir biofilm. Begitu selang drainase dipasang agak mendatar atau melengkung naik sedikit aja, air gak kuat dorong lendir itu keluar! Makanya ada tiga aturan wajib biar AC gak ngompol di kamar: bersihin saringan debu dua minggu sekali, pastiin selang pembuangan turun terus tanpa cekungan air, dan jangan taruh ujung selang nempel langsung ke got berlumut. Di rumah kalian pernah kejadian AC tiba-tiba netes tengah malam?',
    '{
      "tiktok": {
        "caption": "Kirain cuma embun udara bersih, kok selang drainase AC bisa mampet lendir jeli sampai netes ke kasur? Ternyata ini biang kerok di balik talang indoor AC. Tim pernah niup selang AC sendiri mana suaranya?",
        "hashtags": ["#kenapakitaharus", "#drainaseac", "#acbocor", "#caraKerjaAC", "#edukasirumah"],
        "searchKeywords": ["kenapa ac netes air di dalam", "cara kerja drainase ac", "selang ac mampet lendir"],
        "algorithmFitNote": "Kalimat pembuka mengandung keyword pencarian TikTok SEO (\"selang drainase AC mampet lendir\") + kalimat akhir memancing cerita pengalaman penonton di komentar untuk mendongkrak rasio interaksi FYP."
      },
      "youtube": {
        "title": "AC Tiba-Tiba Netes Air di Kamar? Rahasia Pipa Drainase AC! #Shorts",
        "description": "Kenapa kita harus memasang pipa drainase AC miring tanpa cekungan? Pelajari dari mana asal lendir jeli (biofilm) penyumbat talang pembuangan air AC dan 3 cara mencegah AC bocor di kamar tidur.",
        "hashtags": ["#Shorts", "#CaraKerjaAC", "#MasalahRumah", "#SainsSehariHari"],
        "algorithmFitNote": "Judul 65 karakter menaruh masalah utama di 4 kata pertama untuk menahan rasio Viewed vs Swiped Away >78% dan menangkap trafik YouTube Search sepanjang tahun."
      },
      "facebook": {
        "caption": "Bapak/Ibu di rumah pernah kaget AC kamar tiba-tiba netes air deras padahal freon masih dingin? Masalahnya hampir selalu bukan di mesin, tapi di lendir biofilm yang menyumbat kemiringan pipa drainase pembuangan airnya.\n\nSimpan 3 cek cepat di akhir video ini biar gak panik panggil tukang tengah malam. Di rumah biasanya cuci AC berapa bulan sekali?",
        "hashtags": ["#TipsRumahTangga", "#RawatAC", "#InfoKeluarga", "#KenapaKitaHarus"],
        "shareTriggerQuestion": "Di rumah biasanya cuci AC berapa bulan sekali biar selang gak mampet?",
        "algorithmFitNote": "Gaya bahasa akrab keluarga + nilai hemat biaya servis memicu penonton Facebook Reels membagikan video ke grup WhatsApp keluarga & grup warga komplek."
      }
    }'::jsonb,
    now() - interval '40 minutes'
  ),
  (
    'pkg-sumur-tol-02',
    'Drainase Flyover & Jembatan: Kenapa Air Hujan di Atas Tol Gak Menggenang Licin?',
    'Kenapa kita harus bikin lubang kotak besi di pinggir jalan layang dan flyover?',
    'suggested_theme',
    '41 Komentar TikTok @kenapahrs + Google Trends Musim Hujan',
    'Penonton TikTok & YouTube penasaran setelah bahas underpass: kalau jalan di kolong pakai pompa bawah tanah, gimana cara buang air hujan di atas jembatan layang biar mobil gak kena aquaplaning?',
    '{"tiktok": "Visual air muncrat dari pipa bawah flyover sangat familiar bagi pemotor kota — langsung memicu efek \"gue sering lihat ini!\".", "youtube": "Topik aquaplaning & struktur deck drain jembatan punya retensi tinggi di segmen penonton otomotif & teknik.", "facebook": "Edukasi keselamatan berkendara saat hujan deras sangat kuat memicu share antar komuter."}'::jsonb,
    'Spatial Presence + Everyday Infrastructure Curiosity (Wirth et al., 2007): mengaktifkan bayangan visual pengalaman berkendara waktu hujan deras.',
    '[
      {"timeRange": "0–3s", "voiceoverLine": "Kenapa kita harus bikin deretan lubang kotak besi di pinggir flyover dan jalan tol layang?", "visualDirection": "Kartu KENAPA KITA HARUS + ban mobil melintas cepat membelah air tipis menuju lubang deck drain besi.", "retentionTrigger": "Hook Visual Jalan Layang Hujan"},
      {"timeRange": "4–18s", "voiceoverLine": "Kalau aspal jalan layang dibuat rata kayak lantai keramik rumah, genangan air setebal setengah senti aja udah cukup bikin ban mobil melayang kehilangan cengkeraman alias aquaplaning!", "visualDirection": "Simulasi ban kehilangan traksi di atas lapisan air.", "retentionTrigger": "High-Arousal Safety Stakes"},
      {"timeRange": "19–45s", "voiceoverLine": "Rahasianya, permukaan jalan layang sengaja dicor miring dua persen ke arah samping menuju lubang deck drain, lalu disalurkan lewat pipa panjang yang menempel di tiang pancang sampai ke saluran bawah.", "visualDirection": "Potongan melintang kemiringan beton flyover + jalur pipa vertikal di tiang jembatan.", "retentionTrigger": "Diagram Cross-Section Mekanisme"},
      {"timeRange": "46–60s", "voiceoverLine": "Kalau lubang besi itu ketutup sampah plastik atau daun kering, air langsung meluap jadi kolam berbahaya di atas jembatan. Pernah kena guyuran air terjun dadakan waktu lewat di kolong jalan tol?", "visualDirection": "3 dampak mampet + adegan humor ringan pemotor menghindar cipratan.", "retentionTrigger": "Relatable Everyday Closing Question"}
    ]'::jsonb,
    'Kenapa kita harus bikin deretan lubang kotak besi di pinggir flyover dan jalan tol layang? Kalau aspal jalan layang dibuat rata kayak lantai keramik rumah, genangan air setebal setengah senti aja udah cukup bikin ban mobil melayang kehilangan cengkeraman alias aquaplaning! Rahasianya, permukaan jalan layang sengaja dicor miring dua persen ke arah samping menuju lubang deck drain, lalu disalurkan lewat pipa panjang yang menempel di tiang pancang sampai ke saluran bawah. Kalau lubang besi itu ketutup sampah plastik atau daun kering, air langsung meluap jadi kolam berbahaya di atas jembatan. Pernah kena guyuran air terjun dadakan waktu lewat di kolong jalan tol?',
    '{
      "tiktok": {
        "caption": "Pernah kehujanan dua kali gara-gara lewat di bawah pipa jalan layang yang bocor? Ini cara kerja lubang deck drain di atas flyover biar mobil gak selip aquaplaning.",
        "hashtags": ["#kenapakitaharus", "#jalantol", "#flyover", "#aquaplaning", "#infrastruktur"],
        "searchKeywords": ["fungsi lubang di pinggir jalan tol", "apa itu aquaplaning jalan tol", "pipa air flyover"],
        "algorithmFitNote": "Mengaitkan pengalaman lucu/kesal pemotor di kolong flyover untuk memancing komentar cerita pribadi."
      },
      "youtube": {
        "title": "Kenapa Jalan Tol Layang Gak Pernah Rata? Bahaya Aquaplaning! #Shorts",
        "description": "Cara kerja kemiringan aspal jembatan layang dan lubang deck drain mencegah ban mobil melayang (aquaplaning) saat hujan deras.",
        "hashtags": ["#Shorts", "#Otomotif", "#Infrastruktur", "#EdukasiJalanRaya"],
        "algorithmFitNote": "Kata kunci \"Aquaplaning\" & \"Jalan Tol\" memiliki volume pencarian stabil di YouTube Shorts Indonesia."
      },
      "facebook": {
        "caption": "Buat yang tiap hari nyetir mobil atau naik motor lewat flyover pas hujan deras: ternyata aspal jalan layang sengaja dibuat miring ke pinggir demi mencegah ban melayang (aquaplaning).\n\nHati-hati kalau lihat genangan di bahu kiri flyover karena tandanya lubang deck drain sedang tersumbat. Share ke keluarga yang sering pulang kerja malam waktu hujan!",
        "hashtags": ["#KeselamatanBerkendara", "#InfoJalanRaya", "#MusimHujan", "#KenapaKitaHarus"],
        "shareTriggerQuestion": "Jalur flyover mana di kota kalian yang paling sering menggenang kalau hujan deras?",
        "algorithmFitNote": "Peringatan keselamatan komuter memicu share tinggi ke grup keluarga & komunitas pengemudi."
      }
    }'::jsonb,
    now() - interval '20 minutes'
  )
on conflict (id) do update set
  theme_title = excluded.theme_title,
  hook_line = excluded.hook_line,
  status = excluded.status,
  source_label = excluded.source_label,
  audience_demand_summary = excluded.audience_demand_summary,
  three_platform_signals = excluded.three_platform_signals,
  psychological_angle = excluded.psychological_angle,
  script_scenes = excluded.script_scenes,
  full_voiceover_text = excluded.full_voiceover_text,
  upload_pack = excluded.upload_pack;

-- 9E. Seed Komentar Penonton Lintas 3 Medsos + Draf Balasan Manusia (Anti-AI-Slop)
insert into public.social_comments (
  id, video_id, video_title, platform, author_name, comment_text, intent_type,
  draft_reply, final_reply, anti_slop_score, anti_slop_notes, reply_status, is_audience_request, created_at, replied_at
)
values
  (
    'cmt-tt-01',
    'vid-ac-drain-002',
    'AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?',
    'tiktok',
    '@rizky_pratama99',
    'Lah kirain selama ini air AC itu gara2 freonnya bocor mencair bang wkwk',
    'debate',
    'Banyak yang ngira gitu bang, padahal kalau freon yang bocor mah wujudnya gas langsung nguap abis dan AC-nya langsung panas, bukan netes air berember-ember gini.',
    'Banyak yang ngira gitu bang, padahal kalau freon yang bocor mah wujudnya gas langsung nguap abis dan AC-nya langsung panas, bukan netes air berember-ember gini.',
    97,
    'CHV Partikel Lisan ("mah", "gini") + Fakta Spesifik Kontras Gas vs Embun — 0% pembuka robotik (Jakesch et al., 2023; Liebrecht et al., 2021)',
    'auto_replied',
    false,
    now() - interval '3 hours',
    now() - interval '2 hours 50 minutes'
  ),
  (
    'cmt-tt-02',
    'vid-ac-drain-002',
    'AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?',
    'tiktok',
    '@dika_teknik',
    'Bang kalau itu cuma embun udara bersih, kok selang AC kamar gue bisa mampet lendir bening kayak agar-agar ya?',
    'topic_request',
    'Nah itu gara-gara debu halus kamar yang lolos filter kecampur air dingin di talang, jadinya lumut biofilm kayak jeli. Menarik nih, gue bikinin animasi potongannya di video berikutnya ya!',
    null,
    96,
    'Langsung jawab inti mekanisme 1 kalimat + jadikan umpan video baru tanpa basa-basi AI (Reinikainen et al., 2020)',
    'pending_review',
    true,
    now() - interval '1 hour 20 minutes',
    null
  ),
  (
    'cmt-yt-01',
    'vid-ac-drain-002',
    'AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?',
    'youtube',
    '@hendra_wijaya',
    'Berarti air tetesan AC itu murni kayak air suling dong? Aman buat ngisi air aki atau nyiram tanaman gak?',
    'question',
    'Buat nyiram tanaman aman banget karena mineralnya rendah mirip air hujan, tapi jangan dipakai buat air aki atau diminum ya soalnya udah kecampur debu dan bakteri dari sirip evaporator.',
    'Buat nyiram tanaman aman banget karena mineralnya rendah mirip air hujan, tapi jangan dipakai buat air aki atau diminum ya soalnya udah kecampur debu dan bakteri dari sirip evaporator.',
    95,
    'Substantif 2 klausa proporsional untuk penonton YouTube + batas keamanan jelas (Javornik et al., 2020; Barcelos et al., 2018)',
    'replied',
    false,
    now() - interval '4 hours',
    now() - interval '3 hours 45 minutes'
  ),
  (
    'cmt-fb-01',
    'vid-ac-drain-002',
    'AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?',
    'facebook',
    'Pak Bambang Suryono',
    'Pantesan pas musim hujan kemarin air dari selang AC di teras makin deras netesnya dibanding musim kemarau. Penjelasannya gampang dipahami mas.',
    'praise',
    'Betul banget Pak Bambang, pas musim hujan kelembapan udara luar jauh lebih tinggi jadi uap air yang diperas kisi dingin AC ikut naik berkali lipat.',
    null,
    96,
    'Sapaan kontekstual sopan-hangat khas kultur Facebook Reels tanpa emoji berlebihan (Gretry et al., 2017)',
    'pending_review',
    false,
    now() - interval '55 minutes',
    null
  ),
  (
    'cmt-yt-02',
    'vid-ac-drain-002',
    'AC Bukan Mesin Air, Kok Ada Selang Pembuangannya?',
    'youtube',
    '@nanda_railfans',
    'Bahas juga dong bang kenapa jalan layang tol kalau hujan airnya gak ngumpul jadi kolam padahal tinggi di atas!',
    'topic_request',
    'Siap, rahasianya ada di kemiringan cor beton 2 persen sama lubang deck drain di pinggir bahu tol. Udah masuk antrean riset minggu ini ya!',
    null,
    94,
    'Teaser spesifik 1 fakta + konfirmasi masuk antrean riset Behavior Lab',
    'pending_review',
    true,
    now() - interval '35 minutes',
    null
  )
on conflict (id) do update set
  draft_reply = excluded.draft_reply,
  anti_slop_score = excluded.anti_slop_score,
  anti_slop_notes = excluded.anti_slop_notes,
  is_audience_request = excluded.is_audience_request;

-- 9F. Seed Laporan Chief Engineer / Manager: Pagi (07:00 WIB) & Sore (17:30 WIB)
insert into public.chief_briefings (
  id, slot, report_date, time_wib_label, headline, summary_text,
  team_work_recap, upload_results, comment_stats, next_actions, created_at
)
values
  (
    'brief-morning-today',
    'morning',
    current_date,
    '07:00 WIB • Laporan Pagi Tim',
    'Tema & Naskah "Drainase AC Mampet Lendir" Siap + 2 Komentar Semalam Sudah Dibalas',
    'Selamat pagi Mahi! Pagi ini tim 6 agen sudah menyelesaikan riset lintas 3 medsos. Dari 47 komentar penonton + tren hari ini, Agen Behavior sudah menyiapkan 2 Saran Tema lengkap beserta Naskah Utuh & Paket Caption/Hashtag khusus algoritma TikTok, YouTube Shorts, dan Facebook Reels. Agen TikTok & YouTube juga sudah membalas komentar teknis semalam dengan gaya manusia asli (skor Anti-AI-Slop 96/100).',
    '{
      "behaviorLab": "Menyelesaikan paket Tema -> Naskah -> Caption 3 Algoritma untuk \"Drainase AC Mampet Lendir\" & \"Lubang Deck Drain Flyover\" dari request penonton.",
      "uploadAgent": "Menyiapkan slot tayang prime-time 18:30 WIB untuk \"Underpass Gak Kelelep\" dengan 3 caption & hashtag berbeda sesuai algoritma masing-masing medsos.",
      "tiktokAgent": "Membalas komentar miskonsepsi freon bocor & menandai request topik lendir selang AC dari @dika_teknik.",
      "youtubeAgent": "Membalas pertanyaan pemanfaatan air kondensat AC & menangkap request topik drainase jalan tol layang.",
      "facebookAgent": "Menyiapkan balasan hangat untuk diskusi warga soal debit air AC saat musim hujan."
    }'::jsonb,
    '{
      "videoTitle": "Kenapa Underpass Gak Kelelep Saat Hujan Deres? (Siap Tayang Hari Ini)",
      "tiktokStatus": "Caption FYP + 5 Hashtag Niche Siap (18:30 WIB)",
      "youtubeStatus": "Judul SEO <65 Karakter + #Shorts Siap (18:30 WIB)",
      "facebookStatus": "Caption Shareability Warga + Pertanyaan Diskusi Siap (18:30 WIB)",
      "topPerformerNote": "Video referensi \"Selang Pembuangan AC\" masih mencetak +1.180 shares di FB & 79.2% retensi di TikTok."
    }'::jsonb,
    '{
      "incomingCount": 5,
      "repliedCount": 2,
      "newTopicRequests": ["Kenapa selang drainase AC bisa mampet lendir jeli?", "Cara kerja pembuangan air hujan di atas jalan tol layang / flyover"]
    }'::jsonb,
    '[
      "Cek & setujui 3 draf balasan komentar manusia di menu Balas Komentar (1 klik)",
      "Buka Studio Behavior -> cek Naskah Utuh \"Drainase AC\" atau kirim langsung ke Agen Upload",
      "Pastikan video antrean 18:30 WIB siap dievaluasi pada Laporan Sore jam 17:30 WIB"
    ]'::jsonb,
    now() - interval '1 hour 30 minutes'
  ),
  (
    'brief-afternoon-today',
    'afternoon',
    current_date,
    '17:30 WIB • Laporan Sore & Evaluasi Upload',
    'Evaluasi Upload Lintas 3 Algoritma & Rekap Respon Penonton Sore Ini',
    'Laporan sore Mahi: Paket metadata khusus 3 algoritma terbukti bekerja beda karakter namun saling menguatkan — TikTok unggul di kecepatan komentar 2 jam pertama berkat kalimat pancingan pengalaman, YouTube Shorts stabil di rasio Viewed vs Swiped Away 78.4% berkat judul kontradiksi, dan Facebook Reels menyumbang share grup tertinggi. Semua komentar pertanyaan teknis yang masuk sore ini sudah disiapkan balasan manusianya.',
    '{
      "behaviorLab": "Mengunci 2 pertanyaan komentar sore ini menjadi antrean tema esok pagi.",
      "uploadAgent": "Memastikan setiap video yang diupload memakai 3 racikan caption/judul/hashtag berbeda (TikTok SEO, YT Title Hook, FB Community Share).",
      "tiktokAgent": "Velocity awal kencang; komentar debat ringan soal pengalaman cuci AC mendongkrak distribusi For You.",
      "youtubeAgent": "Trafik pencarian kata kunci \"cara kerja drainase AC\" mulai masuk stabil dari tab Shorts & Search.",
      "facebookAgent": "Rasio share per tayangan tertinggi berasal dari segmen keluarga berkat penutup 3 poin praktis."
    }'::jsonb,
    '{
      "videoTitle": "AC Bukan Mesin Air, Kok Ada Selang Pembuangannya? + Antrean Underpass",
      "tiktokStatus": "Tayang • 48.2K Views • 79.2% Hold Rate",
      "youtubeStatus": "Tayang • 23.9K Views • 78.4% Viewed Ratio",
      "facebookStatus": "Tayang • 12.4K Views • 1.180 Shares Grup",
      "topPerformerNote": "TikTok memimpin jumlah tayangan & komentar baru, sedangkan Facebook memimpin rasio Share (9.4% share-to-view)."
    }'::jsonb,
    '{
      "incomingCount": 5,
      "repliedCount": 2,
      "newTopicRequests": ["Lendir biofilm di pipa drainase AC", "Lubang air deck drain jalan layang"]
    }'::jsonb,
    '[
      "Gunakan tema \"Drainase AC Mampet Lendir\" untuk produksi video berikutnya karena permintaannya muncul organik dari komentar",
      "Pertahankan format 3 caption berbeda tiap kali upload ke TikTok, YouTube Shorts, dan Facebook Reels"
    ]'::jsonb,
    now() - interval '15 minutes'
  )
on conflict (id) do update set
  headline = excluded.headline,
  summary_text = excluded.summary_text,
  team_work_recap = excluded.team_work_recap,
  upload_results = excluded.upload_results,
  comment_stats = excluded.comment_stats,
  next_actions = excluded.next_actions;


-- ============================================================================
-- 10. PRIVATE CLOUD SYSTEM SETTINGS (Telegram Bot 2-Way Config & Automation Flags)
--     Strictly locked to service_role ONLY (never readable by public anon key!)
-- ============================================================================
create table if not exists public.system_settings (
  key text primary key,
  value text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.system_settings enable row level security;
revoke all on public.system_settings from anon, authenticated;
grant all privileges on public.system_settings to service_role;

-- ============================================================================
-- 11. HARDENING BUCKET UPLOAD VIDEO (idempotent, aman dijalankan berulang)
--     Bucket privat 50 MB. Route /api/queue/upload-url juga membuat bucket ini
--     otomatis bila belum ada, tetapi blok ini memastikan limit & visibilitas
--     benar sejak setup awal.
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('videos-queue', 'videos-queue', false, 52428800)
on conflict (id) do update
  set public = false,
      file_size_limit = 52428800;
