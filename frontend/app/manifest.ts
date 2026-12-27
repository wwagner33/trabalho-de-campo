import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Trabalho de Campo",
    short_name: "Coleta Terra",
    description: "Coleta de dados de pesquisas de campo, inclusive sem internet. Projeto Cientista Chefe Terra.",
    lang: "pt-BR",
    start_url: "/coleta",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#FFF8F1",
    theme_color: "#872F12",
    icons: [
      { src: "/icones/icone-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icones/icone-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icones/icone-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
