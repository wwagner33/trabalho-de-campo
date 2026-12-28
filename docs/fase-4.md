# Relatório da Fase 4 — Monitoramento

**Data:** 28/12/2026 · **Situação:** concluída e testada no ambiente local; **ainda não publicada** (a publicação junta as Fases 1 a 4; ver "Para publicar")

## Entregas

| # | Entrega (plano, seção 9.4) | Situação |
|---|---|---|
| 1 | Mapa com Leaflet e OpenStreetMap, com a atribuição e dentro da política de uso dos servidores de mapas | Concluída. A atribuição fica visível no canto do mapa. As imagens são pedidas só para a área vista. Os testes não baixam imagens |
| 2 | Pontos agrupados | Concluída: agrupamentos com o número de formulários e selo "!" quando algum tem sinal; ao tocar, o mapa aproxima. Pontos soltos desenhados num só canvas |
| 3 | Municípios coloridos pelo percentual da meta | Concluída: cinco faixas de um só tom (até 24% … 100% ou mais); sem envio, só o contorno tracejado; legenda sob o mapa |
| 4 | Indicadores geral, por município e por coletor | Concluída: progresso geral e por município, em número, percentual e barra; por pessoa, enviados, última sincronização e formulários esperando envio no aparelho |
| 5 | Evolução diária | Concluída: gráfico de colunas com dica ao passar o dedo ou o mouse, e a tabela "Ver em tabela" |
| 6 | Sinalizações de qualidade | Concluída: sem localização, ponto fora do município informado, GPS acima de 100 m, retificado e hora do aparelho divergente. Contagem no painel; marca no mapa e na lista de formulários recebidos |
| 7 | Verificação espacial no banco (PostGIS) | Concluída: `ST_DWithin` sobre `geography`, com tolerância de 250 m ou a precisão do GPS, o que for maior |
| 8 | Atualização periódica | Concluída: a cada 30 segundos, só com a aba visível; ao voltar à aba, consulta na hora; botão "Atualizar agora" |

Para alimentar o painel, o aplicativo de coleta passou a enviar a hora do aparelho em cada lote e, depois de cada sincronização, quantos formulários e relatórios de cada pesquisa ainda esperam envio (`POST /coleta/aparelho/pendencias`).

O filtro **Município** vale para o painel inteiro. Escolher um município no seletor, na tabela ou no mapa mostra só os números dele. A equipe de campo vê **Seu progresso**: só os próprios formulários, pontos e envios.

## Critérios de aceite

| Critério | Situação no ambiente local |
|---|---|
| Com 170 envios sintéticos, os percentuais geral e por município coincidem com um cálculo independente | Atendido. Na API, contra uma contagem feita no próprio teste: 90 de 100 em Caucaia (90%), 50 de 50 em Brejo Santo (100%), 30 de 20 em Maranguape (150%) e 170 de 170 no geral (100%). Na tela, a mesma conferência é feita sobre os números exibidos, inclusive com o filtro de Caucaia |
| Um ponto posto deliberadamente fora do município declarado é sinalizado | Atendido. Um formulário declarado em Caucaia, com o GPS dentro de Fortaleza, aparece como "Ponto fora do município informado" no painel, no balão do mapa e na lista de formulários recebidos. Os demais sinais também têm teste na API |
| Um novo envio aparece no painel em até 30 segundos | Atendido: no teste de ponta a ponta, o formulário enviado por outra pessoa apareceu em 28,0 s, sem recarregar a página |
| O mapa com 500 pontos permanece fluido em um celular intermediário | Atendido no teste automatizado: Pixel 7 emulado com a CPU 4 vezes mais lenta. Ao aproximar, arrastar e afastar o mapa, houve 4 tarefas longas, a maior com 98 ms, e 70 ms de bloqueio somado. O limite adotado era 200 ms (ADR 0009). **Num celular real, o teste fica a cargo do coordenador** (`docs/testes/dispositivos.md`, parte 3) |

Totais: 295 testes de unidade, 618 da API (Supabase local, com Storage) e 42 de ponta a ponta: 16 da Fase 0, 10 da coleta, 11 da gestão e 5 do monitoramento.

## Decisões tomadas durante a execução

**D43 a D48 (a confirmar)**:

- indicadores (o que é "recebido" e percentual sem teto);
- tolerância de 250 m para o ponto fora do município;
- hora divergente a partir de 10 minutos;
- pendências informadas pelo aparelho;
- a equipe de campo vê só o próprio progresso;
- mapa do OpenStreetMap só na web, com critério de fluidez.

O texto completo está na seção 2.2 do plano e no ADR 0009. Os padrões de projeto usados (Especificação, Objeto de parâmetro, Observador, Voo único e Adaptador) estão na tabela do ADR 0009.

## Defeitos encontrados e corrigidos

- **Consultas sobrepostas ao trocar de município.** Ao trocar de município com uma consulta em voo, a consulta antiga, quando terminava, apagava a marca de "em voo" da nova. Com isso, a consulta seguinte podia sair em paralelo. Correção: a lógica saiu do componente para `frontend/lib/atualizacao.ts`, onde só a consulta atual se desmarca. Há testes unitários com relógio simulado.
- **"!" sem contraste.** O símbolo branco sobre o laranja do sinal tinha contraste de 2,5:1. Passou a quase-preto (7,1:1).
- **Tabelas largas fora do alcance do teclado.** No celular, as tabelas do painel rolam para os lados, mas não recebiam foco, e quem usa só o teclado não conseguia rolá-las (achado da verificação automática de acessibilidade). Agora são regiões focáveis com nome (componente `Rolagem`).
- **Agrupamento anunciado só pelo número.** O leitor de tela lia apenas o número do agrupamento. Agora lê, por exemplo, "12 formulários agrupados, 1 com sinal de qualidade". Os botões de aproximar e afastar ganharam nomes em português.
- A lista de **Formulários recebidos** passou a usar as mesmas regras de sinal do painel. Antes, ela comparava o município em que o GPS caía com o informado, sem tolerância, e as duas telas podiam divergir.
- **Teste da evolução diária dependente da hora.** Rodado entre meia-noite e 3h, o recuo dos envios sintéticos cruzava a meia-noite e criava um dia a mais. Os envios do teste agora caem sempre no dia previsto.

## Limitações conhecidas

- **Mapa de fundo sem garantia.** O OpenStreetMap oferece as imagens sem garantia de disponibilidade e pode bloqueá-las sem aviso. Nesse caso, o mapa continua com os contornos dos municípios e os pontos, só sem o fundo. Trocar de fornecedor exige mudar um endereço e a atribuição (ADR 0009).
- **Pendências são uma foto do momento.** O número de formulários esperando envio é o que o aparelho informou na última sincronização, com a hora da informação. Um aparelho sem internet não informa nada novo.
- **Hora do aparelho:** o desvio do relógio só é conhecido para os formulários enviados a partir desta fase.
- **Tolerância de 250 m:** um ponto até 250 m além da divisa não é sinalizado. É o preço de não acusar pontos corretos por causa da simplificação da malha do IBGE.
- **Fluidez:** medida em celular emulado (Chromium com a CPU 4 vezes mais lenta), não em aparelho real nem no Safari do iPhone.

## Validação pelo coordenador

Acompanhar, no computador, uma coleta feita por outra pessoa no celular (plano, Fase 4). O roteiro está em `docs/testes/dispositivos.md`, parte 3. Ele inclui um ponto fora do município, o filtro por município, a coluna de pendências e a visão da equipe de campo.

## Para publicar

1. Aplicar no projeto remoto do Supabase, nesta ordem, as migrações das Fases 1 a 4 (exige confirmação):
   - `20261227190000_fase1_gestao.sql`;
   - `20261227200000_fase2_formulario.sql`;
   - `20261228090000_fase3_coleta.sql`;
   - `20261229090000_fase4_monitoramento.sql`.
2. Seguir os passos 2 a 4 de `docs/fase-1.md`: variáveis na Vercel, ajustes do Auth, municípios e primeiro administrador.
3. A Fase 4 não exige nenhuma variável nova. O mapa usa o arquivo `frontend/public/geo/municipios-ce.json`, já publicado, e as imagens do OpenStreetMap, sem chave.
4. Abrir o *pull request*, validar as telas na prévia e juntar em `main`.
