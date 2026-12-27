import type { Resultado, Situacao } from "@/lib/testes-aparelho";
import { dataHora } from "@/lib/aparelho";

const VISUAL: Record<Situacao, { icone: string; rotulo: string; cor: string; fundo: string }> = {
  pendente: { icone: "○", rotulo: "A fazer", cor: "text-terra-900", fundo: "bg-terra-900/10" },
  ok: { icone: "✔", rotulo: "Concluído", cor: "text-verde-texto", fundo: "bg-verde/15" },
  atencao: { icone: "!", rotulo: "Atenção", cor: "text-ambar-texto", fundo: "bg-sol/25" },
  falha: { icone: "✖", rotulo: "Falhou", cor: "text-terra-600", fundo: "bg-terra-600/10" },
};

export function CartaoTeste({
  numero,
  titulo,
  instrucao,
  resultado,
  children,
}: {
  numero: number;
  titulo: string;
  instrucao: string;
  resultado?: Resultado;
  children?: React.ReactNode;
}) {
  const situacao = resultado?.situacao ?? "pendente";
  const v = VISUAL[situacao];
  return (
    <li className="rounded-cartao border border-borda/40 bg-white p-4 shadow-sm">
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={`flex size-9 shrink-0 items-center justify-center rounded-full text-lg font-bold ${v.fundo} ${v.cor}`}
        >
          {v.icone}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg leading-snug font-bold">
            {numero}. {titulo}
          </h3>
          <p className={`text-sm font-bold ${v.cor}`}>{v.rotulo}</p>
          <p className="mt-1">{instrucao}</p>
          {resultado?.detalhe && (
            <p className="mt-2 rounded-lg bg-creme p-2 text-sm">
              {resultado.detalhe}
              <span className="block text-xs">{dataHora(resultado.quando)}</span>
            </p>
          )}
          {children && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
        </div>
      </div>
    </li>
  );
}

export function Botao({
  children,
  onClick,
  variante = "primario",
  disabled,
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variante?: "primario" | "secundario";
  disabled?: boolean;
  type?: "button" | "submit";
}) {
  const estilo =
    variante === "primario"
      ? "bg-terra-600 text-white hover:bg-terra-700"
      : "border-2 border-terra-600 bg-white text-terra-600 hover:bg-creme";
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`min-h-12 rounded-xl px-4 text-base font-bold disabled:opacity-50 ${estilo}`}
    >
      {children}
    </button>
  );
}
