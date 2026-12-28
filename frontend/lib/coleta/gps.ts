// Localização do formulário: um ponto, com a precisão informada pelo aparelho (W3C Geolocation, seção 6).
import type { Gps } from "./banco";

/** Ponto atual, ou null se a pessoa negar, o aparelho não tiver GPS ou o tempo acabar. */
export function lerGps(tempo = 20_000): Promise<Gps | null> {
  return new Promise((resolver) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolver(null);
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolver({
          latitude: p.coords.latitude,
          longitude: p.coords.longitude,
          precisao: Math.min(Math.round(p.coords.accuracy), 100_000),
          em: new Date(p.timestamp).toISOString(),
        }),
      () => resolver(null),
      { enableHighAccuracy: true, timeout: tempo, maximumAge: 60_000 },
    );
  });
}
