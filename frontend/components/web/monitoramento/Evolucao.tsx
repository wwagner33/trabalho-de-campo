"use client";

// Evolução diária da coleta (plano, seção 6.4): uma coluna por dia, uma só série (sem legenda; o título diz o que é).
// Colunas de até 24 px, topo arredondado de 4 px, 2 px de fundo entre colunas, grade fina; o valor aparece ao passar
// o mouse ou ao focar a coluna pelo teclado, e todos os números estão também na tabela logo abaixo (ADR 0009).

import { useEffect, useRef, useState } from "react";
import { COR, diaCurto, diaLongo, formularios, marcasDoEixo, numero, type Dia } from "@/lib/monitoramento";

const ALTURA = 220;
const MARGEM = { topo: 12, direita: 8, base: 28, esquerda: 40 };

/** Caminho de uma coluna com o topo arredondado e a base reta. */
function coluna(x: number, y: number, largura: number, altura: number): string {
  const r = Math.min(4, largura / 2, altura);
  return `M${x},${y + altura}V${y + r}Q${x},${y} ${x + r},${y}H${x + largura - r}Q${x + largura},${y} ${x + largura},${y + r}V${y + altura}Z`;
}

export function Evolucao({ dias }: { dias: Dia[] }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(640);
  const [foco, setFoco] = useState<number | null>(null);

  useEffect(() => {
    const e = caixa.current;
    if (!e) return;
    const observador = new ResizeObserver(([x]) => setLargura(Math.max(280, Math.round(x.contentRect.width))));
    observador.observe(e);
    return () => observador.disconnect();
  }, []);

  if (!dias.length) return <p>Nenhum formulário recebido ainda.</p>;

  const marcas = marcasDoEixo(Math.max(...dias.map((d) => d.formularios)));
  const topo = marcas[marcas.length - 1];
  const area = { largura: largura - MARGEM.esquerda - MARGEM.direita, altura: ALTURA - MARGEM.topo - MARGEM.base };
  const faixa = area.largura / dias.length;
  const larguraColuna = Math.max(2, Math.min(24, faixa - 2));
  const y = (v: number) => MARGEM.topo + area.altura - (v / topo) * area.altura;
  // Rótulos do eixo dos dias sem encavalar: no máximo um a cada ~56 px, sempre o primeiro e o último.
  const cada = Math.max(1, Math.ceil(56 / faixa));
  const mostrarDia = (i: number) => i === 0 || i === dias.length - 1 || (i % cada === 0 && dias.length - 1 - i >= cada / 2);
  const ativo = foco === null ? null : dias[foco];

  return (
    <div>
      <div ref={caixa} className="relative">
        <svg
          width={largura}
          height={ALTURA}
          role="img"
          aria-label={`Formulários por dia, de ${diaLongo(dias[0].dia)} a ${diaLongo(dias[dias.length - 1].dia)}`}
          className="block max-w-full"
        >
          {marcas.map((v) => (
            <g key={v}>
              <line x1={MARGEM.esquerda} x2={largura - MARGEM.direita} y1={y(v)} y2={y(v)} stroke={v === 0 ? COR.eixo : COR.grade} strokeWidth={1} />
              <text x={MARGEM.esquerda - 6} y={y(v)} dy="0.32em" textAnchor="end" fontSize={12} fill={COR.textoSecundario} className="tabular-nums">
                {numero(v)}
              </text>
            </g>
          ))}
          {dias.map((d, i) => {
            const x = MARGEM.esquerda + i * faixa + (faixa - larguraColuna) / 2;
            const altura = y(0) - y(d.formularios);
            return (
              <g
                key={d.dia}
                tabIndex={0}
                role="img"
                aria-label={`${diaLongo(d.dia)}: ${formularios(d.formularios)}; ${numero(d.acumulado)} no total`}
                onPointerEnter={() => setFoco(i)}
                onPointerLeave={() => setFoco(null)}
                onFocus={() => setFoco(i)}
                onBlur={() => setFoco(null)}
                className="outline-none"
              >
                {/* Área de toque: a faixa inteira do dia, não só a coluna pintada. */}
                <rect x={MARGEM.esquerda + i * faixa} y={MARGEM.topo} width={faixa} height={area.altura} fill="transparent" />
                {d.formularios > 0 && (
                  <path d={coluna(x, y(d.formularios), larguraColuna, altura)} fill={COR.coluna} opacity={foco === null || foco === i ? 1 : 0.55} />
                )}
                {mostrarDia(i) && (
                  <text x={x + larguraColuna / 2} y={ALTURA - 8} textAnchor="middle" fontSize={12} fill={COR.textoSecundario}>
                    {diaCurto(d.dia)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {ativo && foco !== null && (
          <div
            className="pointer-events-none absolute z-10 rounded-md bg-white px-3 py-2 text-sm shadow-md ring-1 ring-black/10"
            style={{
              left: Math.min(largura - 170, Math.max(0, MARGEM.esquerda + foco * faixa + faixa / 2 - 85)),
              top: 0,
              width: 170,
            }}
            aria-hidden="true"
          >
            <strong className="block text-base">{formularios(ativo.formularios)}</strong>
            <span className="block">{diaLongo(ativo.dia)}</span>
            <span className="block">{numero(ativo.acumulado)} no total até este dia</span>
          </div>
        )}
      </div>
      <details className="mt-2">
        <summary className="cursor-pointer font-semibold underline">Ver em tabela</summary>
        <table className="mt-2 w-full max-w-md text-left text-sm">
          <thead>
            <tr className="border-b border-borda/40">
              <th scope="col" className="py-1 pr-3">Dia</th>
              <th scope="col" className="py-1 pr-3 text-right">Formulários</th>
              <th scope="col" className="py-1 text-right">Total até o dia</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {dias.map((d) => (
              <tr key={d.dia} className="border-b border-borda/20">
                <td className="py-1 pr-3">{diaLongo(d.dia)}</td>
                <td className="py-1 pr-3 text-right">{numero(d.formularios)}</td>
                <td className="py-1 text-right">{numero(d.acumulado)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
