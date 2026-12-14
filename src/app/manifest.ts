import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Niyyah",
    short_name: "Niyyah",
    description: "Intentions, outcomes and the day, for the BioReform team.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F3F6F4",
    theme_color: "#0B7A5E",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "New task", url: "/?compose=task" },
      { name: "Ask Niyyah", url: "/?ask=1" },
      { name: "Goals map", url: "/goals" },
      { name: "Requests", url: "/requests" },
    ],
  };
}
