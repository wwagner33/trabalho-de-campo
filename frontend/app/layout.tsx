import type { Metadata, Viewport } from "next";
import "@fontsource-variable/montserrat";
import "./globals.css";
import { SerwistProvider } from "./serwist";
import { AplicarTamanhoLetra } from "@/components/TamanhoLetra";

export const metadata: Metadata = {
  title: { default: "Trabalho de Campo", template: "%s · Trabalho de Campo" },
  description: "Plataforma de coleta, monitoramento e análise de pesquisas de campo — Projeto Cientista Chefe Terra.",
  applicationName: "Trabalho de Campo",
  appleWebApp: { capable: true, title: "Coleta", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#872F12",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh antialiased">
        <AplicarTamanhoLetra />
        <SerwistProvider
          swUrl="/serwist/sw.js"
          disable={process.env.NODE_ENV === "development"}
          reloadOnOnline={false}
          options={{ scope: "/" }}
        >
          {children}
        </SerwistProvider>
      </body>
    </html>
  );
}
