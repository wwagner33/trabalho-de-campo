# Regras compartilhadas entre o aparelho (TypeScript) e o servidor (Python)

As duas implementações leem os mesmos casos de teste desta pasta e devem dar resultados idênticos (plano, seção 5.4).

| Arquivo | Quem usa |
|---|---|
| `casos-condicoes.json` | `frontend/lib/formulario/condicao.ts` e `backend/app/dominio/condicao.py` |
| `casos-formulario.json` | validação do formulário e saltos: `frontend/lib/formulario/esquema.ts` e `backend/app/dominio/formulario.py` |
| `casos-respostas.json` | conferência das respostas: as mesmas implementações (a partir da Fase 3) |
| `casos-numeros.json` | números dos resultados de análise: `frontend/lib/analise.ts` (tela) e `backend/app/analise/relatorio.py` (PDF), a partir da Fase 5 |

## Condições ("Exibir somente se")

Guardadas como árvore JSON, nunca como código executável:

- comparação: `{"var": "q10", "op": "=", "valor": 1}`; operadores `=`, `!=`, `>`, `>=`, `<`, `<=`, `contem`;
- `{"var": "q10", "op": "respondida"}`;
- grupos: `{"e": [...]}` e `{"ou": [...]}`, com dois ou mais itens; grupos do mesmo tipo são achatados.

Forma escrita: `q10 = 1 e (q03 > 18 ou q13 contem 2)`.

- `e` vem antes de `ou`; parênteses agrupam, até 10 níveis (no servidor, uma árvore JSON pode ter até 22 grupos encaixados, o máximo que 10 níveis de parênteses produzem). As palavras `e`, `ou`, `contem` (ou `contém`) e `respondida` aceitam maiúsculas.
- Valores: números (`-?dígitos[.dígitos]`, até 15 dígitos) ou textos entre aspas duplas (`\"` e `\\` dentro do texto; `\` seguido de outro caractere vale o próprio caractere).
- Variáveis: letra minúscula, depois letras minúsculas, dígitos ou `_`, sem acento.
- Espaços: espaço, tabulação e quebra de linha.

Avaliação:

1. Pergunta **sem resposta** (ausente, nula, texto vazio ou lista vazia) torna falsa qualquer comparação, inclusive `!=`.
2. `respondida` é verdadeira para qualquer outra resposta, inclusive o número 0.
3. Número com número compara pelo valor (`1` = `1.0`); texto com texto, caractere a caractere pelo código Unicode, diferenciando maiúsculas. Tipos diferentes: `=` é falso, `!=` é verdadeiro, e as ordens são falsas.
4. Resposta de múltipla escolha (lista): só `contem` e `respondida` podem ser verdadeiros; `contem` procura o valor na lista.
5. `contem` com texto procura um trecho; com número, é falso.

## Saltos

As perguntas são percorridas em ordem. Uma pergunta é exibida se não tem condição ou se a condição é verdadeira **considerando só as respostas das perguntas exibidas antes dela**. Pergunta não exibida recebe "Não se aplica", e a resposta que ela tinha (por exemplo, de antes de uma mudança) é ignorada.
