import type { Metadata } from "next";
import "./globals.css";
import { SessionProvider } from "@/lib/session-context";

export const metadata: Metadata = {
  title: "Strata — Guided Audiobook Experiences",
  description:
    "Turn the world's greatest public domain books into guided, immersive audio experiences with AI-powered commentary, ambient atmospheres, and interactive Q&A.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
