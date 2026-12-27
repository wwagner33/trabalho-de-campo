"use client";

import type { Dados } from "@/lib/pesquisas";
import { AreaTexto, Campo } from "./ui";

export function CamposPesquisa({ dados, aoMudar }: { dados: Dados; aoMudar: (d: Dados) => void }) {
  return (
    <div className="space-y-4">
      <Campo
        rotulo="Nome da pesquisa"
        required
        minLength={3}
        maxLength={160}
        value={dados.nome}
        onChange={(e) => aoMudar({ ...dados, nome: e.target.value })}
      />
      <AreaTexto
        rotulo="Descrição (opcional)"
        maxLength={4000}
        value={dados.descricao}
        onChange={(e) => aoMudar({ ...dados, descricao: e.target.value })}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Campo
          rotulo="Início da coleta"
          type="date"
          required
          value={dados.inicio}
          onChange={(e) => aoMudar({ ...dados, inicio: e.target.value })}
        />
        <Campo
          rotulo="Fim da coleta"
          type="date"
          required
          min={dados.inicio}
          value={dados.fim}
          onChange={(e) => aoMudar({ ...dados, fim: e.target.value })}
        />
      </div>
    </div>
  );
}
