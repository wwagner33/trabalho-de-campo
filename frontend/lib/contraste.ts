// Razão de contraste das WCAG 2.2 e paleta da plataforma (plano, seção 7).

export const CORES = {
  terra700: "#872F12", // cabeçalho (texto branco)
  terra600: "#BF3B0C", // botões primários (texto branco)
  terra900: "#62210B", // texto principal
  sol: "#FCB603", // faixa de navegação (texto escuro)
  laranja: "#F48331", // destaques (texto escuro)
  creme: "#FFF8F1", // fundo
  branco: "#FFFFFF",
  verdeTexto: "#2E6B2C", // texto de sucesso
  ambarTexto: "#7A4A00", // texto de atenção
  borda: "#8F5B48", // bordas de campos e cartões (componentes: 3:1)
} as const;

function luminancia(hex: string): number {
  const h = hex.replace("#", "");
  const canais = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function razaoContraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
