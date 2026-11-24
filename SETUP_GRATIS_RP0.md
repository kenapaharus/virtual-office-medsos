# Panduan Setup 15 Menit — 100% GRATIS (Rp 0 & TANPA Kartu Kredit)

Panduan ini dirancang khusus agar **Mahi Virtual Office — 3 Medsos HQ** bisa langsung jalan **24/7 di Cloud (walaupun laptop dimatikan total)** dan bisa dipantau seperti aplikasi HP tanpa keluar biaya sepeser pun dan **tanpa diminta kartu kredit/debit** di satu layanan pun.

---

## Ringkasan Arsitektur Rp 0 Kita

| Komponen Kantor | Layanan Gratis | Kuota Gratis | Kartu Kredit? |
| :--- | :--- | :--- | :---: |
| **Database + Gudang MP4** | **Supabase Free Tier** | 500 MB DB + 1 GB Storage | **TIDAK PERLU** |
| **Otak AI Riset & Evaluasi** | **Google AI Studio (Gemini)** | Gratis hingga ribuan request/hari | **TIDAK PERLU** |
| **Mesin Otomatis 24/7 (Cron)** | **GitHub Actions** | 2.000 menit/bulan (Publik: Unlimited!) | **TIDAK PERLU** |
| **Web Kantor + Aplikasi HP** | **Vercel Hobby** | 100 GB Bandwidth + HTTPS gratis | **TIDAK PERLU** |
| **Notifikasi Laporan ke HP** | **Telegram `@BotFather`** | Unlimited pesan gratis selamanya | **TIDAK PERLU** |

---

## Langkah 1 — Buat Database & Gudang Video di Supabase (3 Menit)

1. [ ] Buka **https://supabase.com** lalu klik **Start your project** dan login memakai akun **GitHub** (gratis, tidak minta kartu kredit).
2. [ ] Klik **New Project**:
   - **Name**: `virtual-office-medsos`
   - **Database Password**: Buat password kuat (simpan di catatan).
   - **Region**: Pilih `Southeast Asia (Singapore)` agar cepat dari Indonesia.
   - Klik **Create new project** (tunggu ~45 detik sampai aktif).
3. [ ] Di menu kiri Supabase, klik ikon **SQL Editor** &rarr; klik **+ New query**.
4. [ ] Buka file [`supabase/schema.sql`](./supabase/schema.sql) di folder proyek ini, **Copy seluruh isinya**, tempel ke SQL Editor Supabase, lalu klik tombol hijau **Run**.
   > Begitu muncul tulisan *Success*, 5 tabel + bucket `videos-queue` + data awal 5 agen AI langsung terisi otomatis!
5. [ ] Ambil 3 kunci Supabase di menu kiri **Project Settings (ikon gerigi) &rarr; API**:
   - Copy **Project URL** &rarr; simpan sebagai `NEXT_PUBLIC_SUPABASE_URL`
   - Copy kunci **`anon` `public`** &rarr; simpan sebagai `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - Copy kunci **`service_role` `secret`** (klik *Reveal*) &rarr; simpan sebagai `SUPABASE_SERVICE_ROLE_KEY` *(jangan pernah bagikan kunci ini ke orang lain)*.

---

## Langkah 2 — Ambil Kunci Otak AI Gemini Tanpa Billing (1 Menit)

> **PENTING:** Jangan lewat Google Cloud Vertex AI (karena itu minta Billing/Kartu Kredit). Lewat **Google AI Studio** 100% gratis tanpa kartu kredit!

1. [ ] Buka **https://aistudio.google.com/apikey** dan login dengan akun Gmail biasa.
2. [ ] Klik tombol biru **Create API key**.
3. [ ] Pilih **Create API key in new project** (jangan sambungkan ke akun Cloud Billing apa pun).
4. [ ] Copy kode yang diawali `AIzaSy...` &rarr; simpan sebagai `GEMINI_API_KEY`.

---

## Langkah 3 — Naikkan ke GitHub + Pasang Secrets Agar Jalan 24/7 Saat Laptop Mati (4 Menit)

Mesin pengunggah terjadwal & periset tren harian hidup di server **GitHub Actions**, jadi tetap bekerja tepat waktu walaupun laptop mati atau dibawa tidur.

1. [ ] Buka **https://github.com/new**, buat repository baru bernama `virtual-office-medsos` (boleh **Private** untuk kuota gratis 2.000 menit/bulan, atau **Public** jika kode aman karena semua kunci rahasia disimpan di *Secrets*).
2. [ ] Jalankan perintah ini di terminal folder proyek untuk mengunggah kode ke GitHub:
   ```powershell
   git init
   git add .
   git commit -m "feat: initial Mahi Virtual Office 3 Medsos HQ"
   git branch -M main
   git remote add origin https://github.com/USERNAME_KAMU/virtual-office-medsos.git
   git push -u origin main
   ```
3. [ ] Di halaman repository GitHub kamu, buka tab **Settings** &rarr; menu kiri **Secrets and variables** &rarr; klik **Actions**.
4. [ ] Klik tombol hijau **New repository secret** satu per satu untuk memasukkan kunci yang sudah kamu kumpulkan:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY`
   - *(Tambahkan kunci YouTube, FB, TikTok, dan Telegram dari Langkah 5 setelah dibuat)*
5. [ ] Buka tab **Actions** di GitHub &rarr; jika ada tombol hijau *I understand my workflows, go ahead and enable them*, klik tombol tersebut. Kamu juga bisa mengetes jalan kapan saja lewat tombol **Run workflow**!

---

## Langkah 4 — Deploy 1-Klik ke Vercel + Pasang Jadi Aplikasi di HP (3 Menit)

1. [ ] Buka **https://vercel.com/signup** &rarr; pilih paket **Hobby (Free)** &rarr; klik **Continue with GitHub** (tanpa kartu kredit).
2. [ ] Klik **Add New... &rarr; Project** &rarr; pilih repository `virtual-office-medsos` klik **Import**.
3. [ ] Buka bagian **Environment Variables**, lalu masukkan 3 kunci Supabase:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
4. [ ] Klik **Deploy**! Dalam ~1 menit kamu akan mendapat alamat resmi gratis, misalnya:
   - Dashboard Kantor: `https://virtual-office-medsos.vercel.app`
   - Halaman Legal TikTok/Meta (otomatis siap!):
     - `https://virtual-office-medsos.vercel.app/privacy`
     - `https://virtual-office-medsos.vercel.app/terms`
     - `https://virtual-office-medsos.vercel.app/privacy#data-deletion`

### Cara Pasang Jadi Aplikasi Layar Penuh di HP (PWA):
- **Android (Chrome):** Buka URL Vercel kamu di Chrome HP &rarr; ketuk titik tiga (`⋮`) di pojok kanan atas &rarr; pilih **Tambahkan ke layar utama / Install app**.
- **iPhone (Safari):** Buka URL Vercel kamu di Safari &rarr; ketuk tombol **Share** (kotak panah ke atas di bawah) &rarr; pilih **Add to Home Screen**.
- Sekarang ikon **Virtual Office** muncul di layar depan HP kamu persis seperti aplikasi native!

---

## Langkah 5 — Sambungkan Kunci API 3 Medsos + Telegram Bot (4 Menit)

### 5A. Telegram Bot Laporan ke HP (`@BotFather` — 1 Menit)
1. [ ] Buka aplikasi Telegram, cari akun resmi **`@BotFather`** (centang biru) &rarr; kirim pesan `/newbot`.
2. [ ] Beri nama bot (misal: `Mahi HQ Bot`) dan username berakhiran `bot` (misal: `mahi_hq_office_bot`).
3. [ ] Copy HTTP API Token yang diberikan &rarr; simpan ke GitHub Secrets sebagai `TELEGRAM_BOT_TOKEN`.
4. [ ] Buka bot barumu dan klik **Start**, lalu cari **`@userinfobot`** di Telegram dan klik **Start** untuk melihat angka `Id` akunmu &rarr; simpan sebagai `TELEGRAM_CHAT_ID`.

### 5B. YouTube Shorts — Data & Analytics API v3 (Tanpa Billing!)
1. [ ] Buka **https://console.cloud.google.com/** &rarr; buat Project baru *(abaikan banner Free Trial $300 — JANGAN klik Activate Billing agar tidak minta kartu kredit!)*.
2. [ ] Masuk ke **APIs & Services &rarr; Library**, cari lalu klik **Enable** pada dua API gratis ini:
   - **YouTube Data API v3**
   - **YouTube Analytics API**
3. [ ] Masuk ke **APIs & Services &rarr; OAuth consent screen**:
   - Pilih **External**, isi App name `Mahi Virtual Office`, lalu di bagian **Test users** tambahkan alamat Gmail channel YouTube kamu sendiri.
4. [ ] Masuk ke **APIs & Services &rarr; Credentials &rarr; + Create Credentials &rarr; OAuth client ID**:
   - Application type: **Web application**
   - Authorized redirect URIs: tambahkan `https://developers.google.com/oauthplayground`
   - Copy **Client ID** (`YOUTUBE_CLIENT_ID`) dan **Client Secret** (`YOUTUBE_CLIENT_SECRET`).
5. [ ] Buka **https://developers.google.com/oauthplayground**:
   - Klik ikon gerigi (⚙️) di kanan atas &rarr; centang **Use your own OAuth credentials** &rarr; tempel Client ID & Client Secret tadi.
   - Di kolom kiri, pilih **YouTube Data API v3** (`youtube.upload`, `youtube.readonly`) dan **YouTube Analytics API v2** (`yt-analytics.readonly`) &rarr; klik **Authorize APIs**.
   - Login dengan akun YouTube kamu &rarr; klik **Exchange authorization code for tokens** &rarr; copy **Refresh token** ke GitHub Secrets sebagai `YOUTUBE_REFRESH_TOKEN`.
   - Isi juga `YOUTUBE_CHANNEL_ID` (bisa dilihat di `https://www.youtube.com/account_advanced`).

### 5C. Facebook Page Reels — Meta Graph API
1. [ ] Buka **https://developers.facebook.com/apps** &rarr; klik **Create App** &rarr; pilih **Other &rarr; Business**.
2. [ ] Di **App Settings &rarr; Basic**, isi:
   - **Privacy Policy URL**: `https://NAMA-APP-KAMU.vercel.app/privacy`
   - **Terms of Service URL**: `https://NAMA-APP-KAMU.vercel.app/terms`
   - **User Data Deletion URL**: `https://NAMA-APP-KAMU.vercel.app/privacy#data-deletion`
3. [ ] Buka **Tools &rarr; Graph API Explorer**:
   - Pilih aplikasi kamu, klik **Get Token &rarr; Get Page Access Token**.
   - Centang izin: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `publish_video`.
   - Klik ikon info (`i`) di sebelah token &rarr; **Open in Access Token Tool** &rarr; klik **Extend Access Token** agar menjadi token jangka panjang (60 hari / non-expiring Page token).
4. [ ] Simpan ID Halaman FB ke `FB_PAGE_ID` dan tokennya ke `FB_PAGE_ACCESS_TOKEN` di GitHub Secrets.

### 5D. TikTok — Strategi Cerdas `INBOX_DRAFT` (Hari ke-1) & `DIRECT_POST` (Setelah Review)
1. [ ] Buka **https://developers.tiktok.com/** &rarr; login dengan akun TikTok &rarr; klik **Manage apps &rarr; Connect an app**.
2. [ ] Di bagian konfigurasi Web URL, masukkan halaman resmi yang sudah kita siapkan:
   - **Terms of Service URL**: `https://NAMA-APP-KAMU.vercel.app/terms`
   - **Privacy Policy URL**: `https://NAMA-APP-KAMU.vercel.app/privacy`
3. [ ] Tambahkan produk **Login Kit** & **Content Posting API**, aktifkan scope:
   - `user.info.basic`, `video.list`, `video.upload`, `video.publish`.
4. [ ] **Trik Langsung Jalan di Hari Pertama:**
   - Sebelum aplikasi lulus review publik TikTok, gunakan **Sandbox / Mode `INBOX_DRAFT`** (`TIKTOK_POST_MODE=INBOX_DRAFT`). Video dari antrean Cloud akan otomatis masuk ke **Kotak Masuk (Inbox) aplikasi TikTok di HP kamu** lengkap dengan notifikasi—kamu tinggal ketuk **Post** 1 detik!
   - Sambil jalan, klik **Submit for Review** (gratis!). Karena halaman `/privacy` dan `/terms` kamu sudah bilingual dan mencantumkan seluruh scope resmi TikTok, setelah disetujui kamu tinggal mengubah `TIKTOK_POST_MODE=DIRECT_POST` di GitHub Secrets agar posting 100% tanpa sentuh HP!

---

## Ceklis Verifikasi Akhir (Siap Tempur!)

- [ ] Tabel di Supabase sudah terisi setelah klik **Run** pada `supabase/schema.sql`.
- [ ] Buka lokal (`npm run dev`) atau URL Vercel &rarr; indikator status berubah menjadi **Supabase Live**.
- [ ] Halaman `/privacy` dan `/terms` bisa dibuka publik untuk verifikasi TikTok & Meta.
- [ ] GitHub Actions Secrets sudah tersimpan & jadwal cron aktif berjalan otomatis 24/7 walaupun laptop mati.
