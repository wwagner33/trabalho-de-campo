# Relatório da Fase 0 — Fundação e provas de conceito

**Data:** 27/12/2026 · **Plano:** versão 0.2 · **Critério prioritário:** simplicidade e facilidade de uso para quem usa a aplicação (D9)

## Resumo

A base do projeto está pronta, testada e **publicada em <https://trabalho-de-campo-ten.vercel.app>**: repositório no GitHub (`wwagner33/trabalho-de-campo`), interface (Next.js), API (FastAPI), banco no Supabase e aplicativo de prova da coleta offline. Situação dos dois maiores riscos técnicos:

- **R2 (Next.js + Python no mesmo projeto):** resolvido. Na Vercel (plano Hobby), interface e API respondem pelo mesmo endereço, e a API roda na região `gru1` (São Paulo).
- **R1 (coleta offline):** 12 testes automatizados aprovados em Chrome emulando um celular Android, todos com a rede desligada. Pendente: validação nos 3 Android reais. O iOS segue sem aparelho (D17).

## Entregas

| # | Entrega (plano, seção 9.3) | Situação |
|---|---|---|
| 1 | Repositório com estrutura, README, `.env.example`, integração contínua e licença | Concluída. O repositório foi criado como **público**, embora o plano (P5) previsse privado; a escolha cabe ao coordenador. Não há segredos no código. Se permanecer público, a proteção do ramo `main` é gratuita (*Settings › Branches*); se passar a privado, vale a regra de trabalho da seção 9.1 |
| 2 | Projeto na Vercel com dois serviços, região `gru1`, `/api/v1/saude` | Concluída: <https://trabalho-de-campo-ten.vercel.app> responde a página inicial, `/coleta`, o manifesto, o service worker e `/api/v1/saude` (região `gru1`) |
| 3 | Supabase em São Paulo, PostGIS, cadastro público desativado, migração inicial | Concluída: projeto `trabalho-de-campo` criado; PostGIS e migração aplicados e verificados; cadastro público desligado pelo coordenador (27/12/2026) |
| 4 | Aplicativo de prova (instalação, sem rede, 100 registros, 10 fotos, GPS, biometria, reinício) | Concluído e testado em emulação; **aguarda os aparelhos** (`testes/dispositivos.md`) |
| 5 | Medição da partida a frio | Concluída na Vercel: bibliotecas científicas em 2,6 s na primeira carga de um processo e 0 s depois (ADR 0004) |
| 6 | Registros de decisão | ADR 0001 a 0005 |
| 7 | Logotipo e aviso sem internet (acrescentados em 27/12/2026) | Concluídos: ícones do aplicativo e cabeçalho gerados do logotipo oficial (`scripts/gerar_icones.py`, original em `docs/identidade/`); aviso que aparece toda vez que a coleta abre ou fica sem internet (D21) |

## Critérios de aceite

| Critério | Situação |
|---|---|
| O endereço público abre a página inicial, e `/api/v1/saude` responde pelo mesmo domínio | **Atendido** (27/12/2026) |
| Envio a `main` publica automaticamente; cada *pull request* gera uma prévia | **Atendido** para `main` (o primeiro envio foi publicado sem intervenção); prévias por *pull request* serão observadas na Fase 1 |
| O aplicativo de prova passa no roteiro de dispositivos em Android e iOS | Aprovado em emulação de Android; pendente em aparelhos reais; iOS sem aparelho |
| A partida a frio foi medida, e a decisão sobre separar a análise está registrada | **Atendido**: um único serviço Python, com bibliotecas carregadas sob demanda (ADR 0004) |

## Verificações executadas

| Verificação | Resultado |
|---|---|
| Testes unitários do frontend (PIN, biometria, imagens, plataforma, relatório, contraste das cores) | 23 aprovados |
| Testes do backend (saúde, prefixo `/api/v1`, documentação, diagnósticos) | 5 aprovados |
| Testes de ponta a ponta (celular Android emulado, rede desligada) | 14 aprovados, incluindo a garantia de que respostas da API não ficam guardadas no aparelho e o aviso sem internet |
| Lint e tipos (ESLint, TypeScript, Ruff) | Sem erros |
| Auditoria de dependências | Frontend: 0 vulnerabilidades. Backend: 1 exceção registrada (Pillow, sem correção publicada; ver `seguranca.md`) |
| Contraste das cores (WCAG 2.2 AA) | Todos os pares de texto usados ≥ 4,5:1; bordas ≥ 3:1 |
| Tamanho das dependências Python | 307 MB (limite da Vercel: 500 MB) |
| Banco (SQL) | PostGIS 3.3.7 funcional; `anon` e `authenticated` sem leitura; RLS ligada |

## Ajuste feito após a publicação

A leitura do service worker publicado mostrou que a configuração padrão do Serwist guardava no aparelho as respostas de `GET /api/...`. Na Fase 0 isso não expunha dados, mas a partir da Fase 1 a API devolverá dados das pesquisas. Foi acrescentada uma regra que envia toda chamada à API diretamente à rede, sem guardar a resposta; o que a coleta precisa sem internet continua sendo guardado pelo próprio aplicativo, no IndexedDB. Um teste de ponta a ponta garante o comportamento.

### Integração contínua no GitHub

As duas primeiras execuções da CI no GitHub falharam no mesmo teste de ponta a ponta ("confere os dados depois de 'reiniciar'"); os trabalhos da API e da Interface passaram. A causa estava no teste, e não no aplicativo: ele recarregava a página sem esperar a confirmação "Marcado em…", e no servidor do GitHub, mais lento, a recarga ocorria antes de a marca ser gravada. No aplicativo, essa confirmação só aparece depois da gravação. O teste passou a esperar a confirmação, como faria a pessoa no campo, e foi repetido 8 vezes com um único núcleo de processador, sem falha.

Observação para a Fase 2: o Chrome grava o IndexedDB, por padrão, com durabilidade "relaxada", o que é suficiente num desligamento normal, mas pode perder a última gravação numa queda brusca de energia. Para os formulários coletados, a Fase 2 deve usar transações com durabilidade estrita.

### Decisão sobre a plataforma da coleta (27/12/2026)

Depois de comparar a PWA com Electron e com aplicativos nativos, o coordenador decidiu manter a coleta na web e torná-la o mais segura possível (ADR 0005, decisões D19 a D24). O aviso sem internet já foi implantado nesta fase; a cópia de segurança cifrada e a cifra dos dados no aparelho entram na Fase 3.

## O que falta para encerrar a Fase 0

1. **Aparelhos:** seguir `testes/dispositivos.md` nos 3 Android, a partir de <https://trabalho-de-campo-ten.vercel.app/coleta>, e enviar os resultados compartilhados pelo aplicativo.
2. **Integração contínua:** conferir, na aba *Actions* do repositório, que a execução do commit de correção do teste terminou com os três trabalhos (API, Interface e Ponta a ponta) em verde.
3. ~~Decisão D10 e logotipo~~ — o coordenador informou a exclusão dos projetos dispensáveis e enviou o logotipo, já aplicado (27/12/2026).

## Próxima fase

Fase 1 — identidade visual completa, entrada por convite, perfis e cadastro de pesquisas com os municípios do Ceará e suas metas. Começa depois da validação desta fase.
