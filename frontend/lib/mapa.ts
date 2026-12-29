// Desenho dos limites municipais em SVG, sem biblioteca de mapas (o mapa interativo entra na Fase 4).
type Anel = [number, number][];
export type Malha = {
  features: {
    properties: { codigo: number; nome: string };
    geometry: { type: "Polygon"; coordinates: Anel[] } | { type: "MultiPolygon"; coordinates: Anel[][] };
  }[];
};
export type Contorno = { codigo: number; nome: string; d: string };

/** Projeção equirretangular, corrigida pela latitude média: suficiente para um estado. */
export function desenhar(malha: Malha, largura = 400): { contornos: Contorno[]; largura: number; altura: number } {
  const partes = malha.features.map((f) => ({
    ...f.properties,
    aneis: f.geometry.type === "Polygon" ? f.geometry.coordinates : f.geometry.coordinates.flat(),
  }));
  let [oeste, sul, leste, norte] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of partes)
    for (const anel of p.aneis)
      for (const [x, y] of anel) {
        oeste = Math.min(oeste, x);
        leste = Math.max(leste, x);
        sul = Math.min(sul, y);
        norte = Math.max(norte, y);
      }
  const fx = Math.cos((((sul + norte) / 2) * Math.PI) / 180);
  const escala = largura / ((leste - oeste) * fx);
  const ponto = ([x, y]: [number, number]) =>
    `${((x - oeste) * fx * escala).toFixed(1)} ${((norte - y) * escala).toFixed(1)}`;
  return {
    largura,
    altura: Math.ceil((norte - sul) * escala),
    contornos: partes.map(({ codigo, nome, aneis }) => ({
      codigo,
      nome,
      d: aneis.map((a) => `M${a.map(ponto).join("L")}Z`).join(""),
    })),
  };
}
