# Relatório da Fase 2 — Construtor de formulários

**Data:** 27/12/2026 · **Situação:** concluída e testada no ambiente local; **ainda não publicada** (a publicação junta as Fases 1 e 2; ver "Para publicar")

## Entregas

| # | Entrega (plano, seção 9.3) | Situação |
|---|---|---|
| 1 | Esquema do formulário (JSON) e validação em TypeScript e em Python | Concluída: mesmos casos nas duas linguagens (`compartilhado/casos-formulario.json`) |
| 2 | Construtor gráfico: incluir, editar, duplicar, reordenar (mouse e teclado), seções | Concluída: arrastar com o mouse; botões Subir e Descer para teclado e telas de toque |
| 3 | Visão planilha do dicionário de variáveis | Concluída: uma linha por pergunta, editável; a múltipla escolha mostra as colunas geradas |
| 4 | Editor de condições e motor de avaliação nas duas linguagens | Concluída: modo em linhas (E/OU) e modo texto; 126 casos compartilhados |
| 5 | Pré-visualização em moldura de celular, percorrendo os saltos | Concluída, com o registro de cada variável (resposta, "Sem resposta" ou "Não se aplica") |
| 6 | Importação de Markdown com erros por linha; exportação em Markdown e PDF | Concluída |
| 7 | Versões: publicação, novo rascunho e histórico | Concluída: versões imutáveis no banco; aviso de variáveis removidas |

O componente de preenchimento (`frontend/components/formulario/Preenchimento.tsx`) foi escrito para ser usado também pela coleta, na Fase 3.

## Critérios de aceite

| Critério | Situação no ambiente local |
|---|---|
| O exemplo da seção 6.2.4 é importado sem erros, editado e exportado; reimportar o exportado produz um formulário idêntico | Atendido (testes de unidade, da API e de ponta a ponta) |
| Pelo menos 50 casos de condição com resultados idênticos em TypeScript e em Python | Atendido: 77 de avaliação, 23 de leitura e 26 de erro |
| Na pré-visualização, "Não" em `q10` salta `q11`, que recebe "Não se aplica" | Atendido (teste de ponta a ponta) |
| O PDF do questionário é legível quando impresso em A4 | Atendido na tela (A4, fonte de 9,5 a 16 pt, caixas de marcação, linhas de resposta, indicação de saltos); **impressão em papel a cargo do coordenador** |
| Publicar a versão 2 não altera a versão 1 | Atendido (API, banco e tela) |

## Decisões tomadas durante a execução (a confirmar pelo coordenador)

- **D27:** condições escritas em texto curto e guardadas como árvore de dados, com as mesmas regras nas duas linguagens (ADR 0007).
- **D28:** um rascunho por pesquisa, salvo automaticamente, com número de revisão contra gravações cruzadas; versão publicada imutável, garantida pelo banco.
- **D29:** a equipe de campo vê só as versões publicadas, sem o rascunho.
- **D30:** iniciar a coleta exige uma versão publicada, o que encerra a D26.
- **D31:** limites de 500 perguntas, 100 seções, 300 opções por pergunta e tamanhos máximos de texto; números de até 15 dígitos; envios de até 2 MiB.
- **D32:** os códigos de valores ausentes configuráveis por pesquisa (seção 6.2.3) ficam para a Fase 5, junto com a exportação dos dados.

## Defeitos encontrados e corrigidos

- Um valor de condição sem opção correspondente (`q10 = 3`) aparecia no editor como a primeira opção. Agora aparece como "3 (nenhuma opção tem este código)".
- A importação aceitava em silêncio um `{` de atributos sem fechamento. Agora avisa.
- Uma condição com milhares de parênteses encaixados esgotava a pilha do servidor (erro 500). Agora o aninhamento é limitado a 10 níveis de parênteses, com a mesma mensagem nas duas linguagens.
- A auditoria das dependências apontou falhas conhecidas no pytest e no python-dotenv (usados só nos testes), atualizados para 9.0.3 e 1.2.5.
- Os testes da API travavam de vez em quando no Windows. Causa: sem `with`, o `TestClient` cria um laço asyncio a cada pedido, e cada laço abre um par de sockets; o Windows não tem `socketpair` nativo, e o Python o emula com uma conexão TCP local, que nesta máquina às vezes se perde (reproduzido sem banco nem aplicação, em menos de 2.000 laços). Correção: um só cliente, com `with`, para a sessão inteira (`backend/tests/conftest.py`). No Linux, onde rodam a CI e a Vercel, o par é nativo.

## Limitações conhecidas

- Duas pessoas editando o mesmo rascunho: a segunda é avisada e precisa recarregar, sem fusão das alterações.
- Na pré-visualização, foto, áudio e vídeo aparecem como espaço reservado; a captura chega na Fase 3.
- A conferência das respostas no servidor (Python) chega na Fase 3. Hoje só o navegador confere.
- A expressão regular do campo "formato" roda em JavaScript e, a partir da Fase 3, também em Python. Prefira construções simples (`\d`, `[a-z]`, `{n}`, `|`).

## Validação pelo coordenador

Escrever um formulário próprio em Markdown, importá-lo (botão **Importar de Markdown**), ajustá-lo no construtor, conferir a pré-visualização e baixar o PDF.

## Para publicar

1. Aplicar no projeto remoto do Supabase as migrações `20261227190000_fase1_gestao.sql` e `20261227200000_fase2_formulario.sql`, nesta ordem (exige confirmação).
2. Seguir os passos 2 a 4 de `docs/fase-1.md` (variáveis na Vercel, ajustes do Auth, municípios e primeiro administrador).
3. Abrir o *pull request*, validar as telas na prévia (inclusive baixar um PDF, o que confirma que as fontes de `backend/app/recursos/` seguiram no pacote da API) e juntar em `main`.
