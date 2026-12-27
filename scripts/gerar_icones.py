"""Gera os ícones do aplicativo e a marca do cabeçalho a partir do logotipo oficial do CCTERRA.

Uso: python3 scripts/gerar_icones.py [raiz-do-repositório]   (requer: pip install pillow)

Entrada: docs/identidade/logo-ccterra.png (disco colorido com anel branco, fundo transparente).
Saídas:
- frontend/public/icones/icone-192.png e icone-512.png — logotipo completo, fundo transparente;
- frontend/public/icones/icone-maskable-512.png — disco dentro da zona segura (80 %) sobre fundo branco,
  para o Android recortar o ícone sem cortar o logotipo;
- frontend/app/apple-icon.png — fundo branco, pois o iOS não aceita transparência;
- frontend/app/icon.png — ícone da aba do navegador;
- frontend/components/marca-ccterra.png — marca do cabeçalho (exibida a 40 px, gerada a 120 px).
"""

import math
import statistics
import sys
from pathlib import Path

from PIL import Image, ImageDraw

SUPERAMOSTRA = 4


def mascara_circular(lado: int, diametro: float) -> Image.Image:
    """Máscara de um círculo centrado, com borda suavizada por superamostragem."""
    grande = lado * SUPERAMOSTRA
    m = Image.new("L", (grande, grande), 0)
    r = diametro * SUPERAMOSTRA / 2
    c = grande / 2
    ImageDraw.Draw(m).ellipse((c - r, c - r, c + r, c + r), fill=255)
    return m.resize((lado, lado), Image.Resampling.LANCZOS)


def reduzir(img: Image.Image, lado: int) -> Image.Image:
    """Redimensiona com alfa pré-multiplicado, para não escurecer as bordas transparentes."""
    return (
        img.convert("RGBa")
        .resize((lado, lado), Image.Resampling.LANCZOS)
        .convert("RGBA")
    )


def medir(logo: Image.Image) -> tuple[tuple[float, float], float, float]:
    """Centro, raio do disco colorido e raio externo (anel branco) do logotipo.

    O raio do disco é medido por 32 raios que partem do centro: em cada um, a distância do último
    pixel colorido antes do anel branco. A mediana descarta pixels soltos da borda suavizada.
    """
    px = logo.load()
    w, h = logo.size
    opacos = [(x, y) for y in range(h) for x in range(w) if px[x, y][3] > 250]
    xs = [p[0] for p in opacos]
    ys = [p[1] for p in opacos]
    cx = (min(xs) + max(xs) + 1) / 2
    cy = (min(ys) + max(ys) + 1) / 2
    raio_externo = max(max(xs) - min(xs) + 1, max(ys) - min(ys) + 1) / 2

    def colorido(x: float, y: float) -> bool:
        r, g, b, a = px[int(x), int(y)]
        return a > 250 and max(r, g, b) - min(r, g, b) > 40

    distancias = []
    for k in range(32):
        ang = 2 * math.pi * k / 32
        d = 0.0
        while d < raio_externo and colorido(
            cx + d * math.cos(ang), cy + d * math.sin(ang)
        ):
            d += 0.5
        distancias.append(d)
    return (cx, cy), statistics.median(distancias), raio_externo


def recortar(
    logo: Image.Image, centro: tuple[float, float], raio: float, folga: float = 0.0
) -> Image.Image:
    """Recorte quadrado em torno do centro; com folga negativa, entra no disco para evitar o filete do anel."""
    cx, cy = centro
    r = raio + folga
    lado = round(2 * r)
    x0, y0 = round(cx - lado / 2), round(cy - lado / 2)
    return logo.crop((x0, y0, x0 + lado, y0 + lado))


def disco(
    logo: Image.Image, centro: tuple[float, float], raio: float, lado: int
) -> Image.Image:
    """Só o disco colorido, recortado em círculo e reduzido para o lado pedido."""
    quadro = recortar(logo, centro, raio, folga=-1.5)
    q = quadro.size[0]
    quadro.putalpha(mascara_circular(q, q))
    return reduzir(quadro, lado)


def sobre_fundo(
    img: Image.Image, lado: int, fracao: float, fundo: tuple[int, int, int, int]
) -> Image.Image:
    tela = Image.new("RGBA", (lado, lado), fundo)
    d = round(lado * fracao)
    peca = reduzir(img, d)
    tela.alpha_composite(peca, ((lado - d) // 2, (lado - d) // 2))
    return tela


def main() -> None:
    raiz = Path(sys.argv[1] if len(sys.argv) > 1 else ".")
    logo = Image.open(raiz / "docs/identidade/logo-ccterra.png").convert("RGBA")
    centro, raio_disco, raio_externo = medir(logo)
    completo = recortar(logo, centro, raio_externo)
    branco = (255, 255, 255, 255)
    transparente = (0, 0, 0, 0)

    web = raiz / "frontend"
    reduzir(completo, 192).save(web / "public/icones/icone-192.png")
    reduzir(completo, 512).save(web / "public/icones/icone-512.png")
    sobre_fundo(disco(logo, centro, raio_disco, 512), 512, 0.80, branco).save(
        web / "public/icones/icone-maskable-512.png"
    )
    sobre_fundo(disco(logo, centro, raio_disco, 180), 180, 0.86, branco).convert(
        "RGB"
    ).save(web / "app/apple-icon.png")
    sobre_fundo(completo, 64, 1.0, transparente).save(web / "app/icon.png")
    reduzir(completo, 120).save(web / "components/marca-ccterra.png")
    print(
        f"Ícones gerados (centro {centro}, raio do disco {raio_disco:.1f} px, raio externo {raio_externo:.1f} px)."
    )


if __name__ == "__main__":
    main()
