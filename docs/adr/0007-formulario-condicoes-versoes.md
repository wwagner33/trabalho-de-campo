# ADR 0007 — Formulário: esquema, condições, rascunho e versões

- **Situação:** aceita na Fase 2 (27/12/2026); sujeita à validação do coordenador
- **Contexto:** o construtor (plano, seção 6.2) precisa de um formulário que o navegador e o servidor entendam da mesma forma, de saltos que não sejam código executável (seção 6.2.3), de um formato Markdown sem perda na ida e volta (seção 6.2.4) e de versões imutáveis (seção 6.2.6), como no ODK Collect (ODK, 2026c).
- **Decisões:**
  1. **Esquema em JSON, forma canônica feita pelo servidor.** O formulário é `{titulo, descricao, secoes[{titulo, perguntas[...]}]}`; cada pergunta tem sempre as mesmas 14 chaves (`variavel`, `enunciado`, `tipo`, `ajuda`, `obrigatoria`, `opcoes`, `min`, `max`, `padrao`, `rotulo_min`, `rotulo_max`, `mensuracao`, `sensivel`, `se`). A API normaliza o que recebe (espaços, tipos inesperados, limites da D31) antes de gravar. A validação existe em TypeScript, para o construtor mostrar os problemas enquanto se digita, e em Python, para a API recusar a publicação. As duas passam pelos mesmos casos (`compartilhado/casos-formulario.json`).
  2. **Condições como árvore de dados.** O texto (`q10 = 1 e q03 >= 18`) é lido por um analisador próprio e guardado como árvore JSON (`{"var","op","valor"}`, `{"e":[...]}`, `{"ou":[...]}`). Nada é avaliado com `eval`. As regras estão em `compartilhado/README.md`; 77 casos de avaliação, 22 de leitura e 25 de erro dão resultados idênticos nas duas linguagens. Uma pergunta sem resposta torna falsa qualquer comparação com ela, inclusive `!=`; só `respondida` a detecta.
  3. **Saltos.** Só contam as respostas de perguntas exibidas antes. Uma pergunta escondida recebe "Não se aplica"; uma exibida e deixada em branco recebe "Sem resposta". As regras de exibição são as mesmas na pré-visualização e no servidor.
  4. **Markdown.** O formato segue a sintaxe de atributos do Pandoc (MACFARLANE, 2026). A exportação escreve todos os atributos e escapa só o necessário (`\`, `{`, um `*` final e linhas de ajuda que pareceriam título ou opção). A importação aponta cada problema com o número da linha. Um teste de ida e volta com 150 formulários aleatórios garante que exportar e importar devolve o mesmo formulário.
  5. **Rascunho com revisão.** Há um rascunho por pesquisa, com um número de revisão. O construtor salva sozinho 1,2 s depois da última alteração e envia a revisão que estava editando; se outra pessoa gravou antes, a API responde 409 e o construtor pede para recarregar. Não há fusão automática de alterações.
  6. **Versões imutáveis no banco.** Publicar copia o rascunho validado para `formulario_versao` (1, 2, 3...). Um gatilho recusa alterar ou apagar uma versão; ela só desaparece quando a pesquisa inteira é excluída, o que a API permite apenas em rascunho, por cascata (PostgreSQL GLOBAL DEVELOPMENT GROUP, 2026). Ao publicar, a API informa as variáveis da versão anterior que deixaram de existir. O construtor avisa antes, para evitar renomear depois do início da coleta.
  7. **Questionário em PDF** gerado no servidor com fpdf2 (FPDF2, 2026), em A4 (ISO 216), com a fonte Montserrat (licença OFL) e a marca do projeto. Uma opção que pula perguntas recebe a indicação "vá para a questão N"; o salto é calculado pelas condições que dependem apenas daquela pergunta. As demais condições aparecem por extenso ("Responda somente se...").
- **Consequências:** a regra de uma condição só cabe em um lugar, o par `condicao.py`/`condicao.ts`, e qualquer mudança exige atualizar os casos compartilhados. A expressão regular do campo `padrao` roda em dois dialetos (JavaScript no aparelho, Python no servidor); construções simples (`\d`, `[a-z]`, `{n}`, `|`) valem nos dois, e as diferenças serão conferidas na Fase 3, quando o servidor passar a validar as respostas.

## Referências

FPDF2. **fpdf2 documentation**. 2026. Disponível em: <https://py-pdf.github.io/fpdf2/>. Acesso em: 27 dez. 2026.

MACFARLANE, J. **Pandoc User's Guide**: Extension `attributes`. 2026. Disponível em: <https://pandoc.org/MANUAL.html#extension-attributes>. Acesso em: 27 dez. 2026.

ODK. **Managing forms in Collect**. 2026c. Disponível em: <https://docs.getodk.org/collect-forms/>. Acesso em: 26 dez. 2026.

POSTGRESQL GLOBAL DEVELOPMENT GROUP. **PostgreSQL 17 documentation**: Trigger Functions. 2026. Disponível em: <https://www.postgresql.org/docs/17/plpgsql-trigger.html>. Acesso em: 27 dez. 2026.
