# Relatório da Fase 3 — Coleta sem internet e sincronização

**Data:** 27/12/2026 · **Situação:** concluída e testada no ambiente local; **ainda não publicada** (a publicação junta as Fases 1, 2 e 3; ver "Para publicar")

## Entregas

| # | Entrega (plano, seção 9.3) | Situação |
|---|---|---|
| 1 | Aplicativo em `/coleta`: instalação guiada, habilitação do aparelho, bloqueio por PIN ou biometria | Concluída. A prova da Fase 0 continua em `/coleta/teste`, para o reteste dos aparelhos |
| 2 | Pesquisa no aparelho; preenchimento com salvamento automático; mídias com compressão e limites; localização; comentário | Concluída: uma pergunta por tela, com saltos, validação imediata e GPS. A foto é reduzida a 2.000 px |
| 3 | Fila de envio idempotente; mídias por URL assinada; avisos; painel de pendências | Concluída: quadro "Envio" com pendências e volume em arquivos; envio ao desbloquear, ao voltar a internet, a cada 5 minutos e pelo botão |
| 4 | Retificação com motivo e histórico | Concluída, no aparelho e na web; revisões imutáveis no banco |
| 5 | Relatório de campo digitado ou anexado (PDF, DOCX, TXT) | Concluída; a coordenação lê na web |
| 6 | Limite de pendências, verificação de espaço, expurgo após o encerramento | Concluída: 100 pendentes (ajustável), 30 MB livres; formulários já enviados saem do aparelho, com aviso, quando a pesquisa passa do prazo de envio |
| 7 | Cópia de segurança manual, cifrada com a chave da pesquisa, importada pela web | Concluída (formato TDC1, partes de até 50 MB) |
| 8 | Revogação de aparelhos | Concluída: pela própria pessoa (Perfil) ou pela administração, com ou sem apagar os dados do aparelho |
| 9 | Testes de ponta a ponta sem internet e roteiro em aparelhos reais | Concluída: 10 testes no projeto `coleta-campo`; roteiro atualizado em `docs/testes/dispositivos.md` |
| 10 | Dados locais cifrados (D22) e gravação durável (D23) | Concluída (ADR 0008) |
| 11 | Aviso sem internet com a contagem de pendências (D21) | Concluída; a contagem aparece mesmo com o aplicativo bloqueado |

Na web, a coordenação ganhou as páginas **Formulários recebidos** (busca, retificações e aviso quando o GPS cai fora do município informado), **Relatórios de campo**, **Importar cópia de segurança** e o cartão **Ajustes da coleta** (limite de pendências, lembrete da cópia e cota de vídeo).

## Critérios de aceite

| Critério | Situação no ambiente local |
|---|---|
| Em modo avião, 20 formulários com fotos sobrevivem a fechar o aplicativo, reiniciar o aparelho e reabrir | Atendido no teste automatizado (fechar e reabrir, sem internet). **Reiniciar o aparelho: roteiro manual, a cargo do coordenador** |
| Ao religar a rede, os 20 são sincronizados sem duplicatas, mesmo com a conexão interrompida no meio do envio | Atendido: o servidor recebe o lote, a resposta se perde, o aplicativo repete; ficam 20 formulários, 20 revisões e 20 fotos |
| Arquivos acima dos limites são recusados com mensagem clara | Atendido no aparelho e no servidor (por exemplo, "O vídeo tem 21 MB e passa do limite de 20 MB. Grave um mais curto.") |
| A retificação exibe data, hora, autor e motivo; a revisão anterior é preservada | Atendido (teste de ponta a ponta e gatilho do banco que recusa alterar revisões) |
| Um aparelho revogado não sincroniza | Atendido: o envio é recusado, o aparelho apaga os dados e volta à criação do PIN; o servidor não recebe nada |
| A cópia salva em modo avião e importada pela web recupera tudo, sem duplicatas; o arquivo não abre sem o servidor | Atendido: "1 novos, 20 já recebidos"; nenhum texto das respostas aparece no arquivo; cópia adulterada ou de outra pesquisa é recusada (testes da API) |
| Os formulários no IndexedDB não são legíveis sem o desbloqueio | Atendido (o teste lê o banco do aparelho e não encontra nenhuma resposta às claras) |
| Coleta fora do período é recusada; o coletado no período é aceito até 7 dias depois do fim (P9) | Atendido: o aplicativo não começa formulário fora do período (ponta a ponta); o prazo de 7 dias é testado na API |
| O roteiro de dispositivos é aprovado em Android e em iOS | **Pendente, a cargo do coordenador** (`docs/testes/dispositivos.md`, parte 2) |

Totais: 283 testes de unidade, 601 da API (Supabase local, com Storage) e 37 de ponta a ponta (16 da Fase 0, 10 da coleta e 11 da gestão).

## Decisões tomadas durante a execução

- **D33 (confirmada pelo coordenador em 27/12/2026):** usar padrões de projeto sempre que resolverem um problema concreto, citados no comentário do módulo ou no ADR. Os da Fase 3 estão na tabela do ADR 0008.
- **D34 a D42 (a confirmar):** cifra local e bloqueio; aparelho com segredo próprio; sincronização idempotente; tipos e limites de mídia; retificação; cópia de segurança TDC1; período e expurgo; limites de pendências e espaço; prova da Fase 0 em `/coleta/teste`. Texto completo na seção 2.2 do plano e no ADR 0008.

## Defeitos encontrados e corrigidos

- **Atualização perdida entre o salvamento automático e a sincronização.** A sincronização lia um formulário, cifrava e gravava "enviado"; se a pessoa editasse no mesmo instante, a edição se perdia. Causa: o IndexedDB encerra a transação enquanto espera pela cifra. Correção: uma fila serial única para toda gravação de formulário (escritor único, ADR 0008).
- **O botão "Voltar" recarregava a página e o aplicativo reabria bloqueado.** O componente gravava o histórico antes de o Next.js instalar a sua versão de `pushState`, e as entradas perdiam o estado interno do roteador. Ao voltar, o Next recarregava a página, e a chave de dados, que só existe na memória, se perdia. Correção: cada entrada do histórico conserva esse estado. Coberto pelo teste da cópia de segurança.
- **Revisões importadas de uma cópia apareciam com a coordenação como autora.** Agora a autoria é de quem coletou; a importação fica registrada na auditoria.
- **Os links de download da cópia de uma pesquisa paravam de funcionar** quando se gerava a cópia de outra. Agora só são liberados ao sair da tela.
- **Cartões da web sem nome acessível** (leitores de tela não os anunciavam como regiões). Corrigido com `aria-labelledby`.
- **Iterações do PBKDF2 abaixo da recomendação atual da OWASP:** passaram a 220 mil (SHA-512) no aplicativo e a 600 mil (SHA-256) na prova da Fase 0. PINs antigos continuam válidos, porque cada trava guarda o próprio número de iterações.
- A rota de leitura dos relatórios de campo passou a `GET /pesquisas/{id}/relatorios-campo`, como no Apêndice C do plano. Assim fica livre o nome `/relatorios`, reservado ao relatório em PDF da Fase 5.

## Limitações conhecidas

- **Tablets:** o plano prevê perguntas agrupadas por seção em telas grandes. Nesta fase, o tablet também mostra uma pergunta por tela, com o título da seção. Fica para a Fase 6, depois do teste com a equipe.
- **PIN de 6 números:** quem copiar o banco do aparelho pode testar o milhão de combinações fora dele. A biometria com a extensão PRF não tem esse limite. Onde ela não existe, o PIN protege contra o uso casual (ADR 0008).
- **Revogação sem rede:** só vale quando o aparelho volta a falar com o servidor.
- **Envio retomável de arquivos:** não adotado. Será avaliado se o piloto mostrar falhas com o envio simples (seção 6.3.4).
- **iPhone/iPad:** sem envio com o aplicativo fechado. Os testes automáticos emulam só o Android (Chromium); o iOS depende do roteiro manual.
- Reiniciar o aparelho e o modo avião real não são reproduzíveis no teste automático; estão no roteiro manual.

## Validação pelo coordenador

Uma saída de campo simulada (plano, Fase 3): habilitar um celular, ativar o modo avião, preencher alguns formulários com foto e um relatório de campo, salvar a cópia de segurança, desligar o modo avião e conferir na web **Formulários recebidos** e **Relatórios de campo**. Depois, importar a cópia na web: nada deve se duplicar. O roteiro detalhado está em `docs/testes/dispositivos.md`, parte 2.

## Para publicar

1. Aplicar no projeto remoto do Supabase, nesta ordem, as migrações `20261227190000_fase1_gestao.sql`, `20261227200000_fase2_formulario.sql` e `20261228090000_fase3_coleta.sql` (exige confirmação).
2. Seguir os passos 2 a 4 de `docs/fase-1.md` (variáveis na Vercel, ajustes do Auth, municípios e primeiro administrador).
3. Os compartimentos privados do Storage (`midias` e `copias`) são criados pela API no primeiro uso, com os tipos e tamanhos aceitos. Nada a fazer no painel.
4. Abrir o *pull request*, validar as telas na prévia e juntar em `main`. O reteste da Fase 0 em modo avião segue possível: na primeira tela do aplicativo, o link **Teste do aparelho** abre a prova antiga.
