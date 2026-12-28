# Segurança — registro das Fases 0 a 5

Complementa a seção 8.1 do plano. Atualizar a cada fase.

## Controles já implantados

| Controle | Onde |
|---|---|
| Tabelas do esquema `public` fechadas aos papéis públicos do Supabase (`anon`, `authenticated`), inclusive as criadas no futuro (privilégios padrão revogados) | `supabase/migrations/20261227120000_fase0_inicial.sql` |
| Segurança em nível de linha ligada, sem políticas: a chave pública não lê nem grava | mesma migração; aviso "RLS Enabled No Policy" do Supabase é **intencional** |
| Cadastro público desligado no Supabase local | `supabase/config.jsonc` (`enable_signup: false`) |
| Respostas da API nunca guardadas pelo service worker (regra `NetworkOnly` para `/api/`) | `frontend/app/sw.ts` |
| Cabeçalhos de segurança (`nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy` restrita a câmera, microfone e localização do próprio site) | `frontend/next.config.ts` |
| API sem cache de respostas (`Cache-Control: no-store`) | `backend/app/principal.py` |
| Prova da Fase 0 (`/coleta/teste`): PIN guardado apenas como resumo PBKDF2-SHA-256 (600 mil iterações desde a Fase 3, conforme a OWASP; sal aleatório); pausa de 30 s após 5 erros | `frontend/lib/pin.ts`, `frontend/components/coleta/Trava.tsx` |
| Desbloqueio por biometria do aparelho (WebAuthn, verificação do usuário obrigatória) | `frontend/lib/webauthn.ts` |
| Auditoria automática de dependências na integração contínua (`pip-audit`, `npm audit`) | `.github/workflows/ci.yml` |
| Nenhum segredo no repositório; modelo de variáveis em `.env.example` | raiz |
| Aviso toda vez que a coleta abre ou fica sem internet, orientando a não limpar os dados do navegador e a salvar a cópia de segurança (D21) | `frontend/components/coleta/AvisoSemInternet.tsx` |

### Acrescentados na Fase 1 (ADR 0006)

| Controle | Onde |
|---|---|
| Entrada só por convite; link de uso único, 72 horas, guardado apenas como resumo SHA-256 | `backend/app/convites.py` |
| Senha de no mínimo 10 caracteres, guardada somente pelo Supabase Auth; segundo fator (TOTP) opcional, exigido pela API quando ativado | `backend/app/api/contas.py`, `backend/app/sessao.py` |
| Sessão e situação da conta conferidas a cada requisição: sair, desativar e trocar a senha valem na hora | `backend/app/sessao.py` |
| Matriz de permissões em um só lugar, testada rota por rota; um teste acusa qualquer rota nova aberta sem querer | `backend/app/dominio/permissoes.py`, `backend/tests/test_pesquisas.py` |
| Administração não vê dados de pesquisa da qual não participa; a entrada fica na auditoria (P7) | `backend/app/api/admin.py` |
| Auditoria somente por inserção, garantida no banco | `supabase/migrations/20261227190000_fase1_gestao.sql` |
| Chave privada de cada pesquisa cifrada com AES-256-GCM | `backend/app/dominio/cifra.py` |
| Respostas do serviço de contas nunca guardadas pelo service worker | `frontend/app/sw.ts` |

Limite conhecido: a sessão fica no armazenamento do navegador, legível por um script malicioso que rodasse na página. A política de segurança de conteúdo (CSP), prevista no plano, está pendente e deve entrar até a Fase 6.

### Acrescentados na Fase 2 (ADR 0007)

- Condições de salto nunca são executadas como código: um analisador próprio lê o texto e produz uma árvore de dados, conferida pelo servidor antes de gravar. O aninhamento é limitado (10 níveis de parênteses; 22 grupos na árvore), para que um texto ou um JSON malicioso não esgote a pilha do servidor.
- A API normaliza todo formulário recebido e recusa o que passa dos limites da D31 (500 perguntas, 100 seções, 300 opções, tamanhos de texto). Qualquer envio acima de 2 MiB é recusado antes de chegar às rotas.
- Versões publicadas são imutáveis no próprio banco (gatilho que recusa `UPDATE`, `DELETE` e `TRUNCATE`); só a exclusão de uma pesquisa em rascunho as remove, em cascata. A publicação fica registrada na auditoria.
- O rascunho e o download do rascunho são restritos a quem edita (coordenação e pesquisadores da pesquisa); a equipe de campo vê só versões publicadas (D29).
- O PDF é gerado no servidor só com recursos do próprio repositório (fonte Montserrat, licença OFL, e a marca do projeto). Nenhuma imagem de terceiros passa pelo Pillow, o que mantém válida a justificativa da exceção abaixo.

### Acrescentados na Fase 3 (ADR 0008)

| Controle | Onde |
|---|---|
| Formulários, mídias e relatórios cifrados no aparelho (AES-256-GCM), com o lugar do registro como dado autenticado; a chave de dados só existe na memória enquanto o aplicativo está desbloqueado | `frontend/lib/coleta/cifra.ts`, `frontend/lib/coleta/banco.ts` |
| Chave de dados envolvida pelo PIN (PBKDF2-HMAC-SHA-512, 220 mil iterações) e, onde houver, pela biometria (extensão PRF da WebAuthn, HKDF-SHA-256); PIN errado não abre a chave | `frontend/lib/coleta/sessao.ts`, `frontend/lib/coleta/biometria.ts` |
| Bloqueio automático após 5 minutos sem uso; 5 erros de PIN impõem pausa de 30 s, mesmo depois de fechar o aplicativo | `frontend/lib/coleta/sessao.ts` |
| Aparelho identificado por segredo de 256 bits, guardado no servidor só como resumo SHA-256 e comparado em tempo constante; sessão ligada ao aparelho | `backend/app/api/coleta.py` |
| Revogação pela pessoa ou pela administração; no contato seguinte o aparelho deixa de enviar e, se pedido, apaga os dados locais | `backend/app/api/coleta.py`, `frontend/lib/coleta/rede.ts` |
| Arquivos enviados por URL assinada a compartimentos privados do Storage, com tipos e tamanhos limitados no compartimento e conferidos de novo na confirmação | `backend/app/armazenamento.py`, `backend/app/coleta.py` |
| Respostas conferidas no servidor contra a versão do formulário (tipos, limites, formato, saltos), com os mesmos casos do aparelho | `backend/app/dominio/respostas.py`, `compartilhado/casos-respostas.json` |
| Revisões somente por inserção, garantidas no banco; leitura de envio identificado, retificação e importação de cópia registradas na auditoria | `supabase/migrations/20261228090000_fase3_coleta.sql`, `backend/app/api/envios.py` |
| Cópia de segurança cifrada com a chave pública da pesquisa (RSA-OAEP-SHA-256 e AES-256-GCM); o cabeçalho às claras não tem dados pessoais e é autenticado; cópia adulterada ou de outra pesquisa é recusada | `frontend/lib/coleta/copia.ts`, `backend/app/dominio/copia.py` |
| A equipe de campo vê e retifica na web só os próprios envios | `backend/app/api/envios.py` |

### Acrescentados na Fase 4 (ADR 0009)

| Controle | Onde |
|---|---|
| Monitoramento só para membros da pesquisa; a equipe de campo vê só o próprio progresso, com o filtro aplicado no servidor por um único objeto (`Recorte`) que toda consulta recebe, e testado | `backend/app/monitoramento.py`, `backend/app/api/monitoramento.py` |
| Filtro por um município fora da pesquisa responde 404, sem revelar números de outra pesquisa | `backend/app/api/monitoramento.py` |
| Pendências informadas pelo aparelho exigem sessão e aparelho habilitado; pesquisas de que a pessoa não é membro são ignoradas; números limitados (0 a 100 mil, até 200 pesquisas por pedido) no servidor e no banco | `backend/app/api/coleta.py`, `supabase/migrations/20261229090000_fase4_monitoramento.sql` |
| Nova tabela `dispositivo_pendencia` fechada aos papéis públicos, com RLS ligado | mesma migração |
| Nomes de pessoas e municípios no mapa, nos balões e nas dicas montados com `textContent`, nunca como HTML | `frontend/components/web/monitoramento/Mapa.tsx`, `Evolucao.tsx` |
| O mapa de fundo é pedido pelo navegador ao OpenStreetMap só com a origem do site como `Referer` (`strict-origin-when-cross-origin`), como pede a política da OSMF; os testes automatizados não baixam imagens | `frontend/next.config.ts`, `frontend/tests/e2e/monitoramento.spec.ts` |

### Acrescentados na Fase 5 (ADR 0010)

| Controle | Onde |
|---|---|
| Variáveis sensíveis tratadas por padrão em telas, análises, gráficos, relatórios e exportações: código HMAC-SHA-256, remoção ou generalização | `backend/app/analise/conjunto.py`, `backend/app/dominio/pseudonimo.py` |
| Chave do código própria de cada pesquisa, derivada por HKDF-SHA-256 da chave mestra `CHAVE_PSEUDONIMIZACAO`, que só existe na variável de ambiente do servidor; chave mestra com menos de 32 caracteres recusada | `backend/app/dominio/pseudonimo.py` |
| Exportação identificada (dados pessoais e coordenadas exatas) só pela coordenação; análise e exportação pseudonimizada só por coordenação e pesquisadores; a equipe de campo não tem acesso; matriz testada rota por rota | `backend/app/dominio/permissoes.py`, `backend/tests/test_pesquisas.py` |
| Toda exportação, pseudonimizada ou identificada, e toda mudança dos códigos de ausentes entram na auditoria, com formato, opções, número de formulários e filtros | `backend/app/api/analise.py` |
| O comentário livre do coletor sai da exportação pseudonimizada | `backend/app/analise/conjunto.py` |
| Texto que comece com `=`, `+`, `-`, `@` (ou as variantes de largura dupla), tabulação, retorno ou quebra de linha ganha uma tabulação na frente, dentro das aspas, nos arquivos CSV e TSV (OWASP); no XLSX, todo texto é gravado como texto, com a conversão automática de fórmulas, links e números desligada | `backend/app/analise/exportar.py` |
| O script baixado traz os textos da pesquisa só em linhas de comentário: um nome com `"""` ou quebra de linha não vira código no computador de quem o roda | `backend/app/analise/script.py` |
| O relatório em PDF e o script refazem os cálculos no servidor a partir dos pedidos: um resultado alterado no navegador não chega ao PDF | `backend/app/api/analise.py` |
| A lista de mídias traz o link da página do formulário, que exige entrar na plataforma, e não um link assinado do arquivo | `backend/app/analise/exportar.py` |
| Limites contra pedidos pesados: 50 mil formulários por pedido, 4 MB por arquivo, 30 itens por relatório, 40 variáveis por análise e 20 por gráfico; nomes de arquivo só com letras ASCII, números e hífens no `Content-Disposition` | `backend/app/analise/`, `backend/app/api/analise.py` |
| Gráficos desenhados sem o pyplot, com uma trava para o estado global do Matplotlib: duas requisições simultâneas não misturam figuras | `backend/app/analise/graficos.py` |
| O SVG dos gráficos aparece na tela como imagem (`<img>` com endereço `data:`), em que o navegador não executa scripts | `frontend/components/web/analise/Resultados.tsx` |

Limite conhecido: a chave mestra é o ponto mais sensível desta fase. Quem a tiver, junto com uma exportação, pode testar os CPFs possíveis e desfazer os códigos. Ela não vai para o repositório, para o banco nem para o chat. Se vazar, deve ser trocada, e os códigos antigos deixam de casar com os novos.

## Pendências que dependem do coordenador

1. ~~Desligar o cadastro público no projeto remoto~~ — feito pelo coordenador em 27/12/2026.
2. ~~Conferir a região das funções~~ — a API responde em `gru1` (São Paulo).

## Exceção registrada na auditoria de dependências

| Vulnerabilidade | Pacote | Situação | Justificativa |
|---|---|---|---|
| CVE-2026-137940 | Pillow 13.0.0 (dependência indireta do Matplotlib) | Sem versão corrigida publicada em 27/12/2026 | Afeta `ImageMath` (divisão e módulo) com imagens TIFF não confiáveis. A plataforma não usa `ImageMath` nem abre TIFF de terceiros. Revisar a cada fase e remover a exceção quando houver correção. |

Fora da exceção: em 28/12/2026, `npm audit` com as dependências de desenvolvimento acusa um ReDoS moderado no `semver` 7.0.0 a 7.8.5 (GHSA-rfgr-cjwv-66j6), usado pelo `@serwist/turbopack` só durante o build, ainda sem correção. Ele não chega à produção, e a CI, que audita só as dependências de produção a partir do nível alto, não o acusa. Revisto na Fase 5 (28/12/2026): continua sem correção e só no build; as dependências de produção não têm vulnerabilidades conhecidas (`npm audit --omit=dev`: 0; `pip-audit`: nenhuma além da exceção do Pillow). As bibliotecas novas da Fase 5 (XlsxWriter na produção; openpyxl só nos testes) entraram na auditoria. Revisar na Fase 6.

## Limites conhecidos (por desenho)

- A prova da Fase 0 (`/coleta/teste`) não cifra os seus dados de teste. O aplicativo de coleta (`/coleta`) cifra tudo desde a Fase 3 (D22, ADR 0008).
- Um PIN de 6 números tem 1 milhão de combinações: quem copiar o banco do aparelho pode testá-las fora dele. As iterações encarecem cada tentativa, mas não impedem o ataque. A biometria com PRF não tem esse limite; onde ela não existe, o PIN protege contra o uso casual, não contra a perícia do aparelho.
- Sem rede, a revogação de um aparelho não o alcança; vale no contato seguinte.
- A limpeza dos dados do navegador pelo próprio usuário apaga o que ainda não foi enviado. Mitigação: aviso sem internet (D21) e cópia de segurança cifrada com a chave pública da pesquisa (D20), ambos implantados.
- O servidor de imagens do OpenStreetMap recebe o endereço IP de quem abre o mapa e as áreas vistas (não os pontos nem os números da pesquisa). Para retirar até isso, basta trocar o fornecedor de imagens (ADR 0009).
- As rotas `/api/v1/diagnostico/*` são públicas na Fase 0 e não expõem dados. Serão restritas ou removidas na Fase 1.
