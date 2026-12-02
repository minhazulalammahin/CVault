import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CVora — AI Recruitment & CV Scanner",
    short_name: "CVora",
    description:
      "Offline-first CV scanning, local browser OCR extraction, candidate management, and Excel export.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f8fc",
    theme_color: "#1d4ed8",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}

