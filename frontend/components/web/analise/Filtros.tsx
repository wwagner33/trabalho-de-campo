"use client";

// Filtros da análise e da exportação (plano, seção 6.5.1): município, pessoa da equipe, período e subgrupo.

import { useId } from "react";
import type { Filtros, Preparo } from "@/lib/analise";

const CAMPO = "mt-1 block min-h-11 w-full rounded-lg border-2 border-borda bg-white px-3 py-2 text-terra-900";

function Lista({
  rotulo,
  valor,
  aoMudar,
  vazio,
  opcoes,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  vazio: string;
  opcoes: [string, string][];
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="rotulo font-semibold">
        {rotulo}
      </label>
      <select id={id} className={CAMPO} value={valor} onChange={(e) => aoMudar(e.target.value)}>
        <option value="">{vazio}</option>
        {opcoes.map(([v, texto]) => (
          <option key={v} value={v}>
            {texto}
          </option>
        ))}
      </select>
    </div>
  );
}

function Data({ rotulo, valor, aoMudar }: { rotulo: string; valor?: string; aoMudar: (v?: string) => void }) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="rotulo font-semibold">
        {rotulo}
      </label>
      <input id={id} type="date" className={CAMPO} value={valor ?? ""} onChange={(e) => aoMudar(e.target.value || undefined)} />
    </div>
  );
}

export function CamposFiltros({ preparo, filtros, aoMudar }: { preparo: Preparo; filtros: Filtros; aoMudar: (f: Filtros) => void }) {
  const doSubgrupo = preparo.variaveis.find((v) => v.nome === filtros.variavel);
  const candidatas = preparo.variaveis.filter((v) => v.opcoes.length > 0 && v.papel !== "outro");
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <Lista
        rotulo="Município"
        vazio="Todos os municípios"
        valor={filtros.municipio ? String(filtros.municipio) : ""}
        aoMudar={(v) => aoMudar({ ...filtros, municipio: v ? Number(v) : undefined })}
        opcoes={preparo.municipios.map((m) => [String(m.codigo), m.nome])}
      />
      <Lista
        rotulo="Pessoa da equipe"
        vazio="Todas as pessoas"
        valor={filtros.coletor ?? ""}
        aoMudar={(v) => aoMudar({ ...filtros, coletor: v || undefined })}
        opcoes={preparo.coletores.map((c) => [c.id, c.nome])}
      />
      <div className="grid grid-cols-2 gap-3">
        <Data rotulo="De" valor={filtros.inicio} aoMudar={(inicio) => aoMudar({ ...filtros, inicio })} />
        <Data rotulo="Até" valor={filtros.fim} aoMudar={(fim) => aoMudar({ ...filtros, fim })} />
      </div>
      <Lista
        rotulo="Só quem respondeu (subgrupo)"
        vazio="Todos os formulários"
        valor={filtros.variavel ?? ""}
        aoMudar={(v) => aoMudar({ ...filtros, variavel: v || undefined, valor: undefined })}
        opcoes={candidatas.map((v) => [v.nome, `${v.nome}: ${v.enunciado}`])}
      />
      {doSubgrupo && (
        <Lista
          rotulo={`Resposta em ${doSubgrupo.nome}`}
          vazio="Escolha a resposta"
          valor={filtros.valor === undefined ? "" : String(filtros.valor)}
          aoMudar={(v) => aoMudar({ ...filtros, valor: v === "" ? undefined : Number(v) })}
          opcoes={doSubgrupo.opcoes.map((o) => [String(o.valor), o.rotulo])}
        />
      )}
    </div>
  );
}
