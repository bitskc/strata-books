"use client";

import { PlayerProvider } from "@/lib/player-context";
import { MiniPlayer } from "@/components/player/mini-player";

/**
 * /app segment layout: hosts the global audio player so playback survives
 * route changes, and mounts the persistent mini-player on every app screen.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <PlayerProvider>
      {children}
      <MiniPlayer />
    </PlayerProvider>
  );
}
