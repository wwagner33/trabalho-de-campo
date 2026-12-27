# ADR 0004 — Um único serviço Python, com bibliotecas científicas carregadas sob demanda

- **Situação:** aceita (Fase 0, 27/12/2026), após medição na Vercel
- **Contexto:** risco R3 (partida a frio lenta). As dependências (FastAPI, NumPy, pandas, SciPy, Matplotlib) somam 307 MB descompactados, abaixo do limite de 500 MB das funções Python da Vercel.
- **Medições locais** (2 núcleos; referência, não substituem a medição na Vercel):
  - carga da API (FastAPI e rotas): cerca de 0,2 s;
  - bibliotecas científicas: 0,85 s com o disco já em cache; 6,7 s na primeiríssima carga (disco frio, compilação dos `.pyc`).
- **Medição na Vercel** (27/12/2026, região `gru1`, plano Hobby, rota `/api/v1/diagnostico/bibliotecas`): primeira carga das bibliotecas em um processo novo 2,58 s (NumPy 0,18 s; pandas 0,42 s; SciPy 1,21 s; Matplotlib 0,78 s); chamadas seguintes 0 s. O mesmo processo atendeu requisições por mais de 2 minutos (Fluid compute).
- **Decisão:** manter um único serviço Python e importar as bibliotecas científicas **somente** nas rotas de análise. As rotas de sincronização e gestão não pagam esse custo; a primeira análise de um processo novo paga cerca de 2,6 s, dentro da meta de 5 s da seção 8.4.
- **Revisão:** repetir a medição com `make medir URL=https://trabalho-de-campo-ten.vercel.app` ao fim da Fase 5, quando as análises reais existirem.
