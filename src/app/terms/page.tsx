import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms of Service | Mahi Virtual Office — 3 Medsos HQ",
  description:
    "Official Terms of Service for Mahi Virtual Office — 3 Medsos HQ covering TikTok Content Posting API, YouTube Data/Analytics API, and Meta Page Reels API compliance in English and Bahasa Indonesia.",
};

export default function TermsOfServicePage() {
  return (
    <main className="min-h-screen bg-[#0B1120] text-slate-100 px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Header Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-6">
          <div>
            <span className="inline-block rounded-full bg-amber-400/15 px-3 py-1 text-xs font-semibold tracking-wide text-[#FFE45E]">
              OFFICIAL PLATFORM TERMS &amp; CREATOR GOVERNANCE
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Terms of Service / Ketentuan Layanan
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
              href="/privacy"
              className="rounded-lg bg-[#FFE45E] px-4 py-2 font-semibold text-slate-950 transition hover:bg-amber-300"
            >
              Privacy Policy
            </Link>
          </div>
        </div>

        {/* Section 1: Purpose & Authorized Use */}
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
          <h2 className="text-xl font-bold text-white">
            1. Scope of Service &amp; Authorized Use / Ruang Lingkup Layanan
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            <strong>Mahi Virtual Office — 3 Medsos HQ</strong> (&ldquo;the Application&rdquo;) is a
            private, first-party content management, scheduling, and analytics dashboard built to
            manage original vertical educational videos across TikTok, YouTube Shorts, and Facebook
            Page Reels. Access to publishing queues and OAuth tokens is restricted solely to the
            verified channel owner and authorized studio administrators.
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            <em>
              Bahasa Indonesia: Mahi Virtual Office — 3 Medsos HQ adalah aplikasi internal milik
              kreator untuk mengelola jadwal unggah dan analitik video pendek edukasi orisinal di
              TikTok, YouTube Shorts, dan Facebook Page Reels. Akses terbatas hanya untuk pemilik
              akun sah yang telah memberikan otorisasi OAuth 2.0.
            </em>
          </p>
        </section>

        {/* Section 2: Platform API Compliance */}
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
          <h2 className="text-xl font-bold text-white">
            2. Third-Party Platform Compliance / Kepatuhan Ekosistem Platform
          </h2>
          <p className="text-sm text-slate-300">
            By connecting social media accounts to the Application, the operator agrees to comply
            with all applicable developer policies, community guidelines, and terms of service of
            each integrated platform:
          </p>
          <ul className="list-disc space-y-2.5 pl-5 text-sm leading-relaxed text-slate-300">
            <li>
              <strong>TikTok Compliance:</strong> Use of TikTok Login Kit and Content Posting API (
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                user.info.basic
              </code>
              ,{" "}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                video.list
              </code>
              ,{" "}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                video.upload
              </code>
              ,{" "}
              <code className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-amber-300">
                video.publish
              </code>
              ) strictly follows the{" "}
              <a
                href="https://www.tiktok.com/legal/page/global/terms-of-service/en"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-slate-500 hover:text-[#FFE45E]"
              >
                TikTok Terms of Service
              </a>{" "}
              and{" "}
              <a
                href="https://developers.tiktok.com/doc/our-guidelines-developer-guidelines"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-slate-500 hover:text-[#FFE45E]"
              >
                TikTok Developer Guidelines &amp; UX Sharing Requirements
              </a>
              . When using Direct Post, the creator explicitly configures or approves title/caption,
              privacy visibility, interaction settings (Comment, Duet, Stitch), and AI/Commercial
              content labels prior to publication without hidden defaults or unauthorized
              auto-posting.
            </li>
            <li>
              <strong>YouTube Compliance:</strong> By using the YouTube integration, users agree to
              be bound by the{" "}
              <a
                href="https://www.youtube.com/t/terms"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-slate-500 hover:text-[#FFE45E]"
              >
                YouTube Terms of Service
              </a>{" "}
              and Google API Services Terms of Service.
            </li>
            <li>
              <strong>Meta / Facebook Compliance:</strong> Use of the Meta Graph API for Facebook
              Page Reels adheres strictly to the{" "}
              <a
                href="https://developers.facebook.com/terms/"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-slate-500 hover:text-[#FFE45E]"
              >
                Meta Platform Terms
              </a>{" "}
              and Community Standards.
            </li>
          </ul>
          <p className="text-xs leading-relaxed text-slate-400">
            <em>
              Bahasa Indonesia: Penggunaan integrasi TikTok, YouTube Shorts, dan Facebook Reels
              tunduk sepenuhnya pada Ketentuan Layanan masing-masing platform. Setiap publikasi
              video dilakukan berdasarkan konfigurasi eksplisit kreator (judul, privasi, pengaturan
              komentar/duet/stitch, serta label konten) tanpa manipulasi maupun spam otomatis.
            </em>
          </p>
        </section>

        {/* Section 3: Content Ownership & Prohibited Conduct */}
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
          <h2 className="text-xl font-bold text-white">
            3. Intellectual Property &amp; Prohibited Use / Hak Cipta &amp; Larangan Penggunaan
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-300">
            <li>
              <strong>Creator Ownership:</strong> The creator retains 100% ownership and
              intellectual property rights over all original scripts, animations, voiceovers,
              thumbnails, and video files queued through the Application.
            </li>
            <li>
              <strong>Prohibited Activities:</strong> The Application may never be used to upload
              copyrighted third-party material without authorization, generate spam or artificial
              engagement (fake views, likes, comments, or followers), bypass platform rate limits,
              or harvest data from external social media users.
            </li>
          </ul>
          <p className="text-xs leading-relaxed text-slate-400">
            <em>
              Bahasa Indonesia: Seluruh hak kekayaan intelektual atas video animasi, naskah, dan
              suara tetap 100% menjadi milik kreator. Aplikasi ini dilarang keras digunakan untuk
              mengunggah karya berhak cipta pihak lain tanpa izin, melakukan spam, memanipulasi
              interaksi palsu, atau mengambil data pengguna lain.
            </em>
          </p>
        </section>

        {/* Section 4: Disclaimer, Termination & Governing Law */}
        <section className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
          <h2 className="text-xl font-bold text-white">
            4. Service Availability, Termination &amp; Governing Law / Ketersediaan Layanan &amp; Hukum
          </h2>
          <p className="text-sm leading-relaxed text-slate-300">
            The Application relies on free-tier cloud infrastructure (Vercel, Supabase, GitHub
            Actions) and upstream platform APIs (TikTok, Google, Meta). It is provided &ldquo;AS
            IS&rdquo; without warranty of uninterrupted uptime if upstream APIs undergo maintenance
            or quota limits. You may terminate use and revoke OAuth tokens at any time as detailed
            in our{" "}
            <Link
              href="/privacy#data-deletion"
              className="underline decoration-slate-500 hover:text-[#FFE45E]"
            >
              Privacy Policy &amp; Data Deletion section
            </Link>
            . These Terms are governed by the laws of the Republic of Indonesia.
          </p>
          <p className="text-xs leading-relaxed text-slate-400">
            <em>
              Bahasa Indonesia: Aplikasi ini disediakan &ldquo;sebagaimana adanya&rdquo; mengikuti
              ketersediaan API resmi TikTok, YouTube, dan Meta. Pengguna dapat menghentikan layanan
              serta mencabut seluruh token akses kapan saja melalui prosedur pada halaman Kebijakan
              Privasi. Ketentuan ini diatur berdasarkan hukum Negara Republik Indonesia.
            </em>
          </p>
        </section>
      </div>
    </main>
  );
}
