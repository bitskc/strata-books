import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SessionProvider } from "@/lib/session-context";

export const metadata: Metadata = {
  title: "Strata — Guided Audiobook Experiences",
  description:
    "Turn the world's greatest public domain books into guided, immersive audio experiences with AI-powered commentary, ambient atmospheres, and interactive Q&A.",
};

export const viewport: Viewport = {
  themeColor: "#0F0B08",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-[#0F0B08] text-[#F5F0E8] antialiased">
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
