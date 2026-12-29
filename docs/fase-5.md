# Relatório da Fase 5 — Análise, pseudonimização, exportação e relatórios

**Data:** 28/12/2026 · **Situação:** concluída e testada no ambiente local; **ainda não publicada** (a publicação junta as Fases 1 a 5; ver "Para publicar")

## Entregas

| # | Entrega (plano, Fase 5) | Situação |
|---|---|---|
| 1 | Montagem do conjunto de dados: revisão mais recente, rótulos, valores ausentes | Concluída. Usa a revisão mais recente de cada formulário. Separa "Não se aplica" de "Sem resposta", inclusive para a pergunta que não existia na versão respondida. Múltipla escolha vira uma coluna 0/1 por opção |
| 2 | Seleção de variáveis e filtros | Concluída: município, pessoa da equipe, período (de/até) e subgrupo (valor de outra pergunta). Cada resultado guarda os próprios filtros e mostra quantos formulários entraram |
| 3 | Estatística descritiva | Concluída: casos válidos, ausentes por tipo, média, mediana, moda, desvio padrão, variância, mínimo, máximo, quartis, amplitude interquartil, assimetria, curtose e intervalo de 95% da média; frequências absolutas, relativas e acumuladas |
| 4 | Associação e testes (seção 6.5.2) | Concluída: qui-quadrado com V de Cramér e Fisher em 2 × 2; Pearson, Spearman e Kendall, também em matriz; *t* de Welch; Mann–Whitney; ANOVA; Kruskal–Wallis; Shapiro–Wilk; alfa de Cronbach. Cada resultado traz o método, os casos válidos, a estatística, o valor-*p*, o tamanho de efeito e avisos sobre os pressupostos |
| 5 | Gráficos | Concluída: barras, setores, histograma, caixa, dispersão, linha (por dia) e itens de escala (barras empilhadas). Gerados no servidor, em SVG na tela e em PNG no relatório, sempre com a tabela de dados e o texto alternativo |
| 6 | "Ver script" | Concluída: script Python curto com os parâmetros escolhidos; baixado, roda sobre o CSV exportado e dá o mesmo resultado |
| 7 | Pseudonimização por HMAC, remoção e generalização | Concluída: código HMAC-SHA-256 com chave própria da pesquisa; remoção; faixas de 10 e ano; coordenadas trocadas pelo município, arredondadas ou removidas; comentário da coleta fora da pseudonimizada |
| 8 | Exportação em CSV, TSV e XLSX com dicionário | Concluída: CSV para o Excel em português, TSV e XLSX, com dicionário de variáveis, metadados (versões, filtros, tratamento, data e autor) e a lista de mídias; códigos ou rótulos |
| 9 | Relatório em PDF | Concluída: cabeçalho com a identidade visual, descrição da pesquisa, método e filtros de cada item, tabelas e gráficos, data de geração e número de páginas |
| 10 | Auditoria das exportações identificadas | Concluída: a identificada é só da coordenação. Toda exportação, inclusive a pseudonimizada, entra na auditoria com o formato, as opções, o número de formulários e os filtros |

A tela **Analisar** fica em `/pesquisas/{id}/analise`, e **Exportar dados** em `/pesquisas/{id}/exportar`. As duas abrem pelo cartão **Análise e exportação** da pesquisa, visível para a coordenação e para os pesquisadores depois que o formulário é publicado. A lista de resultados sobrevive a recarregar a página e se perde ao fechar a aba. O relatório em PDF guarda o que importa.

A coordenação também ajusta, em **Exportar dados**, os **códigos de valores ausentes** da pesquisa (padrão: `-7` e `-9` para números; `NSA` e vazio para textos). Isso conclui a D32.

## Critérios de aceite

| Critério | Situação no ambiente local |
|---|---|
| Os resultados de todas as técnicas coincidem, com tolerância de 10⁻⁶, com uma execução independente em Python ou em R sobre o CSV exportado | Atendido em Python. O teste lê o CSV exportado com o pandas e chama o SciPy diretamente, sem o código da plataforma. Confere as 10 técnicas, com os três métodos de correlação, e os tamanhos de efeito (V de Cramér, *d* de Cohen, correlação bisserial de postos, η² e ε²), com tolerância de 10⁻⁶. O teste de ponta a ponta confere, na tela, o resumo da renda contra o módulo `statistics` da biblioteca padrão. **O R não está instalado** na máquina nem na CI; a conferência com outra ferramenta fica para a validação do coordenador |
| O script baixado reproduz o resultado fora da plataforma | Atendido: em 11 casos, um para cada técnica e variação, o script roda num processo Python isolado (`-I`) sobre o CSV exportado e imprime o mesmo resultado da API. Um nome de pesquisa com `"""` e quebra de linha não vira código |
| Nenhuma variável marcada como sensível aparece em claro nas exportações pseudonimizadas (teste automatizado) | Atendido. O teste procura cada CPF (com e sem pontuação), nome, data de nascimento e o comentário sigiloso no texto de todos os arquivos (dados, dicionário, metadados e mídias), em CSV, TSV e XLSX, e não encontra nenhum. Também confere que idade e nascimento saem em faixas e anos, que o CPF vira um código de 16 caracteres, que a foto do documento (removida) não entra na lista de mídias e que as coordenadas exatas são recusadas fora da identificada |
| O mesmo CPF gera o mesmo código dentro de uma pesquisa e códigos diferentes em pesquisas diferentes | Atendido. Também confere o código contra um cálculo HMAC/HKDF independente, feito no teste |
| O CSV abre corretamente no Excel em português (acentos e separador), no pandas e no R | Atendido no pandas e no módulo `csv`: UTF-8 com marca de ordem de bytes, ponto e vírgula, vírgula decimal e CRLF, o formato que o Excel em português abre direto e que o R lê com `read.csv2`. **A abertura no Excel e no R fica a cargo do coordenador** (`docs/testes/dispositivos.md`, parte 4) |
| Um pesquisador membro não consegue fazer exportação identificada | Atendido: a API responde 403, a tela não mostra a opção, e o teste de permissões rota a rota cobre as oito rotas novas para cada papel |

Totais: 325 testes de unidade, 711 da API (Supabase local, com Storage) e 48 de ponta a ponta: 16 da Fase 0, 10 da coleta, 11 da gestão, 5 do monitoramento e 6 da análise.

## Decisões tomadas durante a execução

**D49 a D58 (a confirmar)**:

- quem analisa e exporta;
- formato do código e chave por pesquisa;
- generalização, coordenadas e comentário;
- sessão de análise sem estado no servidor;
- conjunto de dados;
- técnicas (qui-quadrado sem a correção de Yates);
- números e gráficos;
- exportação e auditoria, com a proteção contra fórmulas;
- mídias por link à página do formulário, e não por link temporário do arquivo, um desvio da seção 6.5.5;
- códigos de valores ausentes.

O texto completo está na seção 2.2 do plano e no ADR 0010. Os padrões de projeto usados estão na tabela do ADR 0010:

- Repositório;
- Estratégia e Registro;
- Método-modelo;
- Fachada;
- memoização por filtros;
- exclusão mútua.

## Defeitos encontrados e corrigidos

- **Script vulnerável ao nome da pesquisa.** O cabeçalho do script era uma *docstring* com o nome da pesquisa. Um nome com `"""` fecharia o texto, e o resto viraria código Python no computador de quem rodasse o script. Agora o cabeçalho é feito de linhas de comentário, sem quebras, e há teste com um nome malicioso.
- **Proteção contra fórmulas pouco confiável no Excel.** O CSV punha um apóstrofo na frente de textos como `=HIPERLINK(...)`. A OWASP registra que o Excel perde o apóstrofo ao salvar e reabrir o arquivo. Agora vai uma tabulação dentro do campo entre aspas, a forma que ela dá como confiável. A lista de caracteres também passou a incluir a quebra de linha e as variantes de largura dupla (`＝`, `＋`, `－`, `＠`). Há testes para CSV, TSV e XLSX.
- **Relatório com os filtros errados.** O relatório usava os filtros escolhidos na hora de gerar o PDF, não os de cada resultado. Agora cada item leva os próprios filtros, e o PDF informa, item a item, quantos formulários entraram.
- **Arredondamento diferente na tela e no PDF.** A tela arredonda o empate para longe do zero, e o Python, para o par (por exemplo, 0,125 com duas casas). O PDF passou a arredondar como a tela, e os mesmos 23 casos conferem os dois lados.
- **Códigos tratados como categorias.** O código da pseudonimização aparecia como variável nominal, com uma "frequência" por pessoa. Agora as variáveis com código não entram nas análises.
- **Escalas sem rótulos.** As escalas de 1 a 5 não tinham opções e apareciam só com números. Agora as pontas têm o rótulo do formulário, e a escala continua numérica na exportação com rótulos.
- **"114 valores empatados como moda"** em renda e área, em que nenhum valor se repete. Agora a tela diz "Nenhum valor se repete: não há moda".
- **Letras gregas ausentes no PDF e nos gráficos.** A Montserrat não tem α, ε, η, ρ e τ. A DejaVu Sans foi posta de reserva nos dois.
- **Gráficos e servidor com várias requisições.** O pyplot guarda estado global e vaza memória num servidor. Os gráficos passaram a usar `Figure` diretamente, com uma trava para o estado que restou.
- **Gráficos com ponto decimal e datas em formato técnico.** Os eixos passaram a usar vírgula decimal, contagens inteiras e datas como "28/12".
- **Cinza de "Outras" confundível** com uma cor vizinha no gráfico de setores, para daltônicos. Agora é um cinza claro fora da paleta categórica, conferido por script.
- **Título de gráfico sozinho no fim da página** do PDF. Agora o título só entra se o gráfico couber na mesma página.
- **Chave mestra fraca aceita.** Uma `CHAVE_PSEUDONIMIZACAO` curta, como uma palavra, seria aceita, e quem a adivinhasse poderia refazer os códigos dos CPFs. Agora o serviço recusa chaves com menos de 32 caracteres, e há teste.
- **Bibliotecas científicas na partida de todas as rotas.** A rota de análise importava pandas, SciPy, Matplotlib e XlsxWriter ao iniciar a API, contra a decisão do ADR 0004. Toda partida a frio, inclusive a da sincronização do aplicativo de coleta, passava a pagar cerca de 2,6 s a mais. O PDF do questionário (Fase 2) já trazia o fpdf e o numpy. Agora esses módulos só são carregados na primeira chamada das rotas que os usam (carga tardia). A importação da API caiu de 3,7 s para 1,5 s nesta máquina, e um teste confere, num processo novo, que nenhuma dessas bibliotecas é carregada na partida.
- **Ponto com sinal coberto por um agrupamento** (Fase 4, achado nesta fase). Perto da divisa, o ícone de um agrupamento vizinho podia ficar por cima do ponto com sinal de qualidade, e o toque ia para o agrupamento. No teste de ponta a ponta, o clique no ponto fora do município (em Fortaleza) caía no agrupamento "119 formulários" de Caucaia e Maranguape. Agora os pontos com sinal ficam sempre acima dos agrupamentos.
- **CI da Fase 4 com falha nos testes de ponta a ponta.** O log da execução só abre com autenticação, e a causa não foi confirmada; o defeito acima é a mais provável. No teste "um envio novo aparece em até 30 segundos", o cronômetro começava antes de abrir o Python que faz o envio, e numa máquina lenta esse tempo contava como atraso do painel. Agora o prazo conta a partir do envio gravado. A CI também passou a registrar cada falha como anotação do GitHub, legível sem o log completo.
- **Região de rolagem do script fora do alcance do teclado** (achado da verificação automática de acessibilidade). O bloco do script passou a ser uma região focável com nome.

## Limitações conhecidas

- **R e Excel não testados automaticamente.** A conferência independente usa Python (SciPy, pandas e o módulo `csv`). Abrir o CSV no Excel em português e refazer as contas no R ou noutra ferramenta fica para a validação do coordenador.
- **Tabulação de proteção no texto.** Um texto que comece com `=`, `+`, `-` ou `@` chega ao pandas ou ao R com uma tabulação na frente. Quem não a quiser pode usar o XLSX, em que todo texto é gravado como texto.
- **Links das mídias** levam à página do formulário na plataforma e exigem entrar. Não há download em lote (fora da v1, plano, seção 6.5.5).
- **Pseudonimização não é anonimização.** Enquanto a chave existir, os códigos podem ser refeitos por quem tiver a chave. Faixas, ano e município reduzem, mas não eliminam, a reidentificação por combinação de características.
- **Limites:** até 50 mil formulários por análise ou exportação (acima disso, a tela pede um filtro), arquivos de até 4 MB (acima disso, a tela pede um filtro) e até 30 itens por relatório.
- **Sessão de análise:** vive na aba do navegador. Fechar a aba apaga a lista, mas não o PDF já gerado.
- **Tabelas longas no PDF:** mostram até 60 linhas. O resto fica na tela e na exportação.

## Validação pelo coordenador

Conferir as análises de um conjunto fictício com uma ferramenta estatística de sua preferência (plano, Fase 5). O roteiro está em `docs/testes/dispositivos.md`, parte 4. Ele inclui o script baixado, o CSV no Excel, o relatório impresso em A4 e as permissões de pesquisador e de equipe de campo. Para o qui-quadrado, a ferramenta deve rodar **sem** a correção de Yates (D54).

## Para publicar

1. Aplicar no projeto remoto do Supabase, nesta ordem, as migrações das Fases 1 a 5 (exige confirmação):
   - `20261227190000_fase1_gestao.sql`;
   - `20261227200000_fase2_formulario.sql`;
   - `20261228090000_fase3_coleta.sql`;
   - `20261229090000_fase4_monitoramento.sql`;
   - `20261230090000_fase5_analise.sql`.
2. Seguir os passos 2 a 4 de `docs/fase-1.md`: variáveis na Vercel, ajustes do Auth, municípios e primeiro administrador.
3. **Variável nova:** criar na Vercel `CHAVE_PSEUDONIMIZACAO`, com 32 bytes aleatórios, como faz `scripts/preparar_local.py`. Um modo de gerá-la é `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Com menos de 32 caracteres, a análise e a exportação recusam o pedido, como se a variável faltasse. Guarde uma cópia fora do repositório e do chat, por exemplo num cofre de senhas. Trocar a chave muda todos os códigos, que deixam de casar com as exportações antigas.
4. Abrir o *pull request*, validar as telas na prévia e juntar em `main`.
