# Coordenação de pesquisa — guia rápido

Para quem coordena uma pesquisa na plataforma. Use o computador. O monitoramento também funciona no tablet.

## 1. Entrar

Abra o endereço da plataforma e entre com o e-mail e a senha. Em **Meu perfil**, você pode:

- trocar a senha, no cartão **Senha**. Todas as suas sessões terminam, inclusive as dos aparelhos de coleta, e você entra de novo com a senha nova;
- ligar o **código de segurança** (recomendado para a coordenação), com um aplicativo de códigos no celular.

Para criar pesquisas, é preciso o perfil de pesquisador. Se ainda não o tiver, toque em **Pedir perfil de pesquisador**, também em **Meu perfil**.

## 2. Criar a pesquisa

1. Em **Pesquisas**, toque em **Nova pesquisa**.
2. Preencha o nome e o período da coleta e toque em **Criar pesquisa e continuar**.
3. Em **Localidades e metas**, escolha os municípios e a meta de formulários de cada um (**Editar metas**, **Salvar metas**).
4. Em **Equipe**, use **Incluir pessoa**: nome, e-mail e papel na pesquisa. Toque em **Incluir na equipe**. Quem ainda não tem conta recebe um **link de acesso**. Mande o link à pessoa por um canal de confiança. Ele vale uma vez, por 72 horas. Se vencer, use **Novo link**.

## 3. Montar o formulário

1. Toque em **Montar formulário**.
2. Monte as perguntas na aba **Montar**, ou cole um texto pronto em **Importar de Markdown** (modelo no plano, seção 6.2.4). A aba **Planilha** mostra todas as variáveis, e a aba **Pré-visualização** mostra o formulário como no celular.
3. Quando não houver erros (**✔ Sem erros**), toque em **Publicar versão 1**. Uma versão publicada não muda. Para mudar, edite e publique a versão seguinte.
4. Em **Versões e arquivos**, baixe o questionário em PDF.

## 4. Coletar

1. Na página da pesquisa, toque em **Iniciar coleta**.
2. A equipe abre o aplicativo de coleta no celular e habilita o aparelho (guia da equipe de campo: [`coleta.md`](coleta.md)).
3. Acompanhe em **Monitoramento**: progresso por município, evolução diária, mapa e **sinais de qualidade**, como GPS fora do município. A tela se atualiza sozinha a cada 30 segundos.
4. Em **Formulários recebidos**, veja cada formulário. Você pode retificar qualquer um, informando o motivo. Os dados identificados (nome, CPF) só aparecem para a coordenação, e cada consulta fica registrada.
5. Se alguém trouxer uma cópia de segurança do celular, importe-a em **Importar cópia de segurança**. Os formulários repetidos não se duplicam.
6. No fim do período, toque em **Encerrar coleta**.

## 5. Analisar e exportar

1. Em **Analisar**, escolha o que quer ver (**O que você quer ver?**) e as variáveis. Toque em **Calcular**. Os gráficos saem com a tabela dos dados.
2. Marque **Incluir no relatório** e, no fim, toque em **Gerar relatório em PDF**. **Ver script** mostra o código em Python que refaz o cálculo, para conferir fora da plataforma.
3. Em **Exportar dados**, escolha o formato (CSV, TSV ou XLSX) e toque em **Baixar arquivo**. Por padrão, nome e CPF saem trocados por códigos. A exportação com os dados identificados é só da coordenação e fica registrada.

## Cuidados

- **Perda de celular:** a pessoa da equipe desliga o aparelho em **Meu perfil**, ou a administração o desliga. A coordenação pode tirar a pessoa da equipe da pesquisa.
- **Senha esquecida:** peça à administração um link novo.
- **Dados fictícios:** até o fim do piloto, use só dados fictícios.
