# ADR 0010 — Análise: conjunto montado a cada pedido, pseudonimização por HMAC com chave por pesquisa, cálculos reproduzíveis e exportação auditada

- **Situação:** aceita na Fase 5 (28/12/2026); sujeita à validação do coordenador (decisões D49 a D58)
- **Contexto:** a Fase 5 entrega a análise, a pseudonimização, a exportação e os relatórios da seção 6.5 do plano. Os resultados precisam coincidir, com tolerância de 10⁻⁶, com uma execução independente sobre o CSV exportado. O script baixado precisa reproduzir o resultado fora da plataforma. Nenhuma variável sensível pode aparecer em claro numa exportação pseudonimizada, e o mesmo CPF deve gerar o mesmo código dentro de uma pesquisa e códigos diferentes em pesquisas diferentes. A API roda em funções da Vercel, sem estado entre pedidos, e com limite de 4,5 MB por resposta.
- **Decisões:**
  1. **O conjunto de dados é montado a cada pedido** (padrão Repositório; FOWLER, 2002). `backend/app/analise/conjunto.py` lê a revisão mais recente de cada formulário, aplica os filtros (município, pessoa da equipe, período e subgrupo) e devolve três tabelas alinhadas: dados de controle, valores e motivo da ausência. Cada pergunta vira uma variável com papel (escalar, ordinal, nominal, múltipla escolha ou outro). Múltipla escolha vira uma coluna 0/1 por opção. A escala recebe pontos rotulados nas pontas, por exemplo "1 (Discordo totalmente)", e continua numérica mesmo na exportação com rótulos. Uma pergunta que não existia na versão respondida conta como "Não se aplica" (plano, seção 6.2.3). Não há tabela de dados preparados para manter em dia. O limite é de 50 mil formulários por pedido; acima disso, a tela pede um filtro.
  2. **Pseudonimização por HMAC com chave por pesquisa.** O código de uma variável marcada como `hash` são os 16 primeiros caracteres hexadecimais (64 bits) do HMAC-SHA-256 do valor (KRAWCZYK; BELLARE; CANETTI, 1997). A chave da pesquisa é derivada da chave mestra `CHAVE_PSEUDONIMIZACAO` por HKDF-SHA-256, com o identificador da pesquisa no parâmetro de contexto (`info`). A RFC 5869 descreve esse parâmetro como o meio de vincular a chave derivada à aplicação e ao contexto (KRAWCZYK; ERONEN, 2010). Assim, o mesmo CPF gera o mesmo código na pesquisa e outro código em outra pesquisa, e a chave mestra nunca é usada diretamente. Antes do cálculo, o valor é normalizado (NFKC, espaços simples, minúsculas). Um valor só com dígitos e pontuação fica apenas com os dígitos, e "123.456.789-09" e "12345678909" geram o mesmo código. Com 64 bits, a chance de dois valores diferentes colidirem numa pesquisa de 100 mil pessoas fica abaixo de 1 em 10⁹. As outras estratégias são `remover` (a coluna sai) e `generalizar`: números em faixas de 10, pensadas para idade, e datas reduzidas ao ano. Na exportação pseudonimizada, as coordenadas saem, por padrão, substituídas pelo município. As opções são arredondadas (duas casas, cerca de 1 km) ou removidas. As exatas só existem na exportação identificada. O comentário livre do coletor sai da pseudonimizada, porque pode conter um nome. As variáveis com código não entram nas análises: um código não é uma categoria.
  3. **Sessão sem estado no servidor** (D52). A lista de análises e gráficos fica no navegador (`sessionStorage`), e o servidor não guarda nada entre pedidos. O relatório em PDF e o script recebem os pedidos, não os resultados, e o servidor refaz os cálculos. Com isso, o relatório nunca traz um número que o servidor não calculou, e um resultado adulterado no navegador não chega ao PDF. Cada item do relatório leva os próprios filtros, e o conjunto de dados é montado uma só vez por combinação de filtros (memoização). O limite é de 30 itens por relatório.
  4. **Técnicas como estratégias, com os passos fixados** (padrões Estratégia, Registro e Método-modelo; GAMMA et al., 1994). Cada técnica de `backend/app/analise/tecnicas.py` é uma classe com a mesma interface, guardada em `TECNICAS` pelo nome. `Tecnica.executar` fixa os passos: conferir as variáveis, separar os casos válidos, calcular, apresentar e avisar. As contas ficam em `backend/app/analise/calculos.py`, e o script baixado usa essas mesmas funções, escritas por extenso. São elas:
     - resumo descritivo, com intervalo de confiança de 95% da média pela distribuição *t*, e assimetria e curtose pelos estimadores ajustados (JOANES; GILL, 1998);
     - frequências;
     - Shapiro–Wilk (SHAPIRO; WILK, 1965);
     - qui-quadrado de independência, sem a correção de Yates, com V de Cramér (CRAMÉR, 1946) e, em tabelas 2 × 2, o teste exato de Fisher. Um aviso aparece quando mais de 20% das células têm frequência esperada abaixo de 5 (COCHRAN, 1954). O padrão do SciPy aplicaria a correção de continuidade de Yates quando há um só grau de liberdade (SCIPY DEVELOPERS, 2026). Desligá-la deixa o resultado igual ao qui-quadrado de Pearson de qualquer outra ferramenta, e o teste de Fisher cobre as tabelas 2 × 2 pequenas;
     - correlação de Pearson, Spearman ou Kendall (tau-b), em par ou em matriz;
     - *t* de Welch (WELCH, 1947), com o *d* de Cohen (COHEN, 1988);
     - Mann–Whitney (MANN; WHITNEY, 1947), com a correlação bisserial de postos r = 2U/(n₁n₂) − 1 (TOMCZAK; TOMCZAK, 2014);
     - ANOVA de um fator, com η² e o teste de Levene centrado na mediana;
     - Kruskal–Wallis (KRUSKAL; WALLIS, 1952), com ε² = H(n + 1)/(n² − 1) (TOMCZAK; TOMCZAK, 2014);
     - alfa de Cronbach (CRONBACH, 1951).

     Quando nenhum valor se repete, não há moda. A tela diz isso, em vez de apontar um dos valores empatados.
  5. **O mesmo número na tela, no PDF e no script.** A tela arredonda como `Number.prototype.toFixed`: sobre o valor binário exato, com empate para longe do zero. O Python, por padrão, arredonda o empate para o par. Por isso, o relatório usa `Decimal` com `ROUND_HALF_UP` sobre o mesmo valor binário. Os 23 casos de `compartilhado/casos-numeros.json` são conferidos pelos dois lados: percentual com uma casa, valor-*p* com três casas ou "< 0,001", e notação científica acima de 10¹⁶.
  6. **Gráficos no servidor, sem pyplot.** São gerados com Matplotlib, em SVG para a tela e em PNG para o relatório, sempre com a tabela de dados. A documentação do Matplotlib recomenda não usar o pyplot num servidor web, porque ele guarda referências às figuras abertas e vaza memória quando elas não são fechadas; o caminho indicado é o construtor `Figure` (MATPLOTLIB DEVELOPMENT TEAM, 2026). Uma trava (`threading.RLock`) protege o estado global restante, como o registro de fontes e os `rcParams`. A fonte é a Montserrat, com a DejaVu Sans de reserva para as letras gregas (α, ε, η, ρ, τ) que a Montserrat não tem; o PDF usa a mesma reserva. As cores seguem a paleta categórica validada por script quanto à distinção para daltônicos. O gráfico de setores tem no máximo seis fatias; acima disso, as cinco maiores ficam e o resto vira "Outras", em cinza. As escalas Likert usam barras divergentes de dois tons, interpolados no espaço OKLab (OTTOSSON, 2020), com o ponto neutro em cinza. Em toda imagem, o texto alternativo descreve o gráfico, e a tabela fica logo abaixo.
  7. **Exportação com dicionário e metadados, e sempre auditada** (D56). Cada formato é uma estratégia (`Csv`, `Tsv`, `Xlsx`), e a montagem do conteúdo (dados, dicionário, metadados e mídias) é a mesma para todos:
     - O CSV, pensado para o Excel em português, usa ponto e vírgula, vírgula decimal, UTF-8 com marca de ordem de bytes e fim de linha CRLF. Os campos seguem a RFC 4180 (SHAFRANOVICH, 2005).
     - O TSV usa tabulação e ponto decimal.
     - CSV e TSV saem num ZIP com quatro tabelas; o XLSX sai com quatro planilhas.
     - Os números saem com todos os dígitos.
     - Toda exportação, pseudonimizada ou identificada, entra na auditoria com o formato, as opções, o número de formulários e os filtros.
     - A exportação identificada é só da coordenação.
     - A resposta tem limite de 4 MB (`LIMITE_BYTES`), abaixo do teto da Vercel.
  8. **Texto nunca vira fórmula.** A OWASP lista os caracteres que fazem uma planilha tratar a célula como fórmula: `=`, `+`, `-`, `@`, tabulação, retorno, quebra de linha e as variantes de largura dupla. Ela também registra que o apóstrofo e as aspas podem se perder quando o Excel salva e reabre o arquivo. A forma que ela dá como confiável no Excel é uma tabulação no início, dentro do campo entre aspas (OWASP, 2026). Os arquivos de texto fazem isso. A tabulação fica no dado, e quem ler o texto no pandas ou no R a encontra. Os números, inclusive os códigos negativos de ausência, não são alterados. No XLSX, todo texto é gravado como texto: `strings_to_formulas`, `strings_to_urls` e `strings_to_numbers` ficam desligados, embora os dois primeiros venham ligados no XlsxWriter (MCNAMARA, 2026).
  9. **Script sem execução de dados.** O script baixado começa com comentários (título, data e pesquisa) e só depois traz o código. Os textos vindos da pesquisa entram em linhas de comentário, com as quebras de linha removidas, nunca como texto de uma *docstring* ou de uma variável. Um nome de pesquisa com `"""` ou com uma quebra de linha não vira código. O script roda com Python, pandas e SciPy sobre o CSV exportado, sem acesso à plataforma.
  10. **Mídias por link à página do formulário** (D57, a confirmar). A planilha "Mídias" lista os arquivos dos formulários exportados, com o link da página do formulário na plataforma. O plano previa "vínculos de acesso temporário" (seção 6.5.5). Um link assinado no arquivo, porém, abriria a foto para qualquer pessoa que recebesse a planilha enquanto valesse. A página exige entrar na plataforma e ter acesso à pesquisa, e de lá a foto abre com o link temporário que já existe (`GET /pesquisas/{id}/midias/{midia}`).
  11. **Códigos de valores ausentes por pesquisa** (D58, conclui a D32). A coordenação ajusta os códigos de "Não se aplica" e de "Sem resposta", para números e para textos, mesmo depois de encerrada a coleta: eles só valem na exportação. O servidor recusa um código numérico que possa ser uma resposta válida, isto é, igual ao valor de uma opção ou dentro do mínimo e do máximo de alguma pergunta. A mudança entra na auditoria.
- **Padrões de projeto** (preferência do coordenador, D33). Cada um foi escolhido pelo problema que resolve:

| Padrão | Onde | Problema evitado |
|---|---|---|
| Repositório (FOWLER, 2002) | `backend/app/analise/conjunto.py` | Cada rota montando o conjunto de dados à sua maneira, com tratamento de ausentes ou de dados sensíveis diferente |
| Estratégia e Registro (GAMMA et al., 1994) | `TECNICAS`, `GRAFICOS`, `FORMATOS`, `tratamentos` em `backend/app/dominio/pseudonimo.py` | Condicionais espalhadas pela API, pelo relatório e pelo script para escolher a técnica, o gráfico, o formato ou o tratamento |
| Método-modelo (GAMMA et al., 1994) | `Tecnica.executar`; `DocumentoPdf` em `backend/app/dominio/pdf_base.py` | Uma técnica esquecer de separar os casos válidos ou de dar os avisos; o questionário e o relatório em PDF com cabeçalhos e rodapés diferentes |
| Fachada (GAMMA et al., 1994) | `backend/app/api/analise.py` | A tela precisando conhecer o conjunto, as técnicas, os gráficos e a auditoria |
| Memoização por filtros | `POST /relatorios` | Um relatório de 30 itens com os mesmos filtros montando o conjunto 30 vezes |
| Exclusão mútua (trava) | `TRAVA` em `backend/app/analise/graficos.py` | Duas requisições simultâneas alterando o estado global do Matplotlib |
| Carga tardia (*lazy load*; FOWLER, 2002) | `backend/app/api/analise.py`, com os tipos leves em `backend/app/analise/tipos.py`; PDF do questionário em `backend/app/api/formularios.py` | A partida a frio de todas as rotas, inclusive a sincronização, pagando pandas, SciPy, Matplotlib e fpdf (ADR 0004) |

- **Consequências:**
  - A chave mestra é o ponto mais sensível da fase. Quem a tiver, junto com uma exportação, pode testar os CPFs possíveis e desfazer os códigos. Ela fica só na variável de ambiente do servidor, nunca no repositório nem no banco. Se for trocada, os códigos mudam e deixam de casar com as exportações antigas. Enquanto a chave existir, o dado é pseudonimizado, não anonimizado (BRASIL, 2018, art. 12 e art. 13, § 4º).
  - Faixas, ano e município reduzem, mas não eliminam, o risco de reidentificação por combinação de características (plano, seção 6.5.4). Cabe à coordenação decidir o que marcar como sensível.
  - A primeira análise de um processo novo paga a carga das bibliotecas científicas (cerca de 2,5 s nesta máquina, com o disco em cache). As demais rotas não a pagam: um teste confere, num processo novo, que `import main` não carrega numpy, pandas, SciPy, Matplotlib, XlsxWriter nem fpdf. Na máquina de desenvolvimento, a importação da API caiu de 3,7 s para 1,5 s.
  - Montar o conjunto a cada pedido custa uma leitura completa da pesquisa por análise. Para milhares de formulários, isso leva frações de segundo. Acima de 50 mil, a tela pede um filtro. Se for preciso, uma visão materializada pode entrar sem mudar a interface.
  - A tabulação de proteção aparece no texto lido por outros programas. É o preço de proteger quem abre o CSV no Excel. A OWASP registra que não há uma forma única segura para toda planilha e todo programa (OWASP, 2026). Quem não quiser a tabulação pode usar o XLSX.
  - A sessão de análise vive na aba do navegador: fechar a aba apaga a lista. É o mesmo comportamento de uma calculadora, e o relatório em PDF é o registro que fica.
  - O R não está instalado na máquina de desenvolvimento nem na CI. A execução independente usa o SciPy chamado diretamente sobre o CSV, lido pelo pandas e pelo módulo `csv` da biblioteca padrão. A conferência com outra ferramenta estatística fica para a validação do coordenador.

## Referências

BRASIL. Lei nº 13.709, de 14 de agosto de 2018. Lei Geral de Proteção de Dados Pessoais (LGPD). **Diário Oficial da União**: Brasília, DF, 15 ago. 2018. Disponível em: <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm>. Acesso em: 26 dez. 2026.

COCHRAN, W. G. Some methods for strengthening the common χ² tests. **Biometrics**, v. 10, n. 4, p. 417-451, 1954. DOI: 10.2307/3001616.

COHEN, J. **Statistical power analysis for the behavioral sciences**. 2. ed. Hillsdale: Lawrence Erlbaum, 1988.

CRAMÉR, H. **Mathematical methods of statistics**. Princeton: Princeton University Press, 1946.

CRONBACH, L. J. Coefficient alpha and the internal structure of tests. **Psychometrika**, v. 16, n. 3, p. 297-334, 1951. DOI: 10.1007/BF02310555.

FOWLER, M. **Patterns of enterprise application architecture**. Boston: Addison-Wesley, 2002.

GAMMA, E. et al. **Design patterns**: elements of reusable object-oriented software. Reading: Addison-Wesley, 1994.

JOANES, D. N.; GILL, C. A. Comparing measures of sample skewness and kurtosis. **Journal of the Royal Statistical Society: Series D (The Statistician)**, v. 47, n. 1, p. 183-189, 1998. DOI: 10.1111/1467-9884.00122.

KRAWCZYK, H.; BELLARE, M.; CANETTI, R. **HMAC**: keyed-hashing for message authentication. RFC 2104. [S. l.]: IETF, fev. 1997. Disponível em: <https://www.rfc-editor.org/rfc/rfc2104>. Acesso em: 28 dez. 2026.

KRAWCZYK, H.; ERONEN, P. **HMAC-based Extract-and-Expand Key Derivation Function (HKDF)**. RFC 5869. [S. l.]: IETF, maio 2010. Disponível em: <https://www.rfc-editor.org/rfc/rfc5869>. Acesso em: 28 dez. 2026.

KRUSKAL, W. H.; WALLIS, W. A. Use of ranks in one-criterion variance analysis. **Journal of the American Statistical Association**, v. 47, n. 260, p. 583-621, 1952. DOI: 10.1080/01621459.1952.10483441.

MANN, H. B.; WHITNEY, D. R. On a test of whether one of two random variables is stochastically larger than the other. **The Annals of Mathematical Statistics**, v. 18, n. 1, p. 50-60, 1947. DOI: 10.1214/aoms/1177730491.

MATPLOTLIB DEVELOPMENT TEAM. **Embed in a web application server (Flask)**. Matplotlib 3.11.2 documentation, 2026. Disponível em: <https://matplotlib.org/stable/gallery/user_interfaces/web_application_server_sgskip.html>. Acesso em: 28 dez. 2026.

MCNAMARA, J. **The Workbook class**. XlsxWriter documentation, 2026. Disponível em: <https://xlsxwriter.readthedocs.io/workbook.html>. Acesso em: 28 dez. 2026.

OTTOSSON, B. **A perceptual color space for image processing**. 2020. Disponível em: <https://bottosson.github.io/posts/oklab/>. Acesso em: 28 dez. 2026.

OWASP. **CSV injection**. OWASP Foundation, 2026. Disponível em: <https://owasp.org/www-community/attacks/CSV_Injection>. Acesso em: 28 dez. 2026.

SCIPY DEVELOPERS. **scipy.stats.chi2_contingency**. SciPy 1.18.1 API reference, 2026. Documentação do pacote instalado, consultada em: 28 dez. 2026. Disponível em: <https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.chi2_contingency.html>.

SHAFRANOVICH, Y. **Common format and MIME type for Comma-Separated Values (CSV) files**. RFC 4180. [S. l.]: IETF, out. 2005. Disponível em: <https://www.rfc-editor.org/rfc/rfc4180>. Acesso em: 28 dez. 2026.

SHAPIRO, S. S.; WILK, M. B. An analysis of variance test for normality (complete samples). **Biometrika**, v. 52, n. 3-4, p. 591-611, 1965. DOI: 10.1093/biomet/52.3-4.591.

TOMCZAK, M.; TOMCZAK, E. The need to report effect size estimates revisited: an overview of some recommended measures of effect size. **Trends in Sport Sciences**, v. 1, n. 21, p. 19-25, 2014.

WELCH, B. L. The generalization of "Student's" problem when several different population variances are involved. **Biometrika**, v. 34, n. 1-2, p. 28-35, 1947. DOI: 10.1093/biomet/34.1-2.28.
