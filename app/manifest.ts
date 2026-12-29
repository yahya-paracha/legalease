import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "LegalEase — Legal Help. Made Easier.",
    short_name: "LegalEase",
    description:
      "Verified Pakistani lawyers, plain-language legal guidance, and an AI assistant grounded in Pakistan Code & Sindh Code.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0d2b43",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  };
}
