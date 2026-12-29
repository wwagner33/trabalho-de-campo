# Contexto para o Claude Code — Plataforma Trabalho de Campo

Leia este arquivo antes de qualquer tarefa. Ele resume o estado do projeto em 28/12/2026 e as regras de trabalho combinadas com o coordenador.

## O projeto

- Plataforma de coleta (inclusive sem internet), monitoramento e análise básica de pesquisas de campo no Ceará (184 municípios). Protótipo do **Projeto Cientista Chefe Terra** (IDACE · UFC · FUNCAP).
- Coordenador: Prof. Me. Wellington Wagner Ferreira Sarmento (administrador inicial: wwagner@virtual.ufc.br).
- **Fonte da verdade:** `docs/plano-desenvolvimento.md` (versão 0.4). Decisões numeradas D1 a D67 (seção 2.2; D27 a D32 e D34 a D67 ainda a confirmar) e registros de decisão em `docs/adr/` (0001 a 0011).
- Repositório: `wwagner33/trabalho-de-campo` (público; licença GPL-3.0-or-later; transferência para `Projeto-Cientista-Chefe-Terra` ao final).
- Publicação: <https://trabalho-de-campo-ten.vercel.app> (Vercel, região `gru1`, interface e API no mesmo endereço via `vercel.json`).
- Banco: Supabase, projeto `trabalho-de-campo` (ref `uisxztcwbokclcptagiu`, `sa-east-1`, Postgres 17, PostGIS). RLS ligado e papéis `anon`/`authenticated` sem privilégios. A chave secreta já está na Vercel como `SUPABASE_SECRET_KEY`.

## Pilha e comandos

- `frontend/`: Next.js 16.5 (App Router, Turbopack), React 19, TypeScript 6.0, Tailwind 4, Serwist 9.6 (PWA), Dexie 4 (IndexedDB). **Leia `frontend/AGENTS.md`:** esta versão do Next.js difere do que você conhece; consulte `frontend/node_modules/next/dist/docs/` antes de escrever código.
- `backend/`: FastAPI 0.169 em Python 3.12, rotas sob `/api/v1`. PDF com fpdf2 (fonte Montserrat em `backend/app/recursos/`).
- `compartilhado/`: regras e casos JSON comuns ao TypeScript (`frontend/lib/formulario/`) e ao Python (`backend/app/dominio/`). Mudou uma regra de condição ou de validação? Mude as duas implementações e os casos.
- `make instalar`, `make api`, `make web`, `make testar`, `make e2e` (ver `README.md`). Banco local: Supabase local com Docker (`supabase start`), migrações em `supabase/migrations/`.
- Antes de cada envio ao GitHub: lint, tipos, testes unitários (328), testes da API com o Supabase local, com Storage (726), testes de ponta a ponta (16 da prova da Fase 0, 10 do aplicativo de coleta, 12 da gestão, 5 do monitoramento, 6 da análise e 4 de desempenho) e Ruff (dentro de `backend/`, onde está a configuração). O build usado nos testes de ponta a ponta precisa de `API_LOCAL_URL=http://127.0.0.1:8000` (o desvio de `/api` é fixado no build; `make construir` já faz isso). A CI (`.github/workflows/ci.yml`) repete tudo em três trabalhos.
- Nos testes da API, use o cliente da fixture `http` (ou `cliente`), nunca um `TestClient(app)` avulso: no Windows, um laço novo por pedido trava de vez em quando (ver `docs/fase-2.md`, defeitos).
- Nos testes de ponta a ponta, o aviso "Você está sem internet" aparece toda vez que o app abre ou fica sem internet: use os auxiliares `ficarSemInternet`, `recarregarSemInternet` e `fecharAviso`.
- Projetos do Playwright: `celular-android` (prova da Fase 0, em `/coleta/teste`), `coleta-campo` (aplicativo de coleta, em série, com `tests/e2e/coleta_teste.py` preparando dados fictícios no banco local) `computador` (gestão) e `monitoramento` (painel, com `tests/e2e/monitoramento_teste.py` enviando 170 e 500 formulários fictícios pelo caminho do aplicativo; as imagens do OpenStreetMap são trocadas por um quadrado vazio, e o teste de fluidez usa a CPU 4 vezes mais lenta) `analise` (análise e exportação, com `tests/e2e/analise_teste.py` enviando 40 formulários fictícios e calculando os números esperados com o módulo `statistics`), `desempenho` (metas da seção 8.4 com os perfis do Lighthouse; na CI, os tempos viram anotações e só o CLS reprova) e `manual` (imagens do guia de campo em `docs/manuais/imagens/`; só roda com `GERAR_MANUAL=1`).
- Se a API local der `connection timeout` ou `server closed the connection` com o banco, é o repasse de portas do Docker Desktop: reinicie `supabase_db_trabalho-de-campo` e, em seguida, os contêineres de auth, storage e kong.
- No aplicativo de coleta, toda gravação de formulário passa pela fila serial (`frontend/lib/coleta/fila.ts`): o IndexedDB encerra a transação enquanto espera pela cifra. Para trocar de tela, use `ir`/`voltar` do contexto, que preservam o estado do roteador do Next.js no histórico (sem ele, voltar recarrega a página e o aplicativo reabre bloqueado).

## Estado atual

- **Fase 0 publicada** (provas de conceito da coleta sem internet, logotipo, aviso sem internet). Último commit relevante: `f866f7a`.
- **Primeiro teste em Android 10** (27/12/2026): 4 de 8 itens. Corrigidos: PIN gravado só ao fim da etapa da digital, botão do cartão 6 fora da vista, nome do ícone ("Coleta Terra"). Falta refazer em modo avião os itens 2, 4, 5 e 6. Roteiro: `docs/testes/dispositivos.md` (parte 1: Fase 0; parte 2: Fase 3; parte 3: Fase 4; parte 4: Fase 5); relatório: `docs/fase-0.md`.
- **Fase 1 concluída no ambiente local** (ramo `fase-1-gestao`), ainda não publicada: passos em `docs/fase-1.md`, seção "Para publicar".
- **Fase 2 concluída no ambiente local** (ramo `fase-2-construtor`, criado a partir do da Fase 1), ainda não publicada: `docs/fase-2.md`.
- **Fase 3 concluída no ambiente local** (ramo `fase-3-coleta`, criado a partir do da Fase 2), ainda não publicada: `docs/fase-3.md` e ADR 0008. As Fases 1, 2 e 3 serão publicadas juntas. `/coleta` é o aplicativo de coleta; a prova da Fase 0 está em `/coleta/teste`, com link na primeira tela. Decisões D34 a D42 a confirmar.
- **Fase 4 concluída no ambiente local** (ramo `fase-4-monitoramento`, criado a partir do da Fase 3), ainda não publicada: `docs/fase-4.md` e ADR 0009. As Fases 1 a 4 serão publicadas juntas. Painel em `/pesquisas/{id}/monitoramento`, com consulta a cada 30 s (`frontend/lib/atualizacao.ts`); sinais de qualidade definidos uma só vez em `backend/app/monitoramento.py`. Decisões D43 a D48 a confirmar.
- **Fase 5 concluída no ambiente local** (ramo `fase-5-analise`, criado a partir do da Fase 4), ainda não publicada: `docs/fase-5.md` e ADR 0010. As Fases 1 a 5 serão publicadas juntas, e a publicação exige a variável nova `CHAVE_PSEUDONIMIZACAO` (mínimo de 32 caracteres) na Vercel. Telas em `/pesquisas/{id}/analise` e `/pesquisas/{id}/exportar`. O conjunto de dados é montado a cada pedido (`backend/app/analise/conjunto.py`); técnicas, gráficos e formatos são estratégias registradas por nome; o relatório e o script refazem os cálculos no servidor (D52). Mudou a formatação de números? Mude `frontend/lib/analise.ts`, `backend/app/analise/relatorio.py` e `compartilhado/casos-numeros.json`. Nas rotas da API, importe os módulos de `app/analise` (e o `pdf_formulario`) **dentro da função**, nunca no topo: a partida a frio não pode carregar numpy, pandas, SciPy, Matplotlib, XlsxWriter nem fpdf (ADR 0004; teste em `backend/tests/test_diagnostico.py`). Decisões D49 a D58 a confirmar.
- **Fase 6 concluída no ambiente local** (ramo `fase-6-piloto`, criado a partir do da Fase 5), ainda não publicada: `docs/fase-6.md`, ADR 0011 e revisão ASVS em `docs/asvs-nivel1.md`. As Fases 1 a 6 serão publicadas juntas (sem migração nova na Fase 6). Ficam com o coordenador: o piloto (`docs/piloto/`), as tarefas do banco no GitHub (`docs/operacao/copia-do-banco.md`), a restauração num projeto remoto novo e as medições em aparelhos de verdade (Parte 5 de `docs/testes/dispositivos.md`). Decisões D59 a D67 a confirmar.
  - CSP em `frontend/next.config.ts` (sem *nonce*, D59): um domínio novo de imagens, conexões ou mídia precisa entrar lá. A API tem CSP própria em `backend/app/principal.py`.
  - Senhas: regras em `backend/app/dominio/senhas.py` (mínimo de 10 caracteres, até 72 bytes, lista de senhas comuns). A troca de senha encerra todas as sessões, inclusive as dos aparelhos.
  - Uma rota nova sem sessão quebra `test_toda_rota_tem_dono` de propósito (D65).
  - Gravações do formulário durante a digitação passam por `coalescer` (o último vence), sobre a fila serial.
- Em 27/12/2026 o coordenador pediu para executar as fases seguintes em sequência, com commit e envio ao GitHub ao fim de cada uma (um ramo `fase-N-...` por fase). As sete fases do plano (0 a 6) estão feitas no ambiente local.
- **Publicação em andamento (28/12/2026):** com a confirmação do coordenador, as migrações das Fases 1 a 5 já estão aplicadas no projeto remoto do Supabase, pelo conector (nomes `fase1_gestao` a `fase5_analise`; as versões no remoto são a hora da aplicação, não a do nome do arquivo). Conferido: 19 tabelas com RLS, nenhum privilégio de `anon`/`authenticated` e esquema idêntico ao local. Não aplique de novo. Os 184 municípios também já estão no remoto (29/12/2026), idênticos aos do banco local, geometrias inclusive. Faltam: abrir o *pull request* de `fase-6-piloto` para `main` (o `gh` não está instalado nesta máquina), as variáveis da Vercel, os ajustes do Auth e o primeiro administrador (`docs/fase-1.md` e `docs/fase-5.md`, "Para publicar").
  - Municípios: contornos em `GET https://servicodados.ibge.gov.br/api/v4/malhas/estados/23?intrarregiao=municipio&qualidade=intermediaria&formato=application/vnd.geo+json`; nomes em `GET https://servicodados.ibge.gov.br/api/v1/localidades/estados/23/municipios`, unidos pelo código do IBGE.
  - Convites: por link de uso único até a escolha do serviço de e-mail (D14).

## Regras de trabalho

1. Linguagem formal e científica em português; afirmações técnicas com referência verificável (as referências do plano seguem a ABNT).
2. Simplicidade e facilidade de uso para a equipe de campo: textos curtos, botões grandes, nada de jargão na interface.
3. **Segredos** (chaves do Supabase, URL do banco, chave de pseudonimização) nunca vão para o chat nem para o repositório; ficam em variáveis de ambiente (Vercel, GitHub ou `.env.local`, que não é versionado).
4. **Pedir confirmação explícita** antes de: aplicar migrações no projeto remoto do Supabase; criar repositórios ou projetos; ações com custo; qualquer passo irreversível. Nunca apagar projetos do Supabase.
5. Usar apenas dados fictícios até a Fase 6.
6. Cada nova decisão vira uma linha D## no plano (seção 2.2) e, se for de arquitetura, um ADR. Relatórios de fase em `docs/fase-N.md`.
7. Uma fase só começa depois de o coordenador validar a anterior; a Fase 1 pode avançar em paralelo ao reteste dos aparelhos, pois não depende dele.
8. Usar padrões de projeto sempre que resolverem um problema concreto (fila serial, voo único, método-modelo, estratégia, repositório, fachada, observador etc.), citando-os no comentário do módulo ou no ADR (D33).
9. Não registrar o uso de IA em nada que vá para o repositório ou para o GitHub: mensagens de commit (sem a linha `Co-Authored-By`), descrições de *pull request* (sem rodapé de ferramenta), comentários de código e documentos (pedido do coordenador em 29/12/2026).
