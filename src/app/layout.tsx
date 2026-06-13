import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SessionProvider } from "@/lib/session-context";
import { RegisterSW } from "@/lib/register-sw";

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
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-[#111010] text-[#EDE8E0] antialiased">
        <SessionProvider>{children}</SessionProvider>
        <RegisterSW />
      </body>
    </html>
  );
}
