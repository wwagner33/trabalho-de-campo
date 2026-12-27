# Segurança — registro das Fases 0, 1 e 2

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
| PIN guardado apenas como resumo PBKDF2-SHA-256 (210 mil iterações, sal aleatório); pausa de 30 s após 5 erros | `frontend/lib/pin.ts`, `frontend/components/coleta/Trava.tsx` |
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

## Pendências que dependem do coordenador

1. ~~Desligar o cadastro público no projeto remoto~~ — feito pelo coordenador em 27/12/2026.
2. ~~Conferir a região das funções~~ — a API responde em `gru1` (São Paulo).

## Exceção registrada na auditoria de dependências

| Vulnerabilidade | Pacote | Situação | Justificativa |
|---|---|---|---|
| CVE-2026-137940 | Pillow 13.0.0 (dependência indireta do Matplotlib) | Sem versão corrigida publicada em 27/12/2026 | Afeta `ImageMath` (divisão e módulo) com imagens TIFF não confiáveis. A plataforma não usa `ImageMath` nem abre TIFF de terceiros. Revisar a cada fase e remover a exceção quando houver correção. |

## Limites conhecidos (por desenho)

- A trava do aplicativo (PIN ou biometria) protege o uso do aparelho, mas, na Fase 0, **não cifra** os dados locais. A cifra (AES-256-GCM, chave protegida pelo PIN e pela extensão PRF da WebAuthn) foi antecipada para a Fase 3 (D22, ADR 0005).
- A limpeza dos dados do navegador pelo próprio usuário apaga o que ainda não foi enviado. Mitigação: aviso sem internet (D21, já implantado) e cópia de segurança cifrada com a chave pública da pesquisa (D20, Fase 3).
- As rotas `/api/v1/diagnostico/*` são públicas na Fase 0 e não expõem dados. Serão restritas ou removidas na Fase 1.
