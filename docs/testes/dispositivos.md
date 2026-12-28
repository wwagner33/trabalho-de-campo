# Roteiro de teste nos aparelhos — Fases 0 e 3

**Parte 1 (Fase 0):** confirmar, em aparelhos reais, que o navegador guarda dados, fotos e localização sem internet (plano, Fase 0, entrega 4).
**Parte 2 (Fase 3):** saída de campo simulada com o aplicativo de coleta (plano, Fase 3, validação pelo solicitante).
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
