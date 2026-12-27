"""Gera os ícones do aplicativo: marcador de localização amarelo sobre fundo marrom (identidade CCTERRA).

Uso: python3 scripts/gerar_icones.py frontend   (requer: pip install cairocffi)
"""

import math
import sys

import cairocffi as cairo

MARROM = (0x87 / 255, 0x2F / 255, 0x12 / 255)
AMARELO = (0xFC / 255, 0xB6 / 255, 0x03 / 255)


def fundo(c: cairo.Context, lado: int, raio: float) -> None:
    c.set_source_rgb(*MARROM)
    if not raio:
        c.paint()
        return
    c.new_sub_path()
    c.arc(lado - raio, raio, raio, -math.pi / 2, 0)
    c.arc(lado - raio, lado - raio, raio, 0, math.pi / 2)
    c.arc(raio, lado - raio, raio, math.pi / 2, math.pi)
    c.arc(raio, raio, raio, math.pi, 3 * math.pi / 2)
    c.close_path()
    c.fill()


def marcador(c: cairo.Context, lado: int, escala: float) -> None:
    cx, cy = lado / 2, lado / 2 - escala * 0.08
    r = escala * 0.36
    ponta = cy + escala * 0.55
    c.set_source_rgb(*AMARELO)
    c.move_to(cx, ponta)
    c.curve_to(cx - r * 0.55, cy + escala * 0.30, cx - r, cy + r * 0.55, cx - r, cy)
    c.arc(cx, cy, r, math.pi, 2 * math.pi)
    c.curve_to(cx + r, cy + r * 0.55, cx + r * 0.55, cy + escala * 0.30, cx, ponta)
    c.close_path()
    c.fill()
    c.set_source_rgb(*MARROM)
    c.arc(cx, cy, r * 0.42, 0, 2 * math.pi)
    c.fill()


def desenhar(caminho: str, lado: int, maskable: bool = False, cantos: bool = True) -> None:
    superficie = cairo.ImageSurface(cairo.FORMAT_ARGB32, lado, lado)
    c = cairo.Context(superficie)
    c.set_antialias(cairo.ANTIALIAS_BEST)
    fundo(c, lado, 0 if (maskable or not cantos) else lado * 0.22)
    # Ícones "maskable" precisam de margem: o sistema pode recortá-los em círculo.
    marcador(c, lado, lado * (0.50 if maskable else 0.62))
    superficie.write_to_png(caminho)


def main() -> None:
    base = sys.argv[1] if len(sys.argv) > 1 else "frontend"
    desenhar(f"{base}/public/icones/icone-192.png", 192)
    desenhar(f"{base}/public/icones/icone-512.png", 512)
    desenhar(f"{base}/public/icones/icone-maskable-512.png", 512, maskable=True)
    desenhar(f"{base}/app/apple-icon.png", 180, cantos=False)
    desenhar(f"{base}/app/icon.png", 64)
    print("Ícones gerados.")


if __name__ == "__main__":
    main()
