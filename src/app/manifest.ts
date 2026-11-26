import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Niyyah",
    short_name: "Niyyah",
    description: "Intentions, outcomes and the day, for the BioReform team.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F6F7F5",
    theme_color: "#1C4A32",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Today", url: "/" },
      { name: "Requests", url: "/requests" },
      { name: "Weekly review", url: "/review" },
    ],
  };
}
