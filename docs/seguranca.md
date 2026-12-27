# Segurança — registro da Fase 0

Complementa a seção 8.1 do plano. Atualizar a cada fase.

## Controles já implantados

| Controle | Onde |
|---|---|
| Tabelas do esquema `public` fechadas aos papéis públicos do Supabase (`anon`, `authenticated`), inclusive as criadas no futuro (privilégios padrão revogados) | `supabase/migrations/20261227120000_fase0_inicial.sql` |
| Segurança em nível de linha ligada, sem políticas: a chave pública não lê nem grava | mesma migração; aviso "RLS Enabled No Policy" do Supabase é **intencional** |
| Cadastro público desligado no Supabase local | `supabase/config.jsonc` (`enable_signup: false`) |
| Cabeçalhos de segurança (`nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy` restrita a câmera, microfone e localização do próprio site) | `frontend/next.config.ts` |
| API sem cache de respostas (`Cache-Control: no-store`) | `backend/app/principal.py` |
| PIN guardado apenas como resumo PBKDF2-SHA-256 (210 mil iterações, sal aleatório); pausa de 30 s após 5 erros | `frontend/lib/pin.ts`, `frontend/components/coleta/Trava.tsx` |
| Desbloqueio por biometria do aparelho (WebAuthn, verificação do usuário obrigatória) | `frontend/lib/webauthn.ts` |
| Auditoria automática de dependências na integração contínua (`pip-audit`, `npm audit`) | `.github/workflows/ci.yml` |
| Nenhum segredo no repositório; modelo de variáveis em `.env.example` | raiz |

## Pendências que dependem do coordenador

1. **Desligar o cadastro público no projeto remoto**: painel do Supabase → *Authentication* → *Sign In / Providers* → desmarcar *Allow new users to sign up*. Não há ferramenta disponível nesta sessão para alterar essa configuração.
2. Ao importar o repositório na Vercel, conferir que a região das funções é `gru1` (São Paulo).

## Exceção registrada na auditoria de dependências

| Vulnerabilidade | Pacote | Situação | Justificativa |
|---|---|---|---|
| CVE-2026-137940 | Pillow 13.0.0 (dependência indireta do Matplotlib) | Sem versão corrigida publicada em 27/12/2026 | Afeta `ImageMath` (divisão e módulo) com imagens TIFF não confiáveis. A plataforma não usa `ImageMath` nem abre TIFF de terceiros. Revisar a cada fase e remover a exceção quando houver correção. |

## Limites conhecidos (por desenho)

- A trava do aplicativo (PIN ou biometria) protege o uso do aparelho, mas **não cifra** os dados locais. A cifragem com a extensão PRF da WebAuthn está prevista como endurecimento opcional na Fase 6.
- As rotas `/api/v1/diagnostico/*` são públicas na Fase 0 e não expõem dados. Serão restritas ou removidas na Fase 1.
