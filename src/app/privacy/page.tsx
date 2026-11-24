import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy Policy | Mahi Virtual Office — 3 Medsos HQ",
  description:
    "Official Privacy Policy and OAuth Data Disclosure (TikTok Login Kit & Content Posting API, YouTube Data & Analytics API, Meta Graph Page Reels API) in English and Bahasa Indonesia.",
};

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#0B1120] text-slate-100 px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Header Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <span className="inline-block rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold tracking-wide text-[#FFE45E]">
              OFFICIAL OAUTH &amp; API COMPLIANCE DOCUMENT
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Privacy Policy / Kebijakan Privasi
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Application: <strong>Mahi Virtual Office — 3 Medsos HQ</strong>{" "}
              &bull; Effective Date: November 24, 2026 &bull; Version 1.0
            </p>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Link
              href="/"
              className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 font-medium text-slate-200 transition hover:border-[#FFE45E] hover:text-[#FFE45E]"
            >
              &larr; Dashboard HQ
            </Link>
            <Link
              href="/terms"
              className="rounded-lg bg-[#FFE45E] px-4 py-2 font-semibold text-slate-950 transition hover:bg-amber-300"
            >
              Terms of Service
            </Link>
          </div>
        </div>

        {/* Summary Banner for App Reviewers */}
        <section className="rounded-2xl border border-sky-500/30 bg-slate-900/80 p-6">
          <h2 className="text-lg font-semibold text-sky-300">
            App Review Summary (TikTok for Developers, Google/YouTube &amp; Meta)
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            <strong>Mahi Virtual Office — 3 Medsos HQ</strong> is a{" "}
            <strong>first-party creator studio, scheduling queue, and self-analytics application</strong>{" "}
            operated exclusively by the authorized account owner (Mahi). It connects only to the
            creator&apos;s own social media channels via official OAuth 2.0 APIs to publish original
            educational short-form videos and inspect post performance. We{" "}
            <strong>never</strong> sell, rent, monetize, scrape, or share user data with third
            parties or external advertisers.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-slate-400">
            <em>
              Ringkasan Bahasa Indonesia: Aplikasi ini adalah studio manajemen konten pribadi milik
              kreator sendiri (first-party) untuk menjadwalkan video edukasi orisinal dan membaca
              analitik performa akun milik sendiri melalui OAuth 2.0 resmi. Kami tidak pernah
              menjual, menyewakan, atau membagikan data apa pun kepada pihak ketiga.
            </em>
          </p>
        </section>

        {/* Section 1: OAuth Scopes & Data Collected */}
        <section className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
          <h2 className="text-xl font-bold text-white">
            1. OAuth Scopes &amp; Data We Access / Izin OAuth &amp; Data yang Diakses
          </h2>
          <p className="text-sm text-slate-300">
            We strictly request the minimum OAuth scopes required to operate scheduled publishing
            and first-party performance reporting across three platforms:
          </p>

          <div className="space-y-4">
            {/* TikTok */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <h3 className="font-semibold text-[#38BDF8]">
                A. TikTok for Developers API (Login Kit &amp; Content Posting API)
              </h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-300">
                <li>
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    user.info.basic
                  </code>{" "}
                  — Used solely to verify the authenticated creator&apos;s TikTok open_id, display
                  name, and avatar inside the private Virtual Office dashboard.
                </li>
                <li>
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    video.list
                  </code>{" "}
                  — Used to read performance statistics (views, likes, comments, shares, timestamps)
                  of public videos published on the creator&apos;s own TikTok account.
                </li>
                <li>
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    video.upload
                  </code>{" "}
                  — Used to upload queued original MP4 educational shorts to the creator&apos;s
                  TikTok Inbox Drafts (<code className="text-xs">UPLOAD_TO_TIKTOK</code> / Inbox
                  mode) for review and posting.
                </li>
                <li>
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    video.publish
                  </code>{" "}
                  — Used to publish scheduled original educational videos via TikTok Direct Post API
                  strictly in accordance with creator-configured privacy level, caption, duet/stitch
                  /comment toggles, and commercial content disclosures.
                </li>
              </ul>
            </div>

            {/* YouTube */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <h3 className="font-semibold text-rose-400">
                B. YouTube Data API v3 &amp; YouTube Analytics API v3
              </h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-300">
                <li>
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    youtube.upload
                  </code>{" "}
                  &amp;{" "}
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    youtube.readonly
                  </code>{" "}
                  — Used to upload scheduled YouTube Shorts to the authorized channel and retrieve
                  video metadata and public engagement counts.
                </li>
                <li>
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    yt-analytics.readonly
                  </code>{" "}
                  — Used to read aggregated retention curves, average percentage viewed, and
                  Viewed-vs-Swiped-Away metrics for the creator&apos;s own Shorts.
                </li>
                <li>
                  <strong>Google Limited Use Disclosure:</strong> Our use and transfer to any other
                  app of information received from Google APIs adheres strictly to the{" "}
                  <a
                    href="https://developers.google.com/terms/api-services-user-data-policy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-slate-500 hover:text-[#FFE45E]"
                  >
                    Google API Services User Data Policy
                  </a>
                  , including the Limited Use requirements, and Google&apos;s{" "}
                  <a
                    href="https://policies.google.com/privacy"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-slate-500 hover:text-[#FFE45E]"
                  >
                    Privacy Policy
                  </a>
                  .
                </li>
              </ul>
            </div>

            {/* Meta / Facebook */}
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
              <h3 className="font-semibold text-blue-400">
                C. Meta Graph API — Facebook Page Reels API
              </h3>
              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-300">
                <li>
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    pages_show_list
                  </code>
                  ,{" "}
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    pages_read_engagement
                  </code>
                  ,{" "}
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    pages_manage_posts
                  </code>
                  , &amp;{" "}
                  <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                    publish_video
                  </code>{" "}
                  — Used solely to publish scheduled Reels to the creator&apos;s own Facebook Page
                  and retrieve Page Reels insights (plays, reactions, comments, shares, average
                  watch time). No personal Facebook profile friend lists or private messages are
                  ever accessed.
                </li>
              </ul>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-slate-400">
            <em>
              Bahasa Indonesia: Kami hanya menggunakan izin OAuth minimum di atas untuk mengunggah
              video edukasi terjadwal ke TikTok (`user.info.basic`, `video.list`, `video.upload`,
              `video.publish`), YouTube Shorts, dan Facebook Page Reels milik kreator sendiri, serta
              membaca statistik tayangan, retensi, suka, komentar, dan bagikan guna evaluasi kualitas
              konten.
            </em>
          </p>
        </section>

        {/* Section 2: How Data Is Used & Stored */}
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
          <h2 className="text-xl font-bold text-white">
            2. Data Storage, Security &amp; Retention / Penyimpanan &amp; Retensi Data
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
            <li>
              <strong>Encrypted Credential Storage:</strong> OAuth 2.0 access tokens and refresh
              tokens are stored exclusively in encrypted server-side environment secrets (GitHub
              Actions Encrypted Secrets and Vercel Encrypted Environment Variables). Tokens are
              never exposed to client-side browsers or public repositories.
            </li>
            <li>
              <strong>Database &amp; Media Storage:</strong> Video queue files (`.mp4`) and
              aggregated post metrics (views, likes, comments, shares, retention percentage) are
              stored in a private, Row-Level-Security (RLS) protected Supabase PostgreSQL &amp;
              Storage bucket controlled solely by the creator.
            </li>
            <li>
              <strong>AI Trend &amp; Retention Analysis:</strong> Aggregated, non-personal video
              performance numbers (e.g., hold-rate percentages and public topic keywords) may be
              summarized using Google Gemini API to generate internal script improvement notes. No
              personal viewer identifiers or OAuth credentials are ever sent to AI models.
            </li>
            <li>
              <strong>Retention Period:</strong> Queued video files may be purged after successful
              multi-platform publication. Historical post metrics are retained only while the
              creator maintains the Virtual Office workspace and are permanently deleted within{" "}
              <strong>24 hours</strong> upon account disconnection or deletion request.
            </li>
          </ul>
          <p className="text-xs leading-relaxed text-slate-400">
            <em>
              Bahasa Indonesia: Seluruh token akses disimpan terenkripsi di sisi server (GitHub
              Secrets &amp; Vercel Environment Variables) dan tidak pernah terekspos ke publik. Data
              metrik video disimpan di database privat Supabase berproteksi RLS dan langsung dihapus
              maksimal dalam 24 jam apabila akses aplikasi dicabut.
            </em>
          </p>
        </section>

        {/* Section 3: Revocation & Meta/TikTok Data Deletion Instructions */}
        <section
          id="data-deletion"
          className="space-y-4 rounded-2xl border border-amber-400/30 bg-slate-900/70 p-6"
        >
          <h2 className="text-xl font-bold text-[#FFE45E]">
            3. Revoking Access &amp; User Data Deletion Instructions / Pencabutan Izin &amp; Penghapusan Data
          </h2>
          <p className="text-sm text-slate-300">
            You may revoke OAuth permissions at any time directly from each platform&apos;s official
            security settings, which immediately stops all API access:
          </p>
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-300">
            <li>
              <strong>TikTok Revocation:</strong> Open the TikTok app &rarr;{" "}
              <em>Profile &rarr; Menu (&equiv;) &rarr; Settings and privacy &rarr; Security and permissions &rarr; Manage app permissions</em>{" "}
              &rarr; Select <strong>Mahi Virtual Office</strong> &rarr; Tap{" "}
              <strong>Remove access</strong>.
            </li>
            <li>
              <strong>Google / YouTube Revocation:</strong> Visit{" "}
              <a
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-slate-500 hover:text-[#FFE45E]"
              >
                https://myaccount.google.com/permissions
              </a>{" "}
              &rarr; Select <strong>Mahi Virtual Office</strong> &rarr; Click{" "}
              <strong>Remove Access</strong>.
            </li>
            <li>
              <strong>Meta / Facebook Page Revocation:</strong> Open Facebook{" "}
              <em>Settings &amp; Privacy &rarr; Settings &rarr; Business Integrations</em> &rarr;
              Select <strong>Mahi Virtual Office</strong> &rarr; Click <strong>Remove</strong>.
            </li>
            <li>
              <strong>Complete Database Deletion (Meta &amp; TikTok Data Deletion Callback/Procedure):</strong>{" "}
              To permanently erase all stored video metadata, metrics rows, and queued files, run{" "}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                TRUNCATE public.videos_queue, public.platform_metrics CASCADE;
              </code>{" "}
              in your Supabase SQL Editor or submit a deletion request via the contact channel
              below. All associated records are purged within 24 hours.
            </li>
          </ol>
          <p className="text-xs leading-relaxed text-slate-400">
            <em>
              Bahasa Indonesia: Anda dapat mencabut izin kapan saja melalui menu Keamanan &amp; Izin
              Aplikasi di TikTok, halaman Google Account Permissions, atau Business Integrations di
              Facebook. Begitu akses dicabut atau penghapusan diminta, seluruh token dan data
              terkait dihentikan serta dihapus permanen dalam maksimal 24 jam.
            </em>
          </p>
        </section>

        {/* Section 4: Contact */}
        <section className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 text-sm text-slate-300">
          <h2 className="text-lg font-bold text-white">
            4. Contact &amp; Data Controller / Kontak Pengelola Data
          </h2>
          <p className="mt-2">
            Data Controller: <strong>Mahi Studio — Virtual Office 3 Medsos HQ</strong> (Indonesia).
            For any privacy, OAuth compliance, or data deletion inquiries regarding TikTok, YouTube,
            or Meta integrations, please contact the administrator via the official repository issue
            tracker or creator business email registered in the respective Developer Portal.
          </p>
        </section>
      </div>
    </main>
  );
}
