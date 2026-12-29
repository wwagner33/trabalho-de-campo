# Pesquisa demonstrativa (plano, Apêndice B)

Dados **fictícios** para o piloto, os testes de carga e a conferência das análises.

## Formulário

O arquivo [`formulario.md`](formulario.md) tem 25 perguntas e 2 notas, em cinco seções, e usa todos os tipos da seção 6.2.1 do plano. Também pode ser importado pela tela, no construtor do formulário, com o botão **Importar de Markdown**.

| Seção | Perguntas | Tipos |
|---|---|---|
| Identificação | q01 nome e q02 CPF (sensíveis, com código); q03 idade (sensível, em faixas); q04 sexo; q05 escolaridade (ordinal); q06 moradores | nota, texto curto, inteiro, escolha única |
| Imóvel | q07 área (ha); q08 tempo de ocupação; q09 última visita de órgão público; q10 título, com o salto para q11 (ano do título) ou q12 (motivo) | decimal, inteiro, data, escolha única, condição, texto longo |
| Produção e serviços | q13 produção; q14 renda; q15 água; q16 energia | múltipla escolha, decimal, escolha única |
| Avaliação do atendimento | q17 a q20, quatro itens de 1 a 5 | nota, escala |
| Registro | q21 foto; q22 áudio; q23 vídeo; q24 hora do fim; q25 observações | imagem, áudio, vídeo, hora, texto longo |

## Carga no ambiente local

```bash
python scripts/pesquisa_demonstrativa.py            # 500 formulários; --formularios N para outra quantidade
```

O script cria a equipe (coordenação, duas pessoas pesquisadoras e seis da equipe de campo, todas com e-mail `demo.…@exemplo.br` e a mesma senha, impressa no fim) e a pesquisa com Caucaia (100), Brejo Santo (50) e Maranguape (20). Depois, envia os formulários pelo mesmo caminho do aplicativo de coleta, cada pessoa do campo com o seu aparelho. Pode rodar mais de uma vez: as contas são reaproveitadas, e cada execução cria uma pesquisa nova.

O script só roda no banco local. Carregar a demonstração no projeto remoto é outro passo, que exige a confirmação do coordenador.

Os formulários sintéticos não têm fotos, áudios nem vídeos. Esses arquivos entram quando a equipe preenche formulários no campo simulado do piloto.

## Relações conhecidas

Os 500 formulários seguem regras escritas em `scripts/pesquisa_demonstrativa.py`. Elas permitem conferir a análise com uma ferramenta estatística de sua preferência. O teste `backend/tests/test_demonstrativa.py` confere que a própria plataforma encontra cada uma.

| | Relação | Como foi gerada | O que a análise deve mostrar |
|---|---|---|---|
| R1 | A renda (q14) cresce com a escolaridade (q05) | Média de R$ 900 mais R$ 650 por nível, desvio de R$ 350 | Kruskal–Wallis com p < 0,001 e ε² > 0,3; Spearman ρ > 0,5 |
| R2 | A área (q07) cresce com a renda | Área = 2 + renda ÷ 400 + ruído (desvio 1,5), no mínimo 0,5 ha | Pearson r > 0,5, p < 0,001 |
| R3 | Quem ocupa o imóvel há mais tempo (q08) tem título (q10 = Sim) com mais frequência | Chance de ter título = 0,15 + 0,7 × anos ÷ 60 | *t* de Welch do tempo entre Sim e Não com p < 0,001 e *d* de Cohen > 0,5 |
| R4 | O acesso à água (q15) depende do município | Rede pública em 60% dos casos em Caucaia e em 15% em Brejo Santo | Frequências de q15 com o filtro de cada município; no CSV exportado, qui-quadrado entre `municipio` e `q15` |
| R5 | Os itens q17 a q20 medem a mesma satisfação | Cada item = 3 + 1,1 × satisfação + ruído (desvio 0,6), entre 1 e 5 | Alfa de Cronbach > 0,8 |
| R6 | A renda não depende do sexo (q04) | O sexo não entra no cálculo da renda | *t* de Welch com p > 0,05 |
| R7 | A idade (q03) cresce com o tempo de ocupação | Idade = 18 + anos ÷ 2 + um valor de 0 a 40 | Spearman ρ > 0,3 |

Outros detalhes da geração:

- **Ausentes.** Cerca de 8% dos formulários ficam sem renda ("Sem resposta"), e cerca de 30%, sem a data da última visita. A q11 é "Não se aplica" para quem não tem título, e a q12, para quem tem.
- **Sinais de qualidade.** Um em cada 50 formulários tem o GPS em Fortaleza, fora do município informado. Outro, também um em cada 50, não tem localização.
- **Datas.** Os envios se espalham pelos últimos 20 dias, entre 7h e 17h.
- **Reprodutibilidade.** A mesma semente (`--semente`, padrão 2026) gera as mesmas respostas.
