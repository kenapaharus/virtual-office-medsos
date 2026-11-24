import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
  variable: "--font-jakarta",
});

export const viewport: Viewport = {
  themeColor: "#0B1120",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "Virtual Office 3 Medsos HQ • Mahi Studio",
  description:
    "Kantor Virtual 24/7 Lintas TikTok, YouTube Shorts & Facebook Reels + Lab Psikologi Penonton & Antrean Cloud Otomatis.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "3 Medsos HQ",
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="dark">
      <body
        className={`${plusJakarta.className} min-h-screen bg-[#0B1120] text-[#F8FAFC] antialiased selection:bg-sky-500/30 selection:text-sky-100`}
      >
        {children}
      </body>
    </html>
  );
}
