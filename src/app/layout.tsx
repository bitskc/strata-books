import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SessionProvider } from "@/lib/session-context";
import { RegisterSW } from "@/lib/register-sw";
import { Analytics } from "@vercel/analytics/next";

// Self-hosted (OFL-licensed, committed to the repo) — no render-blocking
// @import, no third-party font request at build or runtime.
const dmSans = localFont({
  src: [
    { path: "../fonts/dm-sans-latin-300-normal.woff2", weight: "300", style: "normal" },
    { path: "../fonts/dm-sans-latin-300-italic.woff2", weight: "300", style: "italic" },
    { path: "../fonts/dm-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/dm-sans-latin-400-italic.woff2", weight: "400", style: "italic" },
    { path: "../fonts/dm-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "../fonts/dm-sans-latin-500-italic.woff2", weight: "500", style: "italic" },
    { path: "../fonts/dm-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "../fonts/dm-sans-latin-600-italic.woff2", weight: "600", style: "italic" },
  ],
  variable: "--font-dm-sans",
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

const dmSerif = localFont({
  src: [
    { path: "../fonts/dm-serif-display-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../fonts/dm-serif-display-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-dm-serif",
  display: "swap",
  fallback: ["Georgia", "serif"],
});

export const metadata: Metadata = {
  title: "Strata — Guided Audiobook Experiences",
  description:
    "The classics were written for everyone. Now they listen that way. AI-guided narration, ambient atmospheres, and commentary that makes great books finally accessible.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Strata",
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  themeColor: "#111010",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
  // No maximumScale — pinch-zoom must stay available (WCAG 1.4.4).
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${dmSans.variable} ${dmSerif.variable}`}>
      <body className="bg-obsidian text-stone antialiased">
        <SessionProvider>{children}</SessionProvider>
        <RegisterSW />
        <Analytics />
      </body>
    </html>
  );
}
