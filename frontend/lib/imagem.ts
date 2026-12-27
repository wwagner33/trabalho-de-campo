// Redução e compressão de fotos antes de guardar no aparelho (plano, seção 6.3.2).

export const LADO_MAXIMO = 2000;
export const QUALIDADE_JPEG = 0.8;
export const LIMITE_IMAGEM_BYTES = 10 * 1024 * 1024;

export function dimensoesReduzidas(largura: number, altura: number, ladoMaximo = LADO_MAXIMO): { largura: number; altura: number } {
  const maior = Math.max(largura, altura);
  if (maior <= ladoMaximo) return { largura, altura };
  const fator = ladoMaximo / maior;
  return { largura: Math.round(largura * fator), altura: Math.round(altura * fator) };
}

export interface ImagemComprimida {
  dados: ArrayBuffer;
  tipo: string;
  largura: number;
  altura: number;
}

/**
 * Usa um elemento <img> para decodificar: os navegadores atuais já aplicam a orientação EXIF,
 * o que evita fotos "deitadas" no Android e no iOS.
 */
export async function comprimirImagem(arquivo: File): Promise<ImagemComprimida> {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { largura, altura } = dimensoesReduzidas(img.naturalWidth, img.naturalHeight);
    const tela = document.createElement("canvas");
    tela.width = largura;
    tela.height = altura;
    const ctx = tela.getContext("2d");
    if (!ctx) throw new Error("Não foi possível preparar a imagem.");
    ctx.drawImage(img, 0, 0, largura, altura);
    const blob = await new Promise<Blob>((resolver, rejeitar) =>
      tela.toBlob((b) => (b ? resolver(b) : rejeitar(new Error("Falha ao comprimir a imagem."))), "image/jpeg", QUALIDADE_JPEG),
    );
    if (blob.size > LIMITE_IMAGEM_BYTES) throw new Error("A imagem passou de 10 MB mesmo depois de comprimida.");
    return { dados: await blob.arrayBuffer(), tipo: "image/jpeg", largura, altura };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function formatarBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} GB`;
}
