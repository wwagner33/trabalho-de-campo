# Revisão de segurança pelo nível 1 do OWASP ASVS 5.0

Entrega 1 da Fase 6 (plano, seção 9.3). Critério de aceite: "nenhum requisito aplicável do nível 1 do ASVS fica pendente sem justificativa".

- **Data:** 28/12/2026.
- **Versão revista:** ramo `fase-6-piloto`, no ambiente local (Supabase local e build de produção do Next.js), mais a publicação atual na Vercel para TLS, HSTS e arquivos expostos.
- **Roteiro:** os 70 requisitos de nível 1 do ASVS 5.0, lidos nos capítulos V1 a V17 do repositório oficial (OWASP, 2025). Os capítulos V16 (registros e erros) e V17 (WebRTC) não têm requisito de nível 1.
- **Situações:**
  - **Atende**: o requisito é cumprido, e a evidência está indicada.
  - **Atende, com justificativa**: o requisito é cumprido em parte, e o desvio está justificado.
  - **Não se aplica**: a plataforma não tem o recurso de que o requisito trata.

## Resultado

| Situação | Requisitos |
|---|---|
| Atende | 58 |
| Atende, com justificativa | 2 (5.2.2 e 14.2.1) |
| Não se aplica | 10 |
| Pendente | 0 |

Correções feitas durante a revisão, todas nesta fase:

1. troca de senha pela própria pessoa, com a senha atual (6.2.2 e 6.2.3);
2. senhas muito usadas recusadas (6.2.4);
3. limite por pessoa para tentativas com a senha atual errada (6.3.1);
4. limite de 72 bytes, porque a senha é recusada e não cortada (6.2.8);
5. HSTS e CSP próprios da API, e CSP na interface (3.4.1, e mais o 3.4.3 do nível 2);
6. análises da aba apagadas ao sair (14.3.1);
7. teste que mostra o fim da sessão na hora da saída (7.4.1);
8. política de prazos de correção de dependências, com auditoria semanal (15.1.1 e 15.2.1).

## V1 — Codificação e sanitização

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 1.2.1 | Codificação da saída conforme o contexto (HTML, atributos, CSS, cabeçalhos) | Atende | A interface é React, que escreve texto como nó de texto. Não há `dangerouslySetInnerHTML`, `innerHTML` nem `new Function` no código da aplicação (busca em `frontend/app`, `components` e `lib`). Os PDFs (fpdf2) recebem texto, não HTML. Nos cabeçalhos, o nome de arquivo do `Content-Disposition` só leva letras ASCII, números e hífens (`backend/app/analise/exportar.py`). |
| 1.2.2 | URLs dinâmicas codificadas, e só protocolos seguros | Atende | Os endereços montados pela interface levam apenas identificadores UUID e caminhos fixos. O endereço-base dos links de mídia na exportação é validado como `http` ou `https` (`AnyHttpUrl`, em `backend/app/api/analise.py`). Nenhum link digitado por alguém vira `href`. |
| 1.2.3 | Codificação ao montar JavaScript ou JSON | Atende | O JSON é sempre produzido por `JSON.stringify` ou pelo codificador do FastAPI. O script de análise baixado só leva os textos da pesquisa em linhas de comentário (`backend/app/analise/script.py`, ADR 0010). |
| 1.2.4 | Consultas parametrizadas | Atende | SQLAlchemy `text()` com parâmetros nomeados. As poucas f-strings em SQL só interpolam constantes do módulo (listas de colunas e trechos fixos), marcadas com `# noqa: S608`. O Ruff roda com as regras de segurança `S` (`backend/ruff.toml`). |
| 1.2.5 | Sem injeção de comandos do sistema | Atende | O código da aplicação não chama o sistema operacional (sem `subprocess` nem `os.system` em `backend/app`). Os scripts de `scripts/` são rodados pela operação, com argumentos fixos. |
| 1.3.1 | HTML de editores sanitizado | Não se aplica | Não há editor de HTML. O Markdown do formulário é convertido em campos estruturados e mostrado como texto (ADR 0007). |
| 1.3.2 | Sem `eval` ou execução dinâmica | Atende | Não há `eval`, `exec` nem `new Function`. As condições (`se=`) passam por um analisador próprio, de gramática fechada, igual no TypeScript e no Python (`frontend/lib/formulario/condicao.ts`, `compartilhado/casos-condicoes.json`). |
| 1.5.1 | Leitor de XML sem entidades externas | Não se aplica | A plataforma não lê XML vindo de fora. O XLSX só é escrito (XlsxWriter), e o SVG dos gráficos é gerado pelo Matplotlib e mostrado como imagem. |

## V2 — Validação e regras de negócio

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 2.1.1 | Regras de validação documentadas | Atende | As regras estão nas seções 6.2.1 e 6.2.3 do plano (tipos, limites, máscaras e condições), em `compartilhado/` (casos comuns às duas linguagens) e nos esquemas da API (`backend/app/api/esquemas.py`). Mídias: tipos e tamanhos em `backend/app/armazenamento.py`. Senhas: `backend/app/dominio/senhas.py`. |
| 2.2.1 | Validação positiva (listas permitidas, padrões, faixas) | Atende | Os modelos Pydantic recusam campos não previstos (`extra="forbid"`) e definem tamanhos, UUIDs e listas fechadas (`Literal`). As respostas são conferidas contra a versão do formulário. As mídias, contra uma lista de tipos permitidos. |
| 2.2.2 | Validação na camada confiável | Atende | O servidor repete toda validação. A do aplicativo é só conveniência. Mesmos casos nas duas pontas: `backend/tests/test_dominio.py` e `frontend/tests/unit/`. |
| 2.3.1 | Passos do fluxo na ordem, sem pular | Atende | O link de acesso vale uma vez e precisa vir antes da senha. Com o código de segurança ligado, a API exige `aal2` (`backend/app/sessao.py`), e tentar pular a etapa volta para a entrada (teste "com o código de segurança ativado, a senha sozinha não basta", `frontend/tests/e2e/gestao.spec.ts`). O aparelho precisa ser habilitado antes de sincronizar. |

## V3 — Segurança da interface web

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 3.2.1 | Respostas não interpretadas em contexto errado | Atende | A API responde com `nosniff` e `Content-Security-Policy: default-src 'none'` (`backend/app/principal.py`, `backend/tests/test_saude.py`). Os arquivos baixados saem com `Content-Disposition: attachment`. As mídias ficam em baldes privados do Storage, em outro domínio, com lista de tipos por balde. Os gráficos são `<img>` com endereço `data:`, em que o navegador não executa scripts. |
| 3.2.2 | Texto mostrado como texto | Atende | O React escreve tudo como nó de texto; ver 1.2.1. |
| 3.3.1 | Cookies com `Secure` e prefixo | Não se aplica | A plataforma não grava cookies. A sessão fica no armazenamento local do cliente do serviço de contas e segue no cabeçalho `Authorization`. |
| 3.4.1 | HSTS de pelo menos um ano em todas as respostas | Atende | A interface envia `max-age=63072000; includeSubDomains` (`frontend/next.config.ts`), e a API também (`backend/app/principal.py`). Na publicação atual, a Vercel já envia `max-age=63072000; includeSubDomains; preload` na página e na API (conferido em 28/12/2026). |
| 3.4.2 | CORS com origem fixa ou lista permitida | Não se aplica | A interface e a API estão no mesmo endereço (`vercel.json`), e a API não envia `Access-Control-Allow-Origin`. |
| 3.5.1 | Pedidos de outra origem conferidos | Atende | A autenticação vai no cabeçalho `Authorization`, que o navegador nunca envia sozinho. Por isso, um site de terceiros não consegue fazer um pedido em nome da pessoa (não há cookie de sessão). |
| 3.5.2 | Funções sensíveis não chamáveis sem a verificação prévia do CORS | Atende | Um pedido sem verificação prévia não pode levar o cabeçalho `Authorization`, e a API recusa pedidos sem ele (401). |
| 3.5.3 | Funções sensíveis com métodos não seguros | Atende | Toda mudança usa POST, PUT, PATCH ou DELETE. Das 26 rotas GET, só uma grava algo: a que mostra um formulário com dados identificados registra quem o viu (auditoria). |

O requisito 3.4.3 (CSP), do nível 2, também foi implantado; a justificativa do `'unsafe-inline'` nos scripts está no ADR 0011.

## V4 — API e serviços web

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 4.1.1 | `Content-Type` correto, com `charset` quando cabe | Atende | JSON sai como `application/json`, tipo que não define o parâmetro `charset` e é sempre UTF-8 (BRAY, 2017). O Markdown sai como `text/markdown; charset=utf-8`. PDF, PNG, ZIP e XLSX saem com os seus tipos. |
| 4.4.1 | WebSocket com TLS | Não se aplica | Não há WebSocket: o monitoramento consulta a API a cada 30 s (ADR 0009). |

## V5 — Arquivos

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 5.2.1 | Só arquivos de tamanho tratável | Atende | Limites por tipo: imagem 10 MB, áudio 10 MB, vídeo 20 MB, com cota por pesquisa, e documento 10 MB. A cópia de segurança vai até 50 MB. Os limites são conferidos antes de gravar o registro e de novo no Storage (`file_size_limit` do balde, em `backend/app/armazenamento.py`). Respostas da análise: até 4 MB e 50 mil formulários. |
| 5.2.2 | Extensão conferida contra o conteúdo | Atende, com justificativa | O servidor confere o tipo declarado contra a lista permitida, e o tipo e o tamanho guardados no Storage antes de confirmar a mídia. Ele não lê os primeiros bytes do arquivo. O ASVS admite, no nível 1, concentrar a conferência nos arquivos usados em decisões de negócio ou de segurança. As mídias são registro para pessoas: o servidor não as abre, não as converte nem gera miniaturas. Elas ficam em balde privado, em outro domínio, e só abrem por link temporário. Recomendação: conferir a assinatura do arquivo se o servidor passar a processar mídias. |
| 5.3.1 | Arquivos enviados não executados no servidor | Atende | Os arquivos vão para o Storage do Supabase, nunca para o sistema de arquivos da aplicação; o Storage não executa arquivos. |
| 5.3.2 | Caminhos montados com dados confiáveis | Atende | O caminho no Storage só leva identificadores UUID (`caminho_midia`, em `backend/app/coleta.py`). Nomes de arquivo vindos do aparelho não entram no caminho. |

## V6 — Autenticação

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 6.1.1 | Documentação das defesas contra tentativas em massa, sem bloqueio malicioso de contas | Atende | `docs/seguranca.md`, seção "Defesas contra tentativas de senha" (nesta fase). |
| 6.2.1 | Senha com pelo menos 8 caracteres | Atende | São exigidos 10 caracteres no serviço de contas (`minimum_password_length`) e na plataforma (`backend/app/dominio/senhas.py`). O ASVS recomenda 15. A plataforma fica nos 10 porque a equipe de campo digita no celular e a lista de senhas comuns compensa em parte (D63). |
| 6.2.2 | A pessoa pode trocar a senha | Atende | `POST /api/v1/eu/senha` e cartão "Senha" em "Meu perfil" (nesta fase). Testes: `backend/tests/test_contas.py` e `frontend/tests/e2e/gestao.spec.ts`. |
| 6.2.3 | A troca pede a senha atual e a nova | Atende | A senha atual é conferida no serviço de contas antes da troca. |
| 6.2.4 | Senha conferida contra pelo menos as 3 mil mais comuns | Atende | São 9.126 senhas de 10 caracteres ou mais, tiradas das 100 mil mais comuns da lista do NCSC (MIESSLER; HADDIX; HUGO, 2026). A comparação ignora maiúsculas e minúsculas. Ela vale na criação pelo link e na troca. |
| 6.2.5 | Sem regras de composição | Atende | Não há exigência de tipos de caractere (`password_requirements` vazio; `senhas.py` só confere tamanho, lista e e-mail). |
| 6.2.6 | Campo de senha mascarado | Atende | Todos os campos de senha são `type="password"`. |
| 6.2.7 | Colar e gerenciadores de senha permitidos | Atende | Nada impede colar. Os campos têm `autocomplete="current-password"` ou `"new-password"`. |
| 6.2.8 | Senha conferida exatamente como digitada | Atende | A senha segue sem alteração para o serviço de contas, que a guarda com bcrypt (`$2a$` em `auth.users`) pelo pacote do Go (SUPABASE, 2026g). O bcrypt opera sobre no máximo 72 bytes, e a OWASP recomenda limitar a senha a esse tamanho (OWASP, 2026; GO AUTHORS, 2026). Por isso, a plataforma recusa uma senha mais longa com uma mensagem clara, em vez de cortá-la ou de deixar o serviço de contas falhar. |
| 6.3.1 | Defesas contra tentativas em massa, como documentado | Atende | Ver 6.1.1. Inclui o limite novo: 5 recusas da senha atual em 15 minutos suspendem a troca (`backend/app/api/contas.py`, teste em `test_contas.py`). |
| 6.3.2 | Sem contas padrão | Atende | Não há contas com nome ou senha padrão. A primeira administração é criada por `scripts/criar_admin.py`, que gera um link de uso único. Os papéis `anon` e `authenticated` do Supabase não têm privilégio nas tabelas. |
| 6.4.1 | Códigos iniciais aleatórios, de vida curta e uso único | Atende | O código do link tem 256 bits (`secrets.token_urlsafe(32)`) e é guardado só como SHA-256. Ele vence em 72 h e vale uma vez (`backend/app/convites.py`). Ele não é senha: a pessoa escolhe a sua. |
| 6.4.2 | Sem dicas de senha nem perguntas secretas | Atende | Não há. |

## V7 — Sessões

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 7.2.1 | Token conferido no servidor | Atende | A API confere a assinatura do token e a existência da sessão no banco a cada pedido (`backend/app/sessao.py`). |
| 7.2.2 | Tokens dinâmicos, não chaves fixas | Atende | O token é emitido por sessão pelo serviço de contas (1 h, com renovação). O aparelho de coleta tem uma credencial própria, aleatória e revogável. |
| 7.2.3 | Tokens de referência com pelo menos 128 bits de um gerador seguro | Atende | Os tokens de renovação são do serviço de contas. O segredo do aparelho e o código do link têm 256 bits (`secrets.token_urlsafe(32)`) e ficam guardados só como resumo. |
| 7.2.4 | Token novo a cada entrada | Atende | Cada entrada cria uma sessão nova no serviço de contas. A troca de senha encerra todas as sessões. |
| 7.4.1 | Sessão encerrada não volta a valer | Atende | Sair encerra a sessão no serviço de contas, e a API recusa na hora o token dela, mesmo antes de ele vencer, porque confere a sessão no banco (teste novo `test_sair_invalida_o_token_na_hora`). |
| 7.4.2 | Desativar a conta encerra as sessões | Atende | A desativação encerra as sessões e cancela os links (`convites.encerrar_sessoes`, com teste). |

## V8 — Autorização

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 8.1.1 | Regras de acesso documentadas | Atende | Plano, seção 5.6, e matriz de permissões em `backend/app/dominio/permissoes.py`. |
| 8.2.1 | Acesso a funções só com permissão explícita | Atende | Toda rota exige sessão e confere a ação na matriz (`exigir`). A matriz é testada rota por rota (`backend/tests/test_pesquisas.py`). |
| 8.2.2 | Acesso a dados só com permissão sobre o item | Atende | A API confere se a pessoa é membro da pesquisa e se o objeto é dela quando cabe: formulários do coletor, mídias, aparelhos. Teste "quem não é membro não abre a pesquisa" (`gestao.spec.ts`). |
| 8.3.1 | Autorização na camada confiável | Atende | Tudo passa pela API. O navegador não consulta o banco: segurança em nível de linha ligada, e os papéis públicos não têm privilégios. A interface esconde botões só por conveniência. |

## V9 — Tokens autocontidos

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 9.1.1 | Assinatura conferida antes de usar o conteúdo | Atende | PyJWT confere a assinatura com as chaves públicas do projeto (`backend/app/sessao.py`). |
| 9.1.2 | Só algoritmos permitidos, sem `none` | Atende | `algorithms=["ES256", "RS256"]`. |
| 9.1.3 | Chaves só de fonte confiável | Atende | As chaves vêm só do endereço JWKS do projeto configurado. Os cabeçalhos `jku`, `x5u` e `jwk` não são usados. |
| 9.2.1 | Token aceito só dentro da validade | Atende | `exp` é obrigatório e conferido, com tolerância de 10 s; `nbf`, quando presente, também. `aud`, `iss` e `session_id` são obrigatórios. |

## V10 — OAuth e OIDC

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 10.4.1 a 10.4.5 | Regras para servidores de autorização OAuth | Não se aplica (5 requisitos) | A plataforma não é servidor de autorização OAuth: não emite códigos de autorização nem atende aplicativos de terceiros. A entrada usa a interface do próprio serviço de contas. O nome `grant_type=password` do pedido é dessa interface, não uma concessão dada a terceiros. Mesmo assim, o serviço de contas gira os tokens de renovação e detecta reúso (`enable_refresh_token_rotation`), a alternativa que o 10.4.5 aceita nos níveis 1 e 2. |

## V11 — Criptografia

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 11.3.1 | Sem ECB nem PKCS#1 v1.5 | Atende | A cifra é AES-GCM. A chave da cópia de segurança é envolvida com RSA-OAEP (ADR 0008). |
| 11.3.2 | Só cifras e modos aprovados | Atende | AES-256-GCM pela WebCrypto (`frontend/lib/coleta/cifra.ts`). TLS a cargo da Vercel e do Supabase. |
| 11.4.1 | Só funções de resumo aprovadas; MD5 nunca | Atende | Usados: SHA-256 (códigos, segredos e integridade de arquivos), HMAC-SHA-256 (pseudonimização), HKDF-SHA-256 e PBKDF2-HMAC-SHA-512. Não há MD5 nem SHA-1 no código da aplicação. O SHA-1 só aparece dentro do TOTP da RFC 6238, feito pelo serviço de contas, e no auxiliar de teste que o imita. |

## V12 — Comunicação segura

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 12.1.1 | Só TLS 1.2 e 1.3 | Atende | Teste de 28/12/2026 com OpenSSL 3.5: a Vercel e o Supabase recusam TLS 1.0 e 1.1 (alerta `protocol_version`) e aceitam 1.2 e 1.3. |
| 12.2.1 | TLS em toda conexão, sem cair para texto aberto | Atende | HTTP redireciona para HTTPS (308), com HSTS e `upgrade-insecure-requests` na CSP publicada. As tarefas do banco no GitHub usam `sslmode=require` (`docs/operacao/copia-do-banco.md`). |
| 12.2.2 | Certificados de confiança pública | Atende | Os certificados da Vercel e do Supabase passam na verificação com a cadeia padrão do sistema (mesmo teste). |

## V13 — Configuração

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 13.4.1 | Sem metadados de controle de versão publicados | Atende | A Vercel publica só o resultado do build. `/.git/HEAD`, `/.git/config` e `/.env.local` respondem 404 (28/12/2026). |

## V14 — Proteção de dados

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 14.2.1 | Dados sensíveis fora do endereço | Atende, com justificativa | O token segue no cabeçalho `Authorization`, e o segredo do aparelho no `X-Aparelho`. O código do link vai no fragmento (`#`), que o navegador não envia ao servidor, e segue no corpo do pedido. Exceção: os links temporários do Storage levam uma assinatura no endereço, como o Supabase os define. A de leitura vale 10 minutos para um único arquivo; a de envio vale uma vez. O `Referrer-Policy: no-referrer` impede que eles vazem para outros sites. Não são tokens de sessão nem chaves. A alternativa, passar as mídias pela API, esbarraria no limite de 4,5 MB do corpo das funções da Vercel (VERCEL, 2026a). |
| 14.3.1 | Dados apagados do navegador ao fim da sessão, mesmo sem servidor | Atende | Ao sair, o cliente do serviço de contas apaga a sessão local antes de chamar a rede. A saída não depende da internet. Um observador apaga as análises guardadas na aba (`frontend/lib/api.ts`, nesta fase). O teste "sair encerra a sessão e apaga da aba o que era da sessão" confere as duas coisas. No aplicativo de coleta, "Sair e apagar os dados" limpa o banco do aparelho. Os dados guardados nele ficam cifrados e travados por PIN ou biometria (ADR 0008). |

## V15 — Codificação e arquitetura seguras

| Requisito | O que pede | Situação | Evidência |
|---|---|---|---|
| 15.1.1 | Prazos de correção de componentes vulneráveis documentados | Atende | `docs/seguranca.md`, seção "Prazos de correção de dependências" (nesta fase). |
| 15.2.1 | Nenhum componente fora dos prazos | Atende | `npm audit --omit=dev` e `pip-audit` sem achados, exceto a exceção registrada do Pillow (sem correção publicada e não alcançável). A auditoria roda a cada envio e, desde esta fase, toda semana (`.github/workflows/auditoria-semanal.yml`). |
| 15.3.1 | Só os campos necessários nas respostas | Atende | As consultas listam as colunas devolvidas (constantes `COLUNAS`). Os dois `select *` ficam no servidor, sem ir para a resposta. Os dados sensíveis saem ocultos para quem não pode vê-los (`backend/app/api/envios.py`). |

## Como repetir a verificação depois de publicar

As Fases 1 a 6 ainda não estão publicadas. Depois da publicação, convém repetir na Vercel o que foi conferido localmente:

```bash
U=https://trabalho-de-campo-ten.vercel.app
curl -sI $U/coleta | grep -i -E "content-security|strict-transport|cross-origin-opener|permissions-policy"
curl -sI $U/api/v1/saude | grep -i -E "content-security|strict-transport|referrer-policy"
curl -s -o /dev/null -w '%{http_code}\n' $U/.git/HEAD   # espera-se 404
```

## Referências

BRAY, T. (ed.). **The JavaScript Object Notation (JSON) data interchange format**. RFC 8259. [S. l.]: IETF, dez. 2017. Disponível em: <https://www.rfc-editor.org/rfc/rfc8259>. Acesso em: 28 dez. 2026.

GO AUTHORS. **Package bcrypt** (golang.org/x/crypto/bcrypt). 2026. Disponível em: <https://pkg.go.dev/golang.org/x/crypto/bcrypt>. Acesso em: 28 dez. 2026.

MIESSLER, D.; HADDIX, J.; HUGO, G. **SecLists**: Passwords/Common-Credentials/100k-most-used-passwords-NCSC.txt. GitHub, 2026. Licença MIT. Disponível em: <https://github.com/danielmiessler/SecLists>. Acesso em: 28 dez. 2026.

OWASP. **Application Security Verification Standard 5.0**. 2025. Capítulos V1 a V17 em: <https://github.com/OWASP/ASVS/tree/master/5.0/en>. Acesso em: 28 dez. 2026.

OWASP. **Password storage cheat sheet**. OWASP Cheat Sheet Series, 2026. Seção "Input limits of bcrypt". Disponível em: <https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html>. Acesso em: 28 dez. 2026.

SUPABASE. **auth**: `internal/crypto/password.go`. GitHub, 2026g. Disponível em: <https://github.com/supabase/auth>. Acesso em: 28 dez. 2026.

VERCEL. **Vercel Functions limits**. 2026a. Disponível em: <https://vercel.com/docs/functions/limitations>. Acesso em: 26 dez. 2026.
