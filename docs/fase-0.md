# Relatório da Fase 0 — Fundação e provas de conceito

**Data:** 27/12/2026 · **Plano:** versão 0.2 · **Critério prioritário:** simplicidade e facilidade de uso para quem usa a aplicação (D9)

## Resumo

A base do projeto está pronta e testada: repositório, interface (Next.js), API (FastAPI), banco no Supabase e aplicativo de prova da coleta offline. Os dois maiores riscos técnicos foram testados no que é possível sem os aparelhos e sem a conta da Vercel:

- **R2 (Next.js + Python no mesmo projeto):** configuração validada localmente com o próprio Vercel CLI. Pendente: a primeira publicação.
- **R1 (coleta offline):** 12 testes automatizados aprovados em Chrome emulando um celular Android, todos com a rede desligada. Pendente: validação nos 3 Android reais. O iOS segue sem aparelho (D17).

## Entregas

| # | Entrega (plano, seção 9.3) | Situação |
|---|---|---|
| 1 | Repositório com estrutura, README, `.env.example`, integração contínua e licença | Concluída. Proteção do ramo `main` depende do repositório no GitHub |
| 2 | Projeto na Vercel com dois serviços, região `gru1`, `/api/v1/saude` | Configuração concluída e validada localmente; **aguarda importação na Vercel** |
| 3 | Supabase em São Paulo, PostGIS, cadastro público desativado, migração inicial | Projeto `trabalho-de-campo` criado; PostGIS e migração aplicados e verificados. **Cadastro público no projeto remoto: desligar no painel** (ver `seguranca.md`) |
| 4 | Aplicativo de prova (instalação, sem rede, 100 registros, 10 fotos, GPS, biometria, reinício) | Concluído e testado em emulação; **aguarda os aparelhos** (`testes/dispositivos.md`) |
| 5 | Medição da partida a frio | Medição local feita (ADR 0004); script pronto para medir na Vercel |
| 6 | Registros de decisão | ADR 0001 a 0004 |

## Critérios de aceite

| Critério | Situação |
|---|---|
| O endereço público abre a página inicial, e `/api/v1/saude` responde pelo mesmo domínio | Validado localmente (`vercel dev --local`); pendente na Vercel |
| Envio a `main` publica automaticamente; cada *pull request* gera uma prévia | Pendente: depende da importação na Vercel |
| O aplicativo de prova passa no roteiro de dispositivos em Android e iOS | Aprovado em emulação de Android; pendente em aparelhos reais; iOS sem aparelho |
| A partida a frio foi medida, e a decisão sobre separar a análise está registrada | Medição local e decisão provisória (ADR 0004); confirmar na Vercel |

## Verificações executadas

| Verificação | Resultado |
|---|---|
| Testes unitários do frontend (PIN, biometria, imagens, plataforma, relatório, contraste das cores) | 23 aprovados |
| Testes do backend (saúde, prefixo `/api/v1`, documentação, diagnósticos) | 5 aprovados |
| Testes de ponta a ponta (celular Android emulado, rede desligada) | 12 aprovados |
| Lint e tipos (ESLint, TypeScript, Ruff) | Sem erros |
| Auditoria de dependências | Frontend: 0 vulnerabilidades. Backend: 1 exceção registrada (Pillow, sem correção publicada; ver `seguranca.md`) |
| Contraste das cores (WCAG 2.2 AA) | Todos os pares de texto usados ≥ 4,5:1; bordas ≥ 3:1 |
| Tamanho das dependências Python | 307 MB (limite da Vercel: 500 MB) |
| Banco (SQL) | PostGIS 3.3.7 funcional; `anon` e `authenticated` sem leitura; RLS ligada |

## O que o coordenador precisa fazer

1. **GitHub:** criar o repositório vazio `wwagner33/trabalho-de-campo` (privado, sem README) para receber o código, ou importar o pacote entregue nesta conversa.
2. **Vercel:** *Add New → Project*, importar o repositório e publicar (README, seção "Publicação na Vercel").
3. **Supabase:** desligar *Allow new users to sign up* no projeto `trabalho-de-campo`.
4. **Aparelhos:** seguir `testes/dispositivos.md` nos 3 Android e enviar os resultados compartilhados pelo aplicativo.
5. **Medição:** com o endereço da Vercel, rodar `make medir URL=https://…` ou enviar o endereço nesta conversa.
6. **Confirmar** a decisão D10 (nenhum projeto Supabase apagado) e enviar o logotipo original do CCTERRA (Fase 1).

## Próxima fase

Fase 1 — identidade visual completa, entrada por convite, perfis e cadastro de pesquisas com os municípios do Ceará e suas metas. Começa depois da validação desta fase.
