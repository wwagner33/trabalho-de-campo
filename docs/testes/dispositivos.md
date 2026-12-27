# Roteiro de teste nos aparelhos — Fase 0

**Objetivo:** confirmar, em aparelhos reais, que a coleta funciona sem internet (plano, Fase 0, entrega 4).
**Tempo estimado:** 20 a 30 minutos por aparelho, mais o tempo de reiniciar.
**Aparelhos previstos:** 3 Android (decisão D17). iPhone/iPad ficam para quando houver um disponível.

> Use apenas dados fictícios. Fotos e formulários de teste ficam só no aparelho e podem ser apagados no fim da tela.

## Preparação (com internet)

1. No **Chrome** do aparelho, abra o endereço da aplicação na Vercel, seguido de `/coleta`.
2. Instale o aplicativo: toque em **Instalar o aplicativo** ou, no menu **⋮**, em **Instalar aplicativo / Adicionar à tela inicial**.
3. Feche o Chrome e **abra o aplicativo pelo novo ícone**. Todos os testes devem ser feitos a partir do ícone.
4. Toque em **Proteger o aplicativo**, crie um PIN de 6 números e, se o aparelho oferecer, ative a digital ou o rosto.

## Testes

A tela **Teste do aparelho** mostra os 8 itens abaixo, com a situação de cada um (A fazer, Concluído, Atenção, Falhou).

| # | Item | O que fazer | Resultado esperado |
|---|---|---|---|
| 1 | Instalado na tela inicial | Abrir pelo ícone | Concluído automaticamente |
| 2 | Abre sem internet | Ativar o **modo avião**, fechar o aplicativo (inclusive da lista de recentes) e abrir pelo ícone | Concluído: "Aberto sem internet pelo ícone da tela inicial" |
| 3 | Guarda 100 formulários | Em modo avião, tocar em **Guardar 100 formulários** | Concluído, com o tempo gasto |
| 4 | Guarda 10 fotos | Em modo avião, tirar fotos ou escolher da galeria até completar 10 | Concluído, com o tamanho guardado e as miniaturas |
| 5 | Localização sem internet | Em modo avião, **ao ar livre**, tocar em **Obter localização** (a primeira leitura pode levar alguns minutos) | Concluído: coordenadas e precisão em metros |
| 6 | Desbloqueio sem internet | Em modo avião, tocar em **Bloquear agora** e desbloquear com a digital/rosto (ou o PIN) | Concluído: "Desbloqueado com … sem internet" |
| 7 | Dados após reiniciar | Tocar em **Marcar antes de reiniciar**, desligar e religar o aparelho, abrir pelo ícone e tocar em **Já reiniciei: conferir** | Concluído: formulários e fotos continuam guardados |
| 8 | Armazenamento protegido | Tocar em **Verificar armazenamento** | Concluído, com o espaço em uso |

## Envio do resultado

Ao terminar, desative o modo avião e toque em **Compartilhar resultado**. Envie o texto à coordenação (WhatsApp ou e-mail). Repita em cada aparelho.

## Anotações do teste

| Aparelho (marca, modelo, versão do Android) | Itens concluídos | Problemas observados |
|---|---|---|
| | / 8 | |
| | / 8 | |
| | / 8 | |

## Observação a longo prazo

Mantenha o aplicativo instalado nos aparelhos durante as Fases 1 a 3 e abra-o de vez em quando. Os dados de teste devem continuar presentes (persistência prolongada, plano, Fase 0, entrega 4).
