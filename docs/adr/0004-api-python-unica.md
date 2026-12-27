# ADR 0004 — Um único serviço Python, com bibliotecas científicas carregadas sob demanda

- **Situação:** provisória (Fase 0, 27/12/2026); decisão final após a medição na Vercel
- **Contexto:** risco R3 (partida a frio lenta). As dependências (FastAPI, NumPy, pandas, SciPy, Matplotlib) somam 307 MB descompactados, abaixo do limite de 500 MB das funções Python da Vercel.
- **Medições locais** (2 núcleos; referência, não substituem a medição na Vercel):
  - carga da API (FastAPI e rotas): cerca de 0,2 s;
  - bibliotecas científicas: 0,85 s com o disco já em cache; 6,7 s na primeiríssima carga (disco frio, compilação dos `.pyc`).
- **Decisão provisória:** manter um único serviço Python e importar as bibliotecas científicas **somente** nas rotas de análise. As rotas de sincronização e gestão não pagam esse custo.
- **Próximo passo:** depois da publicação, rodar `make medir URL=https://…vercel.app` (`scripts/medir_partida_fria.py`). Se a primeira requisição de um processo novo passar de 3 s nas rotas comuns, separar a análise em um segundo serviço Python.
