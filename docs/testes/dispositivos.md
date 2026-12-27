# Roteiro de teste nos aparelhos — Fase 0

**Objetivo:** confirmar, em aparelhos reais, que a coleta funciona sem internet (plano, Fase 0, entrega 4).
**Tempo estimado:** cerca de 15 minutos por aparelho, mais o tempo de reiniciar.
**Aparelhos previstos:** 3 Android (decisão D17). iPhone/iPad ficam para quando houver um disponível.

> Use apenas dados fictícios. Fotos e formulários de teste ficam só no aparelho e podem ser apagados no fim da tela.

## Roteiro rápido

Nesta fase, o aplicativo é a **tela de teste**: cada cartão, de 1 a 8, confere uma função que a coleta vai usar no campo.

**Quem já testou:** abra o aplicativo uma vez com internet para receber a versão nova e refaça só os itens pendentes.

**Com internet**

1. No Chrome, abra <https://trabalho-de-campo-ten.vercel.app/coleta>.
2. Instale: **⋮ › Instalar aplicativo** (ou **Adicionar à tela inicial**). O ícone **Coleta Terra**, com o logotipo do CCTERRA, vai para a tela inicial **ou para a lista de aplicativos** (deslize a tela inicial para cima).
3. Feche o Chrome. A partir daqui, **abra sempre pelo ícone**.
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
