# Segurança — registro das Fases 0 a 6

Complementa a seção 8.1 do plano. Atualizar a cada fase. A revisão pelo nível 1 do OWASP ASVS 5.0, requisito por requisito, está em [`asvs-nivel1.md`](asvs-nivel1.md).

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

### Acrescentados na Fase 6 (ADR 0011)

| Controle | Onde |
|---|---|
| Política de conteúdo (CSP) na interface: só o próprio site, o Supabase e as imagens do OpenStreetMap; `object-src 'none'`, `base-uri 'none'`, `form-action 'self'`, `frame-ancestors 'none'`; `'unsafe-inline'` só em scripts e estilos (D59) | `frontend/next.config.ts` |
| HSTS de dois anos com subdomínios, `Cross-Origin-Opener-Policy: same-origin` e `Permissions-Policy` sem pagamento nem USB | `frontend/next.config.ts` |
| API com HSTS, `Referrer-Policy: no-referrer` e CSP `default-src 'none'` em toda resposta, exceto a página da documentação | `backend/app/principal.py`, `backend/tests/test_saude.py` |
| Troca de senha pela própria pessoa, com a senha atual; encerra todas as sessões, inclusive as dos aparelhos de coleta (D63) | `backend/app/api/contas.py`, `frontend/app/(web)/perfil/page.tsx` |
| Senhas recusadas: menos de 10 caracteres, mais de 72 bytes, igual ao e-mail ou entre as 9.126 mais usadas (D63) | `backend/app/dominio/senhas.py`, `backend/app/recursos/senhas-comuns.txt` |
| 5 recusas da senha atual em 15 minutos suspendem a troca de senha da pessoa; cada recusa entra na auditoria | `backend/app/api/contas.py` |
| Ao sair, por qualquer caminho, a aba esquece as análises guardadas nela | `frontend/lib/api.ts` |
| `/api/v1/diagnostico/bibliotecas` só para a administração (D65) | `backend/app/api/diagnostico.py` |
| Cópia semanal do banco cifrada com age, só com a chave pública no GitHub; restauração que revoga de novo os privilégios dos papéis públicos e confere a segurança em nível de linha (D60) | `scripts/copia_do_banco.sh`, `scripts/restaurar_copia.sh`, `scripts/privilegios_apos_restaurar.sql`, `docs/operacao/copia-do-banco.md` |
| Tarefa diária que mantém o projeto ativo, com permissões vazias no GitHub (D61) | `.github/workflows/manter-ativo.yml` |
| Auditoria semanal das dependências, além da feita a cada envio (D66) | `.github/workflows/auditoria-semanal.yml` |
| Acessibilidade conferida pelo axe-core também nas telas do aplicativo de coleta | `frontend/tests/e2e/coleta-app.spec.ts` |

Limite conhecido: a chave mestra é o ponto mais sensível desta fase. Quem a tiver, junto com uma exportação, pode testar os CPFs possíveis e desfazer os códigos. Ela não vai para o repositório, para o banco nem para o chat. Se vazar, deve ser trocada, e os códigos antigos deixam de casar com os novos.

## Defesas contra tentativas de senha

Atende aos requisitos 6.1.1 e 6.3.1 do ASVS 5.0. As defesas são estas, em camadas:

1. **Sem cadastro público** (`enable_signup: false`). Só entra quem recebeu um link de uso único. O código do link tem 256 bits, vale por 72 horas e é guardado só como resumo: não há o que adivinhar.
2. **Senhas difíceis de adivinhar** (D63). Pelo menos 10 caracteres e nenhuma das 9.126 senhas mais usadas. Uma lista de senhas vazadas perde a maior parte do efeito.
3. **Limite por endereço IP no serviço de contas.** Valores do Supabase: 300 entradas e 300 conferências de código a cada 5 minutos por endereço IP, e 150 renovações de sessão (`supabase/config.jsonc`; no projeto remoto, em **Authentication → Rate Limits**).
4. **Código de segurança na entrada** (TOTP), opcional para todos e recomendado para a administração e a coordenação. Com ele, a senha sozinha não basta.
5. **Limite por pessoa na troca de senha.** A conferência da senha atual parte do servidor da plataforma. Por isso, o limite por IP do item 3 valeria para todas as pessoas juntas. A plataforma conta as recusas de cada pessoa: 5 em 15 minutos suspendem a troca.
6. **PIN do aparelho.** O PIN do aplicativo de coleta protege os dados guardados no aparelho, não a conta. Ver os limites conhecidos abaixo.

**Sem bloqueio de conta.** Errar a senha não bloqueia a conta, de propósito: bloquear permitiria a qualquer pessoa, só com o e-mail de alguém da equipe, impedi-la de trabalhar em campo (bloqueio malicioso). A suspensão do item 5 atinge só a troca de senha, e só quem já tem a sessão aberta. Entrar continua possível.

**Recomendação ao coordenador.** A equipe é pequena, e entra de poucos lugares. Reduzir as entradas por IP no projeto remoto para 30 a cada 5 minutos ainda deixa folga para seis pessoas no mesmo escritório e corta o volume de um ataque por um único endereço. Fica a critério do coordenador, por ser configuração do projeto remoto.

## Prazos de correção de dependências

Atende aos requisitos 15.1.1 e 15.2.1 do ASVS 5.0. O prazo conta a partir da publicação de uma versão corrigida. A gravidade é a do aviso (CVSS ou classificação do GitHub). O risco real na plataforma pode reduzir a urgência, desde que a redução fique registrada.

| Gravidade | Dependência de produção | Só de desenvolvimento ou build |
|---|---|---|
| Crítica | 2 dias úteis | 30 dias |
| Alta | 7 dias | 30 dias |
| Moderada | 30 dias | na revisão seguinte, até 90 dias |
| Baixa | na revisão seguinte, até 90 dias | na revisão seguinte, até 90 dias |

- **Sem versão corrigida:** em até 7 dias, avaliar se o trecho vulnerável é alcançável na plataforma. Se não for, registrar a exceção abaixo, com a justificativa, e revê-la a cada 30 dias ou a cada fase. Se for, contornar: desligar o recurso, trocar a biblioteca ou filtrar a entrada.
- **Atualização geral:** a cada fase, ou a cada três meses na operação, atualizar as dependências diretas para a versão estável mais recente compatível e rodar todos os testes.
- **Como se fica sabendo:** a integração contínua audita a cada envio, e a tarefa semanal (`auditoria-semanal.yml`) audita toda segunda-feira, mesmo sem envio. A falha chega por e-mail a quem cuida do repositório.

## Pendências que dependem do coordenador

1. ~~Desligar o cadastro público no projeto remoto~~ — feito pelo coordenador em 27/12/2026.
2. ~~Conferir a região das funções~~ — a API responde em `gru1` (São Paulo).
3. Ligar as tarefas do banco: gerar a chave do age, guardá-la fora do GitHub e criar o segredo e as variáveis (`docs/operacao/copia-do-banco.md`).
4. Testar a restauração da cópia num projeto novo e vazio do Supabase, criado pelo coordenador.
5. Conferir, no projeto remoto, os limites de **Authentication → Rate Limits** (seção "Defesas contra tentativas de senha").
6. Depois de publicar, repetir a conferência dos cabeçalhos (`asvs-nivel1.md`, última seção).

## Exceção registrada na auditoria de dependências

| Vulnerabilidade | Pacote | Situação | Justificativa |
|---|---|---|---|
| CVE-2026-137940 | Pillow 13.0.0 (dependência indireta do Matplotlib) | Sem versão corrigida publicada em 27/12/2026 | Afeta `ImageMath` (divisão e módulo) com imagens TIFF não confiáveis. A plataforma não usa `ImageMath` nem abre TIFF de terceiros. Revisar a cada fase e remover a exceção quando houver correção. |

Fora da exceção: em 28/12/2026, `npm audit` com as dependências de desenvolvimento acusa um ReDoS moderado no `semver` 7.0.0 a 7.8.5 (GHSA-rfgr-cjwv-66j6), usado pelo `@serwist/turbopack` só durante o build, ainda sem correção. Ele não chega à produção, e a CI, que audita só as dependências de produção a partir do nível alto, não o acusa. Revisto na Fase 5 (28/12/2026): continua sem correção e só no build; as dependências de produção não têm vulnerabilidades conhecidas (`npm audit --omit=dev`: 0; `pip-audit`: nenhuma além da exceção do Pillow). As bibliotecas novas da Fase 5 (XlsxWriter na produção; openpyxl só nos testes) entraram na auditoria.

Revisto na Fase 6 (28/12/2026), já pelos prazos da seção "Prazos de correção de dependências":

- Pillow: ainda sem versão corrigida (`pip-audit` não aponta correção). O trecho afetado continua fora de alcance: a plataforma só chega ao Pillow pelo Matplotlib, ao gravar os gráficos em PNG, e não usa `ImageMath` nem abre TIFF. A exceção continua, e será revista a cada 30 dias.
- `semver` (moderada, só no build): continua sem correção e fora da produção, dentro do prazo de 90 dias das dependências de desenvolvimento.
- Produção: `npm audit --omit=dev` sem vulnerabilidades; `pip-audit` sem outras além da do Pillow.

## Limites conhecidos (por desenho)

- A prova da Fase 0 (`/coleta/teste`) não cifra os seus dados de teste. O aplicativo de coleta (`/coleta`) cifra tudo desde a Fase 3 (D22, ADR 0008).
- Um PIN de 6 números tem 1 milhão de combinações: quem copiar o banco do aparelho pode testá-las fora dele. As iterações encarecem cada tentativa, mas não impedem o ataque. A biometria com PRF não tem esse limite; onde ela não existe, o PIN protege contra o uso casual, não contra a perícia do aparelho.
- Sem rede, a revogação de um aparelho não o alcança; vale no contato seguinte.
- A limpeza dos dados do navegador pelo próprio usuário apaga o que ainda não foi enviado. Mitigação: aviso sem internet (D21) e cópia de segurança cifrada com a chave pública da pesquisa (D20), ambos implantados.
- O servidor de imagens do OpenStreetMap recebe o endereço IP de quem abre o mapa e as áreas vistas (não os pontos nem os números da pesquisa). Para retirar até isso, basta trocar o fornecedor de imagens (ADR 0009).
- A rota `/api/v1/diagnostico/partida` continua pública: devolve só a idade do processo e o número de pedidos atendidos, para a medição da partida a frio. A `/bibliotecas` é só da administração desde a Fase 6 (D65). A documentação da API (`/api/v1/docs`) também é pública: o código é aberto, e ela não mostra dados nem segredos.
- A CSP aceita scripts embutidos na página (`'unsafe-inline'`), porque o Next.js os usa para hidratar as telas estáticas, e um *nonce* obrigaria a gerar cada página a cada pedido, o que tiraria a coleta do ar sem internet (ADR 0011). As demais diretivas continuam restritas, e a interface não insere HTML vindo de fora (`asvs-nivel1.md`, 1.2.1).
- A cópia semanal do banco não leva as fotos, os áudios e os vídeos do Storage, as configurações do serviço de contas nem as variáveis da Vercel, inclusive a `CHAVE_PSEUDONIMIZACAO` (D60). Ela deve ser guardada à parte, longe da chave do age.
- Os links temporários do Storage levam uma assinatura no endereço: valem 10 minutos para um arquivo, ou uma vez, no envio (D64).
- O servidor confere o tipo declarado e o tamanho das mídias, não os primeiros bytes do arquivo. Ele nunca abre as mídias (D64).
