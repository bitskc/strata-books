import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Strata — Guided Audiobook Experiences",
    short_name: "Strata",
    description:
      "Turn the world's greatest public domain books into guided, immersive audio experiences.",
    start_url: "/app/library",
    display: "standalone",
    background_color: "#111010",
    theme_color: "#111010",
    orientation: "portrait-primary",
    categories: ["books", "education", "entertainment"],
    icons: [
      {
        src: "/api/pwa-icon?size=192",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/api/pwa-icon?size=512",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/api/pwa-icon?size=512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
