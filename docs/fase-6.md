# Relatório da Fase 6 — Endurecimento, pesquisa demonstrativa e piloto

**Data:** 28/12/2026 · **Situação:** a parte técnica está concluída e testada no ambiente local, ainda **sem publicação** (a publicação junta as Fases 1 a 6; ver "Para publicar"). O piloto com a equipe, a restauração num projeto remoto e as medições em aparelhos de verdade dependem do coordenador.

## Entregas

| # | Entrega (plano, Fase 6) | Situação |
|---|---|---|
| 1 | Revisão pelo nível 1 do ASVS, correções, cabeçalhos e CSP | Concluída: os 70 requisitos, em [`asvs-nivel1.md`](asvs-nivel1.md). Resultado: 58 atendidos, 2 atendidos com justificativa, 10 não se aplicam, nenhum pendente. As correções estão na seção "Correções da revisão". |
| 2 | Cópia semanal cifrada do banco e tarefa diária que mantém o projeto ativo, no GitHub Actions, pelo *pooler* em modo sessão | Concluída e testada no ambiente local, com cópia e restauração num segundo Supabase local. As tarefas ficam desligadas até o coordenador criar a chave e as variáveis ([`operacao/copia-do-banco.md`](operacao/copia-do-banco.md)). |
| 3 | Medições de desempenho e de acessibilidade; matriz de aparelhos | Medições concluídas no ambiente local (seção "Desempenho"). Acessibilidade conferida pelo axe-core também no aplicativo de coleta. A matriz de aparelhos está na Parte 5 de [`testes/dispositivos.md`](testes/dispositivos.md), a cargo do coordenador. |
| 4 | Pesquisa demonstrativa (Apêndice B) | Concluída: formulário de 25 perguntas e carregador de 500 formulários com sete relações conhecidas ([`pesquisa-demonstrativa/`](pesquisa-demonstrativa/README.md)). |
| 5 | Manuais curtos; o da equipe de campo numa página ilustrada | Concluída: [`manuais/`](manuais/README.md). As imagens do guia de campo são capturas das telas, geradas pelo projeto `manual` do Playwright. |
| 6 | Piloto com a equipe, SUS e relatório do piloto | Kit pronto: roteiro de tarefas, SUS na versão brasileira e modelo de relatório ([`piloto/`](piloto/README.md)). O piloto é conduzido pelo coordenador. |
| 7 | Opcional: cifragem dos dados locais com a extensão PRF do WebAuthn | Já feita na Fase 3 (D22, ADR 0008). |

## Critérios de aceite

| Critério | Situação |
|---|---|
| Nenhum requisito aplicável do nível 1 do ASVS fica pendente sem justificativa | **Atendido.** Dois requisitos ficam atendidos com justificativa: 5.2.2 (conteúdo das mídias) e 14.2.1 (assinatura dos links temporários no endereço). |
| As metas da seção 8.4 são atingidas, ou cada desvio é justificado | **Atendido no ambiente local.** Um desvio, justificado na D62: primeira carga da coleta em 3,66 s, para uma meta de 3 s. A partida a frio só pode ser medida na Vercel. |
| A restauração do backup foi testada em um projeto vazio | **Atendido no ambiente local**, num segundo Supabase vazio. Falta repetir num projeto remoto novo, criado pelo coordenador. |
| A pesquisa demonstrativa foi executada de ponta a ponta: criação, formulário, coleta offline, monitoramento, análise e exportação | **Em parte.** No ambiente local, a pesquisa demonstrativa foi criada, recebeu o formulário e 500 formulários pelo caminho do aplicativo, e passou pelo monitoramento, pela análise (as sete relações aparecem) e pela exportação. A coleta sem internet pela tela foi testada com outro formulário fictício. A execução completa pela equipe faz parte do piloto (tarefa C1 do roteiro). |
| O relatório do piloto foi entregue | **A cargo do coordenador**, com o modelo de [`piloto/relatorio-modelo.md`](piloto/relatorio-modelo.md). |

Totais: 328 testes de unidade, 726 da API (Supabase local, com Storage) e 53 de ponta a ponta: 16 da Fase 0, 10 da coleta, 12 da gestão, 5 do monitoramento, 6 da análise e 4 de desempenho. O projeto `manual` só gera as imagens do guia de campo, e é pulado sem `GERAR_MANUAL=1`.

## Desempenho

As medições usam os perfis do Lighthouse (D67).

- **Celular intermediário:** 4G lento, com 562,5 ms de latência, 1,47 Mbit/s de descida, 675 kbit/s de subida e CPU 4 vezes mais lenta.
- **Computador:** 40 ms de latência e 10 Mbit/s, sem redução da CPU.

Elas foram feitas no build de produção, num computador com Windows 11.

| Indicador | Meta (seção 8.4) | Medido | Onde |
|---|---|---|---|
| Abertura da coleta já instalada, sem rede | Até 1 s | 0,30 s | `desempenho.spec.ts` |
| Primeira carga da coleta em 4G, aparelho intermediário | Até 3 s | **3,66 s** até a tela aceitar o toque. O LCP foi de 1,67 s e o CLS, de 0,000. | `desempenho.spec.ts` (D62) |
| Troca de pergunta e salvamento automático | Menos de 100 ms | Maior resposta a um toque: 56 ms. Salvamento: mediana de 16 ms, p95 de 38 ms e máximo de 43 ms, em 37 salvamentos. | `desempenho.spec.ts` |
| Páginas web | LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1 | LCP de 0,23 s (Entrar) a 1,40 s (Análise); CLS até 0,042; maior resposta a um clique: 24 ms | `desempenho.spec.ts` |
| API em operação normal | 95% em até 500 ms | p95 de 180 ms | `backend/tests/test_desempenho.py` |
| Partida a frio da API | Até 3 s | Só na Vercel: `scripts/medir_partida_fria.py` (coordenador) | — |
| Análise descritiva de 500 formulários × 100 variáveis | Até 5 s | 2,33 s na primeira chamada (com a carga do SciPy) e 0,23 s depois | `backend/tests/test_desempenho.py` |

Páginas web, uma a uma:

| Página | LCP | CLS |
|---|---|---|
| Entrar | 232 ms | — |
| Minhas pesquisas | 288 ms | 0,023 |
| Pesquisa | 336 ms | 0,039 |
| Monitoramento | 424 ms | 0,042 |
| Análise | 1.400 ms | 0,027 |

Melhorias feitas para chegar a esses números (ADR 0011):

| Mudança | Antes | Depois |
|---|---|---|
| Aviso de instalação calculado já na primeira pintura | CLS 0,230 na primeira carga da coleta | 0,000 |
| Carga tardia do cliente de contas, das telas e da sincronização | 302,7 KB transferidos na primeira carga | 259,6 KB |
| Gravação coalescida, "o último vence", durante a digitação | Salvamento: mediana 185 ms, p95 261 ms | Mediana 16 ms, p95 38 ms |
| SciPy carregado só no primeiro cálculo | LCP da Análise de 2,47 s a 2,75 s | 1,40 s |

**Desvio D62.** Sob 4G lento, só a ida e a volta de cada pedido custam 562,5 ms, e a primeira carga precisa de vários pedidos em sequência: página, código e o service worker. O LCP de 1,67 s mostra que a tela aparece cedo; o que passa de 3 s é o fim da hidratação. O teste de guarda falha acima de 4 s. Na Vercel, as respostas saem comprimidas com Brotli; o `next start` local comprime com gzip, que reduz menos. A medida deve ser refeita num celular de verdade (Parte 5 do roteiro de aparelhos).

Na integração contínua, a máquina não é a de referência. Por isso, os tempos do projeto `desempenho` viram anotações do relatório da execução, sem reprovar o envio. O CLS continua conferido.

**Acessibilidade.** O axe-core (regras da WCAG 2.2, níveis A e AA) não aponta violações graves nem críticas em nenhuma das telas conferidas:

- 21 pontos de verificação nas telas da gestão, do monitoramento e da análise;
- 9 pontos novos nas telas do aplicativo de coleta: criar PIN, habilitar, início, preenchimento, formulário guardado, desbloqueio, formulários, cópia de segurança e relatório de campo.

## Correções da revisão de segurança

1. **Troca de senha pela própria pessoa**, com a senha atual (ASVS 6.2.2 e 6.2.3), no cartão **Senha** de **Meu perfil**. Todas as sessões terminam, inclusive a da tela e as dos aparelhos de coleta. A pessoa entra de novo com a senha nova.
2. **Senhas muito usadas recusadas** (6.2.4): 9.126 senhas de 10 caracteres ou mais, da lista do NCSC. A regra vale na criação pelo link e na troca. Senhas com mais de 72 bytes também são recusadas, porque o bcrypt não as aceita inteiras (6.2.8).
3. **Limite por pessoa:** 5 recusas da senha atual em 15 minutos suspendem a troca (6.3.1).
4. **Cabeçalhos:**
   - CSP na interface e na API;
   - HSTS de dois anos com subdomínios;
   - `Cross-Origin-Opener-Policy`;
   - `Referrer-Policy: no-referrer` na API (3.4.1, e mais o 3.4.3 do nível 2).
5. **Saída limpa a aba:** as análises guardadas no navegador somem ao sair (14.3.1).
6. **Rota de diagnóstico das bibliotecas só para a administração** (D65). Ela obrigava o processo a carregar SciPy e Matplotlib a pedido de qualquer pessoa.
7. **Prazos de correção de dependências** e auditoria semanal (15.1.1 e 15.2.1).
8. **Teste novo** de que o token deixa de valer na hora da saída (7.4.1).

## Decisões tomadas durante a execução

**D59 a D67 (a confirmar)**, no plano (seção 2.2) e no ADR 0011:

- **D59:** política de conteúdo sem *nonce*;
- **D60:** cópia do banco com o age;
- **D61:** tarefa que mantém o projeto ativo;
- **D62:** desvio da primeira carga;
- **D63:** senhas e troca de senha;
- **D64:** mídias e links temporários;
- **D65:** rotas sem sessão;
- **D66:** prazos de correção;
- **D67:** método das medições.

## Defeitos encontrados e corrigidos

| Defeito | Causa | Correção |
|---|---|---|
| A restauração da cópia devolvia privilégios aos papéis públicos (`anon`, `authenticated`) | O esquema e os papéis copiados trazem as permissões padrão do Supabase, que a migração da Fase 0 revoga | `scripts/privilegios_apos_restaurar.sql` revoga de novo, na mesma transação. A restauração para se algum papel público ainda alcançar uma tabela, ou se alguma tabela estiver sem segurança em nível de linha. |
| Com a integridade de sub-recursos (SRI) e `script-src 'self'`, nenhuma tela hidratava | O SRI marca os arquivos de script, não os scripts embutidos do Next.js | SRI retirado; CSP sem *nonce* (D59) |
| Deslocamento de layout de 0,23 na primeira carga da coleta | O aviso de instalação só aparecia depois de um efeito, empurrando a tela | O estado inicial já é calculado na primeira pintura |
| Fila de gravações durante a digitação (p95 de 261 ms) | Cada tecla pedia uma gravação cifrada | Gravação coalescida, "o último vence" (ADR 0011) |
| A troca de senha encerrava também a sessão de quem trocava | O serviço de contas encerra todas as sessões ao mudar a senha | O comportamento foi adotado e garantido pela plataforma. A tela pede para entrar de novo. |
| Uma recusa da senha atual não ficava na auditoria | Levantar o erro desfaz a transação | A recusa é devolvida como resposta, e a transação a grava |

Um teste da API travou uma vez, sem atividade no banco. É a falha intermitente do cliente de testes no Windows já registrada na Fase 2. Na repetição, passou em 4 s.

## Limitações conhecidas

- A cópia do banco não leva as fotos, os áudios e os vídeos do Storage (D60).
- A CSP aceita scripts embutidos (D59). A defesa contra scripts injetados fica nas demais diretivas e na codificação da saída.
- A primeira carga da coleta passa da meta sob 4G lento no ambiente local (D62).
- O GitHub desliga as tarefas agendadas depois de 60 dias sem atividade no repositório. Uma pessoa precisa acompanhar a aba **Actions**.
- Trocar a senha desconecta os aparelhos de coleta. É preciso entrar de novo em cada um, com internet. Os formulários guardados não se perdem.

## Validação pelo coordenador

1. Conduzir o piloto com a equipe ([`piloto/roteiro.md`](piloto/roteiro.md)) e entregar o relatório.
2. Ligar as tarefas do banco e testar a restauração num projeto remoto novo ([`operacao/copia-do-banco.md`](operacao/copia-do-banco.md)).
3. Medir a partida a frio na Vercel e a primeira carga num celular de verdade (Parte 5 de [`testes/dispositivos.md`](testes/dispositivos.md)).
4. Confirmar as decisões D59 a D67.

## Para publicar

A publicação junta as Fases 1 a 6. Os passos das fases anteriores continuam valendo (ver `docs/fase-5.md`, "Para publicar"), inclusive a variável `CHAVE_PSEUDONIMIZACAO`. A Fase 6 não traz migração nova.

As migrações das Fases 1 a 5 foram aplicadas no projeto remoto em 28/12/2026, com a confirmação do coordenador. Depois de aplicá-las, a conferência encontrou 19 tabelas em `public`, todas com segurança em nível de linha, nenhum acesso de `anon` ou `authenticated` a tabelas, sequências ou funções, e o mesmo esquema do ambiente local.

Os 184 municípios foram carregados no projeto remoto em 29/12/2026, a partir de `supabase/dados/municipios-ce.geojson` e com o mesmo comando de `scripts/carregar_municipios.py`. O banco baixou o arquivo do repositório (commit `da64d2d`) com a extensão `http`, que ficou instalada só durante a carga. Antes de gravar, conferiu a impressão MD5 do arquivo. Códigos, nomes e geometrias ficaram idênticos aos do banco local, byte a byte.

Depois de publicar:

1. Repita a conferência dos cabeçalhos ([`asvs-nivel1.md`](asvs-nivel1.md), última seção).
2. No GitHub, crie o segredo `URL_DO_BANCO_SESSAO` e as variáveis `DESTINATARIO_AGE` e `TAREFAS_DO_BANCO=ligadas`. Depois, rode a cópia uma vez, à mão ([`operacao/copia-do-banco.md`](operacao/copia-do-banco.md)).
3. Confira, no Supabase, os limites de **Authentication → Rate Limits** ([`seguranca.md`](seguranca.md), "Defesas contra tentativas de senha").
