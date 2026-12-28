# ADR 0009 — Monitoramento: indicadores no banco, sinais de qualidade únicos, consulta periódica e mapa agrupado

- **Situação:** aceita na Fase 4 (28/12/2026); sujeita à validação do coordenador (decisões D43 a D48)
- **Contexto:** a Fase 4 entrega o painel de monitoramento da seção 6.4 do plano. Os números precisam conferir com um cálculo independente. Um ponto fora do município informado precisa ser sinalizado. Um envio novo precisa aparecer em até 30 segundos, e o mapa precisa continuar fluido com 500 pontos num celular intermediário. O público é pequeno, cerca de 10 pessoas na coordenação (plano, seção 6.4), e a coleta chega aos milhares de formulários por pesquisa.
- **Decisões:**
  1. **Indicadores calculados no banco, a cada consulta.** O progresso geral, o progresso por município, o resumo por pessoa e a evolução diária saem de consultas SQL diretas sobre `submissao`. Não há tabela de resumo para manter em dia. Com milhares de linhas e o índice `(pesquisa_id, coletor_id)`, cada consulta leva poucos milissegundos. "Recebido" é o formulário gravado no servidor: a retificação não conta de novo. O percentual é recebidos ÷ meta × 100, com uma casa decimal e sem teto: a meta pode ser ultrapassada. O geral é a soma dos recebidos sobre a soma das metas. Os dias da evolução são contados no fuso de Fortaleza, e os dias sem envio aparecem com zero.
  2. **Sinais de qualidade escritos uma só vez** (padrão Especificação; EVANS, 2003). Cada sinal é uma condição SQL com nome, em `backend/app/monitoramento.py`. As mesmas condições contam os sinais no painel, marcam os pontos do mapa e as linhas da lista de formulários recebidos. São cinco:
     - **sem localização**;
     - **ponto fora do município informado**: o ponto está a mais de 250 m do polígono do município, ou a mais do que a precisão declarada pelo GPS, o que for maior. A verificação usa `ST_DWithin` sobre `geography` (POSTGIS, 2026). A tolerância existe porque a malha do IBGE usada é a de qualidade intermediária (IBGE, 2026): perto da divisa, um ponto correto pode cair do lado errado;
     - **precisão do GPS acima de 100 m**;
     - **retificado**;
     - **hora do aparelho divergente**: o relógio do aparelho difere do servidor em mais de 10 minutos. O lote de sincronização passa a levar a hora do aparelho, e o servidor guarda a diferença em `desvio_relogio_s`. O sinal também acende quando o formulário diz ter sido finalizado mais de 10 minutos depois de recebido.
  3. **Pendências informadas pelo aparelho.** Depois de cada sincronização, o aplicativo envia `POST /coleta/aparelho/pendencias` com quantos formulários e relatórios de cada pesquisa ainda esperam envio. O servidor substitui o que o aparelho tinha informado antes e ignora as pesquisas de que a pessoa não é membro. O painel mostra a soma dos aparelhos não revogados e a hora da informação: o número vale para aquele momento, não para agora.
  4. **Cada pessoa vê o que lhe cabe.** Coordenação e pesquisadores veem a pesquisa inteira. A equipe de campo vê só o próprio progresso: os próprios formulários, os próprios pontos e a própria linha na tabela de pessoas. O filtro fica num só lugar, o `Recorte`, que toda consulta recebe.
  5. **Consulta periódica de 30 segundos, só com a aba visível.** O painel consulta a API a cada 30 segundos. Com a aba escondida, para; ao voltar, consulta na hora e retoma o intervalo. Para cerca de 10 pessoas, isso dispensa conexões permanentes e cumpre o "tempo real" da especificação com atraso máximo de meio minuto (plano, seção 6.4). Uma consulta lenta nunca se sobrepõe à seguinte. Ao trocar de município com uma consulta em voo, a resposta antiga é descartada.
  6. **Mapa com Leaflet e imagens do OpenStreetMap, dentro da política de uso.** O mapa de fundo vem de `tile.openstreetmap.org`, com a atribuição visível no canto inferior direito, como exige a política da OSMF (OPENSTREETMAP FOUNDATION, 2026). A política também pede um `Referer` correto, o respeito ao cache e nenhum download antecipado ou para uso sem internet. O navegador já envia o `Referer` e respeita o cache, e o painel só pede as imagens da área vista. Os testes automatizados não baixam imagens: trocam cada uma por um quadrado vazio. Os contornos dos municípios vêm do próprio arquivo da plataforma, da malha do IBGE, e não dependem do OpenStreetMap.
  7. **Pontos agrupados e desenhados num só canvas.** Os pontos próximos se juntam num agrupamento com o número de formulários, calculado pelo supercluster (MAPBOX, 2026). O raio de agrupamento é de 56 px (o padrão da biblioteca é 40), para que cada agrupamento seja um alvo de toque confortável. Os agrupamentos param no nível de aproximação 15. Os pontos soltos são desenhados num único elemento `canvas`, com área de toque de 24 px de diâmetro em volta de cada um (o mínimo do nível AA das WCAG 2.2; W3C, 2023). Só os agrupamentos e os pontos com sinal são elementos da página: botões focáveis com o nome completo para leitores de tela (por exemplo, "12 formulários agrupados, 1 com sinal de qualidade"). O agrupamento que contém formulários com sinal ganha um selo "!".
  8. **Cores validadas e nunca sozinhas.** Os municípios são coloridos por cinco faixas do percentual da meta, numa escala de um só tom (azul), do claro ao escuro. A escala foi conferida por script quanto à luminosidade crescente e ao contraste com o fundo branco. O município sem envio fica só com o contorno tracejado. O sinal de qualidade usa a cor de estado laranja, sempre com o símbolo e o nome do sinal. O "!" é escrito em quase-preto sobre o laranja (7,1:1), porque o branco daria 2,5:1, abaixo do mínimo das WCAG 2.2 (W3C, 2023). A legenda fica sob o mapa, e a tabela por município é a alternativa ao mapa. A evolução diária tem a tabela "Ver em tabela".
  9. **Fluidez medida, não estimada.** O teste de ponta a ponta abre o mapa com 500 pontos num Pixel 7 emulado, com a CPU 4 vezes mais lenta. É a redução que o Lighthouse usa para emular um celular intermediário (GOOGLE, 2026a). O teste aproxima, arrasta e afasta o mapa e mede as tarefas longas da linha principal (mais de 50 ms; W3C, 2026). O critério é que a maior delas fique abaixo de 200 ms. O modelo RAIL pede que a resposta a um gesto se complete em até 100 ms (GOOGLE, 2026b), num aparelho sem redução. O resultado de cada execução fica registrado no relatório do teste.
- **Padrões de projeto** (preferência do coordenador, D33). Cada um foi escolhido pelo problema que resolve:

| Padrão | Onde | Problema evitado |
|---|---|---|
| Especificação (EVANS, 2003) | `SINAIS` em `backend/app/monitoramento.py` | Painel, mapa e lista de envios divergindo sobre o que é um ponto "fora do município" |
| Objeto de parâmetro (FOWLER, 2018) | `Recorte` | Uma consulta esquecer o filtro "só o próprio progresso" da equipe de campo |
| Observador (GAMMA et al., 1994) | `agendarConsultas` em `frontend/lib/atualizacao.ts` | Consultas com a aba escondida; painel desatualizado ao voltar à aba |
| Voo único (*single flight*; GO AUTHORS, 2026) | `ConsultaUnica` | Consultas sobrepostas, e a resposta antiga (de outro município) sobrescrevendo a nova |
| Adaptador (GAMMA et al., 1994) | `Agrupador` em `frontend/components/web/monitoramento/Mapa.tsx` | O componente do mapa preso à interface do supercluster |

O voo único resolveu um defeito encontrado nesta fase. Ao trocar de município com uma consulta em voo, a consulta antiga, quando terminava, apagava a marca de "em voo" da nova. A consulta seguinte, então, podia sair em paralelo. Agora só a consulta atual se desmarca, e há teste unitário para isso.

- **Consequências:**
  - As imagens do OpenStreetMap são oferecidas sem garantia de disponibilidade e podem ser bloqueadas sem aviso (OPENSTREETMAP FOUNDATION, 2026). Se isso acontecer, o mapa continua com os contornos dos municípios e os pontos, só sem o fundo. A troca por outro fornecedor de imagens se resume a um endereço e a uma atribuição (constantes `OSM` e `ATRIBUICAO`). O uso do OpenStreetMap no aplicativo de coleta, sem internet, continua vetado pela mesma política.
  - Consultas diretas, sem tabela de resumo, servem ao volume previsto. Se uma pesquisa passar de dezenas de milhares de formulários, o mapa recebe no máximo 20 mil pontos (`LIMITE_PONTOS`), e uma visão materializada pode substituir as contagens sem mudar a interface.
  - A tolerância de 250 m não acusa um ponto até 250 m além da divisa. É o preço de não sinalizar pontos corretos por causa da simplificação da malha.
  - O desvio do relógio só é conhecido para os formulários enviados a partir desta fase. Os anteriores dependem apenas da comparação entre finalização e recebimento.
  - A medição de tarefas longas usa a Long Tasks API. O W3C a publicou como *Discontinued Draft* em 20 out. 2026 (W3C, 2026), mas o Chromium a implementa, e o teste só a usa para medir.

## Referências

EVANS, E. **Domain-driven design**: tackling complexity in the heart of software. Boston: Addison-Wesley, 2003.

FOWLER, M. **Refactoring**: improving the design of existing code. 2. ed. Boston: Addison-Wesley, 2018.

GAMMA, E. et al. **Design patterns**: elements of reusable object-oriented software. Reading: Addison-Wesley, 1994.

GO AUTHORS. **Package singleflight**. 2026. Disponível em: <https://pkg.go.dev/golang.org/x/sync/singleflight>. Acesso em: 27 dez. 2026.

GOOGLE. **Lighthouse**: network and CPU throttling. GitHub, 2026a. Disponível em: <https://github.com/GoogleChrome/lighthouse/blob/main/docs/throttling.md>. Acesso em: 28 dez. 2026.

GOOGLE. **Measure performance with the RAIL model**. web.dev, 2026b. Disponível em: <https://web.dev/articles/rail>. Acesso em: 28 dez. 2026.

IBGE. **API de malhas geográficas**: versão 4. Rio de Janeiro: IBGE, 2026. Disponível em: <https://servicodados.ibge.gov.br/api/docs/malhas?versao=4>. Acesso em: 27 dez. 2026.

MAPBOX. **Supercluster**: a very fast geospatial point clustering library for browsers and Node. GitHub, 2026. Disponível em: <https://github.com/mapbox/supercluster>. Acesso em: 28 dez. 2026.

OPENSTREETMAP FOUNDATION. Operations Working Group. **Tile usage policy**. 2026. Disponível em: <https://operations.osmfoundation.org/policies/tiles/>. Acesso em: 28 dez. 2026.

POSTGIS. **ST_DWithin**. PostGIS documentation, 2026. Disponível em: <https://postgis.net/docs/ST_DWithin.html>. Acesso em: 28 dez. 2026.

W3C. **Web Content Accessibility Guidelines (WCAG) 2.2**. W3C Recommendation, 5 out. 2023. Disponível em: <https://www.w3.org/TR/WCAG22/>. Acesso em: 27 dez. 2026.

W3C. **Long Tasks API**. W3C Discontinued Draft, 20 out. 2026. Disponível em: <https://www.w3.org/TR/longtasks-1/>. Acesso em: 28 dez. 2026.
