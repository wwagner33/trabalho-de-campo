# Kit do piloto (Fase 6)

Entrega 6 da Fase 6 (plano, seção 9.3): piloto com a equipe (até 10 pessoas), aplicação da Escala de Usabilidade do Sistema e relatório com a lista de ajustes. O piloto é conduzido pelo coordenador.

| Arquivo | Uso |
|---|---|
| [`roteiro.md`](roteiro.md) | Preparação, tarefas observadas e o que anotar |
| [`sus.md`](sus.md) | Questionário de usabilidade (SUS, versão brasileira) e o cálculo da nota |
| [`relatorio-modelo.md`](relatorio-modelo.md) | Modelo do relatório do piloto |
| [`questionario-google.gs`](questionario-google.gs) | Script que cria, no Google Forms, o questionário respondido pelos participantes durante o teste |

## Cuidados

- **Só dados fictícios.** Use a pesquisa demonstrativa (`docs/pesquisa-demonstrativa/`) ou outra criada para o piloto. Ninguém da equipe deve entrevistar pessoas de verdade no piloto.
- **Participação voluntária e sem nomes.** As respostas do questionário e as anotações não levam nomes. Use códigos (P01, P02…) e guarde a lista que liga códigos e nomes fora do formulário e da plataforma.
- **Ética em pesquisa.** O piloto avalia a ferramenta, não as pessoas. Se os resultados forem publicados, consulte antes o comitê de ética da instituição sobre a necessidade de registro (Resoluções CNS nº 466/2012 e nº 510/2016; plano, Referências).
- **Amostra pequena.** Com cerca de 10 pessoas, a nota da SUS é indicativa, não conclusiva (plano, seção 8.2). Ela serve para comparar com pilotos seguintes e para apontar problemas, não para afirmar que a ferramenta é "boa" em geral.

## Questionário no Google Forms

O script [`questionario-google.gs`](questionario-google.gs) cria um formulário do Google Forms na conta de quem o executa, com a planilha de respostas ligada a ele. O participante responde enquanto faz as tarefas e, no fim, responde à SUS. Assim, o teste não depende de um observador ao lado de cada pessoa.

### Como criar

1. Entre na conta Google que vai guardar as respostas e abra <https://script.google.com>. Clique em **Novo projeto**.
2. Apague o código de exemplo e cole o conteúdo de `questionario-google.gs`.
3. No início do arquivo, preencha `CONFIG.contato` com o e-mail ou o telefone para dúvidas. Ajuste, se quiser, a duração, o prazo de guarda (`guardaDias`) e `registroDeUso`. Este último acrescenta ao termo o parágrafo sobre o registro de uso da plataforma e só deve ficar `true` se esse registro estiver ligado durante o teste.
4. Escolha a função `criarQuestionario` e clique em **Executar**. Na primeira vez, o Google pede autorização para criar formulários e planilhas.
5. Em **Registro de execução** aparecem três links: o de edição, o que vai para os participantes e o da planilha.
6. Abra o formulário, confira tudo na visualização e publique-o. Nas contas com o modelo novo de publicação do Google Forms, o script cria o formulário sem publicar.

Para mudar uma tarefa, edite a lista `TAREFAS` e execute de novo. Cada execução cria um formulário novo.

### O que o formulário pergunta

| Parte | Conteúdo |
|---|---|
| Início | Como funciona o teste e o termo de consentimento. Quem não concorda encerra ali, e a recusa fica registrada. |
| Sobre você | Código do participante (P01, P02…), papéis no teste, aparelho, modelo do celular, navegador e experiência anterior com coleta digital |
| Oito tarefas | Cadastro e primeira entrada, convites e equipe, formulário com internet, formulário sem internet, análises, PDF do formulário, relatório e exportação dos dados. Cada tarefa tem duas páginas: o pedido, com "Você fez esta tarefa?" (quem não fez pula para a seguinte), e as perguntas. |
| Perguntas de cada tarefa | Se terminou (sem ajuda, com ajuda, não conseguiu), tempo em minutos, facilidade de 1 (muito difícil) a 7 (muito fácil) (SAURO; DUMAS, 2009), se apareceu erro e um relato livre. Algumas tarefas têm perguntas próprias: formulários perdidos ou repetidos, legibilidade e impressão do PDF, conteúdo do relatório e se acentos, colunas e números chegaram certos no programa usado. |
| Avaliação geral | As 10 afirmações da SUS, de 1 a 5, com o mesmo texto de [`sus.md`](sus.md) |
| Para terminar | O que mais atrapalhou, o que mais ajudou, o que faltou e um espaço livre (todas opcionais) |

O formulário não coleta e-mails. A coordenação guarda a lista que liga códigos e nomes à parte, fora do Google.

### Depois do teste

- **Exportação:** em **Arquivo → Fazer download**, a planilha de respostas sai em CSV ou XLSX, e a análise pode ser feita em qualquer ferramenta.
- **Nota da SUS:** é calculada como em [`sus.md`](sus.md). Os itens ímpares e os pares são contados de modos diferentes, por isso a soma simples das colunas não dá a nota.
- **Relatório do piloto:** use as perguntas de cada tarefa (taxa de conclusão, ajuda, tempo e facilidade) para preencher as tabelas de [`relatorio-modelo.md`](relatorio-modelo.md).
- **Prazo de guarda:** quando o prazo informado no termo terminar, apague o formulário e a planilha.

### Referências

GOOGLE. **Forms Service**: Apps Script. Mountain View: Google, 2026. Disponível em: <https://developers.google.com/apps-script/reference/forms>. Acesso em: 29 dez. 2026.

SAURO, J.; DUMAS, J. S. Comparison of three one-question, post-task usability questionnaires. In: SIGCHI CONFERENCE ON HUMAN FACTORS IN COMPUTING SYSTEMS (CHI 2009), 27., 2009, Boston. **Proceedings** [...]. New York: ACM, 2009. p. 1599-1608. DOI: 10.1145/1518701.1518946.
