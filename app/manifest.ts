import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  const name = process.env.BUSINESS_NAME || "Buster's Pizza & Donair";
  return {
    name: `${name} Reviews`,
    short_name: "Reviews",
    description: `Share your experience with ${name} on Google.`,
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#e3000f",
    icons: [
      { src: "/pwa-icon/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon/maskable", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [{ name: "Admin dashboard", url: "/admin", icons: [{ src: "/pwa-icon/192", sizes: "192x192" }] }],
  };
}
