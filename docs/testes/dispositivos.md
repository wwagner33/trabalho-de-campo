# Roteiro de teste nos aparelhos — Fases 0, 3, 4, 5 e 6

**Parte 1 (Fase 0):** confirmar, em aparelhos reais, que o navegador guarda dados, fotos e localização sem internet (plano, Fase 0, entrega 4).
**Parte 2 (Fase 3):** saída de campo simulada com o aplicativo de coleta (plano, Fase 3, validação pelo solicitante).
**Parte 3 (Fase 4):** acompanhar no computador, pelo monitoramento, uma coleta feita por outra pessoa no celular (plano, Fase 4, validação pelo solicitante).
**Parte 4 (Fase 5):** conferir no computador a análise e a exportação com uma ferramenta estatística de sua preferência (plano, Fase 5, validação pelo solicitante).
**Parte 5 (Fase 6):** matriz de aparelhos e navegadores (plano, seção 9.4), com a política de conteúdo (CSP) ligada, e a primeira carga medida num celular de verdade (D62).
**Tempo estimado:** cerca de 15 minutos por aparelho, mais o tempo de reiniciar.
**Aparelhos previstos:** 3 Android (decisão D17). iPhone/iPad ficam para quando houver um disponível.

> Use apenas dados fictícios. Fotos e formulários de teste ficam só no aparelho e podem ser apagados no fim da tela.

# Parte 1 — Prova da Fase 0

## Roteiro rápido

A **tela de teste** fica em `/coleta/teste`: cada cartão, de 1 a 8, confere uma função que a coleta usa no campo. Depois da publicação da Fase 3, o ícone abre o aplicativo de coleta; na primeira tela (criar o PIN ou desbloquear), o link **Teste do aparelho** leva à tela de teste, também sem internet.

**Quem já testou:** abra o aplicativo uma vez com internet para receber a versão nova e refaça só os itens pendentes.

**Com internet**

1. No Chrome, abra <https://trabalho-de-campo-ten.vercel.app/coleta/teste> (enquanto a Fase 3 não for publicada, o endereço é <https://trabalho-de-campo-ten.vercel.app/coleta>).
2. Instale: **⋮ › Instalar aplicativo** (ou **Adicionar à tela inicial**). O ícone **Coleta Terra**, com o logotipo do CCTERRA, vai para a tela inicial **ou para a lista de aplicativos** (deslize a tela inicial para cima).
3. Feche o Chrome. A partir daqui, **abra sempre pelo ícone** (depois da Fase 3, toque em **Teste do aparelho** na primeira tela).
4. No alto da tela, toque em **Proteger o aplicativo** e crie um PIN de 6 números. Aparece "PIN salvo"; depois, ative a digital ou o rosto, ou toque em **Usar só o PIN**.

**Em modo avião**

5. Feche o aplicativo também na lista de recentes e abra-o pelo ícone.
   - Deve aparecer o aviso **"Você está sem internet"**, com as 4 orientações. Toque em **Entendi**.
   - A faixa amarela continua na tela; **Como não perder os dados** reabre o aviso.
6. Toque em **Guardar 100 formulários**.
7. Toque em **Escolher da galeria** e marque **10 fotos de uma vez** (ou tire as fotos na hora).
8. **Ao ar livre**, toque em **Obter localização**. A primeira leitura pode levar alguns minutos.
9. Toque em **Bloquear agora** e desbloqueie com a digital ou o rosto. Depois, faça o mesmo com o PIN.
10. Toque em **Marcar antes de reiniciar** e espere a mensagem **"Marcado em…"**.
    - Desligue e religue o celular, abra pelo ícone, toque em **Entendi** e depois em **Já reiniciei: conferir**.
11. Toque em **Verificar armazenamento**.

**Com internet de novo**

12. Desative o modo avião: o aviso fecha e a faixa some. Ative de novo: o aviso deve reaparecer.
13. Desative o modo avião, toque em **Compartilhar resultado** e envie o texto à coordenação (WhatsApp ou e-mail).

**Esperado:** 8 de 8 concluídos na tela **Teste do aparelho**, além do aviso sem internet funcionando nos passos 5, 10 e 12.

## Itens da tela "Teste do aparelho"

| # | Item | Resultado esperado |
|---|---|---|
| 1 | Instalado na tela inicial | Concluído ao abrir pelo ícone |
| 2 | Abre sem internet | "Aberto sem internet pelo ícone da tela inicial" |
| 3 | Guarda 100 formulários | Concluído, com o tempo gasto |
| 4 | Guarda 10 fotos | Concluído, com o tamanho guardado e as miniaturas |
| 5 | Localização sem internet | Coordenadas e precisão em metros |
| 6 | Desbloqueio sem internet | "Desbloqueado com … sem internet" |
| 7 | Dados após reiniciar | Formulários e fotos continuam guardados |
| 8 | Armazenamento protegido | Concluído, com o espaço em uso |

## Anotações do teste

| Aparelho (marca, modelo, versão do Android) | Itens concluídos | Aviso sem internet ok? | Problemas observados |
|---|---|---|---|
| | / 8 | | |
| | / 8 | | |
| | / 8 | | |

## Observação a longo prazo

Mantenha o aplicativo instalado nos aparelhos durante as Fases 1 a 3 e abra-o de vez em quando. Os dados de teste devem continuar presentes (persistência prolongada, plano, Fase 0, entrega 4).

# Parte 2 — Saída de campo simulada (Fase 3)

**Tempo estimado:** 30 minutos por aparelho. **Pré-requisitos:** Fases 1 a 3 publicadas; a coordenação criou uma pesquisa fictícia em coleta, com formulário publicado (com pelo menos uma pergunta de foto), e incluiu a pessoa na equipe.

**Com internet**

1. Abra o aplicativo pelo ícone **Coleta Terra** (ou, no Chrome, <https://trabalho-de-campo-ten.vercel.app/coleta>, e instale).
2. Crie um PIN de 6 números e, se o aparelho oferecer, ative a digital ou o rosto.
3. Entre com o e-mail e a senha, confira o nome do aparelho e toque em **Habilitar**. A pesquisa aparece na tela inicial.

**Em modo avião**

4. Feche o aplicativo também na lista de recentes e abra-o pelo ícone: aparece o aviso sem internet; toque em **Entendi** e desbloqueie.
5. Toque em **Novo formulário** e preencha 5 formulários, com foto tirada na hora e localização. Em um deles, deixe uma pergunta obrigatória em branco e confira a mensagem.
6. Escreva um **Relatório de campo** curto.
7. Toque em **Cópia de segurança** e em **Salvar cópia de segurança**; guarde o arquivo (Downloads ou Compartilhar).
8. Desligue e religue o celular. Abra pelo ícone, desbloqueie e confira: os 5 formulários e o relatório continuam lá, como "esperando envio".
9. Toque em **Bloquear agora** e desbloqueie com a digital ou o rosto; depois, com o PIN.

**Com internet de novo**

10. Desative o modo avião e abra o aplicativo: o quadro **Envio** mostra o andamento e termina em "Tudo enviado.".
11. Na web, a coordenação confere **Formulários recebidos** (5 formulários, com foto e localização) e **Relatórios de campo**.
12. Na web, importe a cópia do passo 7 em **Importar cópia de segurança**: o resumo deve dizer "0 novos, 5 já recebidos".
13. Retifique um formulário no aparelho (**Formulários › Retificar**, com motivo) e confira o histórico na web.
14. No **Perfil**, na web, desligue o aparelho com **Desligar e apagar os dados**. Abra o aplicativo com internet: ele volta à criação do PIN, sem dados.

## Anotações da Parte 2

| Aparelho (marca, modelo, sistema) | Passos concluídos | Problemas observados |
|---|---|---|
| | / 14 | |
| | / 14 | |
| | / 14 | |

# Parte 3 — Acompanhar a coleta pelo monitoramento (Fase 4)

**Tempo estimado:** 20 minutos. **Pré-requisitos:** Fases 1 a 4 publicadas; duas pessoas: uma no computador, na coordenação da pesquisa, e outra no celular, na equipe de campo, com o aparelho habilitado (Parte 2, passos 1 a 3). Use uma pesquisa fictícia com dois municípios e metas pequenas: o primeiro é aquele onde está a pessoa do celular (meta 5); o segundo, qualquer outro, longe dela (meta 3).

**No computador**

1. Abra a pesquisa e toque em **Monitoramento**. Confira: "0 de 8 formulários da meta", municípios com o contorno tracejado (nenhum envio) e "Atualiza sozinho a cada 30 segundos".

**No celular, com internet**

2. Preencha e envie 2 formulários declarando o primeiro município, com a localização ligada.
3. Preencha e envie 1 formulário declarando o segundo município, sem sair do lugar.

**No computador, sem recarregar a página**

4. Em até 30 segundos, aparece "3 de 8 formulários da meta" (37,5%) e os dois municípios mudam de cor. Na tabela **Por município**: o primeiro com 2 de 5 (40%) e o segundo com 1 de 3 (33,3%).
5. Toque no ponto do mapa: aparecem quem coletou, quando, o município e a situação. Em **Sinais de qualidade**, o formulário do passo 3 aparece como "Ponto fora do município informado", e no mapa ele tem o símbolo "!".
6. Escolha o primeiro município no seletor **Município**: o painel mostra só os números dele.
7. Em **Por pessoa da equipe**, confira a última sincronização e a coluna "Esperando envio no aparelho": "0 formulários", com a hora em que o aparelho informou. O aparelho informa esse número a cada sincronização; ele só passa de 0 quando algo fica para trás, por exemplo uma foto esperando o envio "só a pedido".

**No celular, em modo avião**

8. Preencha 1 formulário sem enviar. Desligue o modo avião só depois do passo 9.
9. No computador, confira que o número de formulários recebidos não mudou. Ao religar a internet no celular, ele sobe para 4 em até 30 segundos.
10. Entre na web com a conta de quem está no celular e abra o **Monitoramento**: aparece "Seu progresso", só com os próprios formulários.

## Anotações da Parte 3

| Computador e celular usados | Passos concluídos | Problemas observados |
|---|---|---|
| | / 10 | |

# Parte 4 — Conferir a análise e a exportação (Fase 5)

**Tempo estimado:** 30 minutos. **Pré-requisitos:** Fases 1 a 5 publicadas; uma pesquisa fictícia com pelo menos 10 formulários enviados (por exemplo, a das Partes 2 e 3), com ao menos uma pergunta de número e duas de escolha única; uma ferramenta estatística de sua preferência (R, jamovi, SPSS, Stata ou outra) e, para o passo 6, o Python com pandas e SciPy. Use apenas dados fictícios.

**Na plataforma, com a conta da coordenação**

1. Abra a pesquisa e toque em **Analisar**. Em **O que você quer ver?**, escolha **Resumo de uma variável numérica** e uma pergunta de número. Toque em **Calcular** e anote a média, o desvio padrão e a mediana.
2. Escolha **Cruzamento de duas variáveis** com duas perguntas de escolha única. Anote o qui-quadrado, o valor-*p* e o V de Cramér.
3. Escolha **Gráfico de barras** com uma pergunta de escolha única e toque em **Gerar gráfico**. Abaixo do gráfico, confira a tabela de dados.
4. No resumo do passo 1, toque em **Ver script** e depois em **Baixar script**.
5. Volte à pesquisa e toque em **Exportar dados**. Escolha **CSV** e, em **Respostas de escolha**, **Códigos**. Toque em **Baixar arquivo**. Abra o `dados.csv` do arquivo ZIP no Excel: os acentos aparecem certos e cada pergunta fica numa coluna.

**Fora da plataforma**

6. Coloque o script e o `dados.csv` na mesma pasta e rode `python <nome do script> dados.csv`. O resultado tem de ser igual ao do passo 1.
7. Na sua ferramenta, abra o `dados.csv` (no R: `read.csv2("dados.csv", fileEncoding = "UTF-8-BOM")`). Trate como ausentes os códigos `-7` (Não se aplica) e `-9` (Sem resposta), ou os que a pesquisa usar (veja o `metadados.csv`). Refaça o resumo do passo 1 e o cruzamento do passo 2: os números têm de coincidir. A plataforma calcula o qui-quadrado **sem** a correção de Yates; no R, use `chisq.test(tabela, correct = FALSE)`.

**De volta à plataforma**

8. Na tela **Analisar**, marque **Incluir no relatório** nos passos 1, 2 e 3 e toque em **Gerar relatório em PDF**. Imprima em A4 e confira se o texto, as tabelas e o gráfico estão legíveis.
9. Entre com a conta de um pesquisador da pesquisa e abra **Exportar dados**: a opção **Exportação identificada** não aparece. Entre com a conta de alguém da equipe de campo: o cartão **Análise e exportação** não aparece.
10. Se a pesquisa tiver uma pergunta marcada como sensível (por exemplo, CPF com código), confira no `dados.csv` que ela traz só códigos de 16 caracteres, nunca o valor digitado.

## Anotações da Parte 4

| Ferramenta usada | Passos concluídos | Diferenças encontradas |
|---|---|---|
| | / 10 | |

# Parte 5 — Matriz de aparelhos e navegadores (Fase 6)

**Tempo estimado:** 20 minutos por aparelho ou navegador. **Pré-requisitos:** Fases 1 a 6 publicadas. Pode ser feita junto com o piloto (`docs/piloto/roteiro.md`).

A Fase 6 ligou uma política de conteúdo (CSP) que bloqueia o que vier de fora da plataforma, do Supabase e do mapa. Os testes automáticos rodam só no Chrome. Esta parte confere os demais navegadores e os aparelhos de verdade.

**No celular (Android com Chrome; iPhone com Safari, se houver)**

1. Num celular recém-reiniciado, com dados móveis 4G (sem Wi-Fi), abra <https://trabalho-de-campo-ten.vercel.app/coleta> pela primeira vez e cronometre até a tela "Crie um PIN de 6 números" aceitar o toque. Meta: 3 s (D62). Anote o tempo e o sinal (barras).
2. Instale o aplicativo e habilite o aparelho (Parte 2, passos 1 a 3).
3. Em modo avião, feche e abra o aplicativo pelo ícone. Cronometre até o PIN aceitar o toque. Meta: 1 s.
4. Ainda sem internet, preencha um formulário com foto, áudio e vídeo. A foto aparece em miniatura, e o áudio toca antes de finalizar.
5. Volte a internet e envie. Na web, a foto, o áudio e o vídeo do formulário abrem.

**No computador (Chrome, Edge, Firefox e Safari, se houver)**

6. Entre com a conta da coordenação. Abra **Monitoramento**: o mapa mostra as imagens do OpenStreetMap e os pontos.
7. Abra **Analisar** e gere um gráfico de barras. O gráfico aparece com a tabela.
8. Abra **Exportar dados** e baixe um CSV. O arquivo ZIP chega inteiro.
9. Em **Meu perfil**, troque a senha. A plataforma pede para entrar de novo, e a senha nova funciona. Num celular habilitado com a mesma conta, toque em **Entrar de novo** antes do próximo envio.
10. Em qualquer passo, abra o console do navegador (tecla F12, aba **Console**) e anote mensagens com "Content Security Policy" ou "CSP". Nenhuma deve aparecer.

## Anotações da Parte 5

| Aparelho ou navegador | Versão | Primeira carga (s) | Abertura sem internet (s) | Passos concluídos | Mensagens de CSP |
|---|---|:-:|:-:|---|---|
| | | | | / 10 | |
