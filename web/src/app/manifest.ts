import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "diBISAlitas",
    short_name: "diBISAlitas",
    description: "Ekosistem Aksesibilitas Cerdas Berbasis AI",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#090e17",
    theme_color: "#1B9981",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
