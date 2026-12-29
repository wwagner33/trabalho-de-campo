# Relatório da Fase 1 — Identidade visual, acesso e gestão

**Data:** 27/12/2026 · **Situação:** concluída e testada no ambiente local; **ainda não publicada** (depende das confirmações da seção "Para publicar")

## Entregas

| # | Entrega (plano, seção 9.3) | Situação |
|---|---|---|
| 1 | Identidade: componentes, cabeçalho, navegação, tamanho da letra, tela de entrada | Concluída |
| 2 | Entrada e saída, convites e nova senha por link de uso único, segundo fator opcional | Concluída |
| 3 | Pessoas: lista, convite, desativação; pedido de perfil de pesquisador; aceite automático ou manual | Concluída |
| 4 | Pesquisas: criação em 4 passos, situações, edição, encerramento, arquivamento, par de chaves (D24) | Concluída; o passo do formulário é provisório até a Fase 2 |
| 5 | 184 municípios do Ceará, com limites e nomes do IBGE | Concluída |
| 6 | Auditoria das ações administrativas | Concluída; o banco recusa alterar ou apagar registros |
| 7 | Testes da matriz de permissões | Concluída |

## Municípios do IBGE

- `scripts/baixar_municipios.py` une os contornos (API de malhas, v4) aos nomes (API de localidades, v1) pelo código do IBGE e recusa qualquer divergência nos 184.
- `supabase/dados/municipios-ce.geojson` (malha intermediária, 314 KB) vai para o banco com `scripts/carregar_municipios.py`; `frontend/public/geo/municipios-ce.json` (malha mínima, 104 KB) desenha o mapa.
- Conferências automáticas: 184 geometrias válidas; área somada compatível com a do Ceará (tolerância de 2%); um ponto na sede de Caucaia cai em Caucaia.
- A malha é simplificada: serve para visualização e conferência aproximada, não para demarcação.

## Critérios de aceite

| Critério | Situação no ambiente local |
|---|---|
| Só se entra por convite; o cadastro direto é recusado | Atendido (teste automatizado) |
| Pedido de perfil de pesquisador nos modos automático e manual | Atendido (teste automatizado) |
| Caucaia (100), Brejo Santo (50) e Maranguape (20) somam 170 | Atendido (API e tela) |
| Um membro de uma pesquisa não acessa outra | Atendido no teste automatizado; teste manual a cargo do coordenador |
| O axe não aponta violações graves | Atendido nas telas de gestão percorridas pelo teste |

## Decisões tomadas durante a execução (confirmadas pelo coordenador em 27/12/2026)

- **D25:** quem tem perfil de administração também pode criar pesquisas (a matriz do plano citava só o perfil de pesquisador).
- **D26:** enquanto o construtor não existe, é possível iniciar a coleta sem formulário publicado, para validar as situações. A Fase 2 passa a exigi-lo.

## Defeitos encontrados e corrigidos

- A redefinição de senha travava por 10 segundos e falhava: a transação da API e o serviço de contas disputavam as mesmas sessões.
- Nomes acessíveis do cabeçalho (desde a Fase 0) não continham o texto visível (WCAG 2.5.3).

## Para publicar

1. Aplicar a migração `20261227190000_fase1_gestao.sql` no projeto remoto do Supabase (exige confirmação).
2. Cadastrar na Vercel `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `DATABASE_URL` (pooler, modo transação) e `CHAVE_CIFRA_PESQUISAS`. `SUPABASE_SECRET_KEY` já está cadastrada.
3. No painel do Supabase, exigir senha mínima de 10 caracteres e conferir se as chaves de assinatura do Auth são assimétricas.
4. Carregar os municípios e criar o primeiro administrador (D18) com `scripts/carregar_municipios.py` e `scripts/criar_admin.py`.
5. Abrir o *pull request*, validar as telas na prévia e juntar em `main`.

Sem as variáveis, a API responde que o serviço não está configurado; a coleta da Fase 0 continua funcionando.
