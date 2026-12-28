# ADR 0011 — Endurecimento: política de conteúdo sem *nonce*, cópia cifrada do banco, carga tardia, gravação coalescida e regras de senha

- **Situação:** aceita na Fase 6 (28/12/2026); sujeita à validação do coordenador (decisões D59 a D67).
- **Contexto:** a Fase 6 fecha o protótipo com três exigências.
  - **Revisão de segurança** pelo nível 1 do ASVS 5.0 (OWASP, 2025), com cabeçalhos e CSP.
  - **Cópia do banco e projeto ativo:** cópia semanal cifrada e uma tarefa que impede o Supabase gratuito de pausar o projeto.
  - **Metas de desempenho** da seção 8.4 do plano.

  A revisão está em `docs/asvs-nivel1.md`, e as medições, em `docs/fase-6.md`. Este registro guarda as decisões de arquitetura que saíram delas.
- **Decisões:**
  1. **CSP sem *nonce*, com `'unsafe-inline'` só em scripts e estilos** (D59). O Next.js põe scripts embutidos em toda página para hidratar as telas. Há três saídas, e a documentação do Next.js 16.5 descreve todas (VERCEL, 2026h):
     - ***Nonce*:** "you must use dynamic rendering to add nonces". Cada página seria gerada a cada pedido. As telas da coleta deixariam de ser arquivos estáticos guardados pelo service worker, e o aplicativo não abriria sem internet. A partida a frio da API também passaria a pesar em toda página.
     - **Integridade de sub-recursos (SRI, experimental):** testada nesta fase. Ela marca os arquivos de script, mas não os scripts embutidos. Com `script-src 'self'`, o navegador bloqueou a hidratação em todas as páginas, e a opção foi retirada.
     - **Sem *nonce*:** é a forma que a própria documentação mostra para quem não precisa deles.

     Ficou a terceira. As demais diretivas são restritas:
     - `default-src 'self'`;
     - conexões só com o próprio site e o Supabase;
     - imagens só do próprio site, de `data:`, de `blob:` e do OpenStreetMap;
     - `object-src 'none'`, `base-uri 'none'`, `form-action 'self'` e `frame-ancestors 'none'`;
     - `upgrade-insecure-requests` fora do ambiente local.

     O risco que sobra, um script injetado, depende de uma falha de codificação da saída. A revisão não achou nenhuma (`asvs-nivel1.md`, 1.2.1 e 3.2.2). A API tem política própria, `default-src 'none'`, porque só devolve dados.
  2. **Cópia semanal do banco cifrada com age** (D60). O Supabase gratuito não tem cópias automáticas, e a documentação recomenda exportações periódicas (SUPABASE, 2026b; plano, seção 5.3). Uma tarefa do GitHub Actions copia, todo domingo, os papéis, o esquema e os dados, pelo procedimento da documentação do Supabase (SUPABASE, 2026e). Ela confere a soma SHA-256 de cada parte e cifra o pacote com o age (VALSORDA, 2026).
     - **Chaves:** o GitHub guarda só a chave pública (variável `DESTINATARIO_AGE`). A chave privada fica fora dele, em dois lugares desconectados.
     - **Guarda:** a cópia cifrada fica como artefato da tarefa por 90 dias, o máximo de um repositório público (GITHUB, 2026b).
     - **Por que o age:** formato pequeno e especificado, um único programa e nenhuma configuração.
     - **Teste:** a restauração foi testada num segundo Supabase local, vazio. As contagens e as permissões ficaram idênticas, mas só depois de uma correção. Sem ela, a restauração devolvia aos papéis públicos (`anon`, `authenticated`) os privilégios que a migração da Fase 0 revoga. Por isso, `scripts/privilegios_apos_restaurar.sql` os revoga de novo, na mesma transação. O mesmo script interrompe a restauração se algum papel público ainda alcançar uma tabela ou se alguma tabela estiver sem segurança em nível de linha.
     - **O que fica de fora:** as mídias do Storage. A documentação do Supabase avisa que só os metadados do Storage são copiados.
  3. **Tarefa diária que mantém o projeto ativo** (D61). O Supabase gratuito pausa o projeto depois de uma semana sem atividade (SUPABASE, 2026a). Uma consulta diária de contagem basta. As duas tarefas só rodam com a variável `TAREFAS_DO_BANCO=ligadas`. Os *forks* e o repositório recém-transferido não tentam nada sem as credenciais.
     - **Conexão:** as duas usam o *pooler* do Supabase em modo sessão. A conexão direta só aceita IPv6 no plano gratuito, e o GitHub Actions usa IPv4 (SUPABASE, 2026f). O endereço leva `sslmode=require`.
     - **Atenção:** o GitHub desliga as tarefas agendadas de um repositório público depois de 60 dias sem atividade (GITHUB, 2026a).
  4. **Carga tardia** (FOWLER, 2002) onde o primeiro uso pode esperar.
     - **Na interface:** o cliente do serviço de contas (`@supabase/auth-js`), as telas do aplicativo de coleta além da primeira (`next/dynamic`) e o módulo de sincronização. O service worker guarda esses pedaços como os demais, e eles continuam disponíveis sem internet (teste `coleta-campo`).
     - **Na API:** o SciPy, por um representante (`_StatsTardio`, em `backend/app/analise/calculos.py`) que o importa no primeiro uso. Listar as técnicas deixou de carregar SciPy e Matplotlib (teste em `test_diagnostico.py`). O corpo das funções não mudou, e o script de análise baixado continua igual.
  5. **Gravação coalescida, "o último vence"**, sobre a fila serial (ADR 0008). Durante a digitação, cada tecla pedia uma gravação cifrada, e as gravações se enfileiravam: a mediana chegou a 185 ms. `coalescer`, em `frontend/lib/coleta/fila.ts`, guarda só o valor pendente mais novo de cada formulário. Os pedidos que chegam enquanto a fila trabalha recebem a mesma promessa e viram uma gravação só. A ordem e a atomicidade da fila serial continuam valendo.
  6. **Senhas e sessões** (D63).
     - **Regras no servidor** (`backend/app/dominio/senhas.py`): pelo menos 10 caracteres e no máximo 72 bytes, o limite do bcrypt que o serviço de contas usa (GO AUTHORS, 2026; OWASP, 2026). Ficam de fora o próprio e-mail e as 9.126 senhas mais usadas.
     - **Troca pela própria pessoa:** pede a senha atual e encerra todas as sessões, inclusive as dos aparelhos de coleta. O serviço de contas já encerra todas ao trocar a senha (observado: 2 sessões antes, nenhuma depois). A plataforma o garante também por conta própria, para não depender desse comportamento.
     - **Limite de tentativas:** 5 recusas da senha atual em 15 minutos suspendem a troca. A conferência parte do servidor, e o limite por IP do serviço de contas valeria para todos juntos. A recusa é devolvida, e não levantada, para que a transação grave a auditoria. A linha da pessoa é travada durante a conferência, para que pedidos simultâneos também contem.
     - **Saída:** um Observador (GAMMA et al., 1994) inscrito no evento de saída do cliente de contas apaga as análises guardadas na aba, por qualquer caminho de saída.
     - **Adaptador:** `backend/app/supabase_auth.py` é o Adaptador (GAMMA et al., 1994) da plataforma para a interface HTTP do serviço de contas. As rotas não conhecem endereços nem códigos de resposta dele.
  7. **Rotas abertas** (D65). Sem sessão, respondem só a saúde, a configuração pública, os links de uso único, a situação do aparelho e `/diagnostico/partida`. Um teste falha se outra rota responder sem sessão (`test_toda_rota_tem_dono`). `/diagnostico/bibliotecas` passou a ser só da administração, porque obriga o processo a carregar as bibliotecas científicas. A documentação da API continua pública, fora da CSP da API, que bloquearia a página dela.
  8. **Prazos de correção e auditoria semanal** (D66). Os prazos por gravidade estão em `docs/seguranca.md`. A auditoria das dependências passou a rodar também toda semana, para que uma vulnerabilidade publicada sem envio novo ao repositório não passe despercebida.
- **Padrões de projeto (D33):**
  - Carga tardia (FOWLER, 2002), na interface e no representante do SciPy;
  - Fila serial com coalescência, "o último vence";
  - Observador, na limpeza da aba ao sair;
  - Adaptador, no acesso ao serviço de contas;
  - Método-modelo, na restauração: `restaurar_copia.sh` fixa a ordem dos passos (decifrar, conferir, restaurar e revogar), e só o modo de rodar o `psql` muda (local ou no Docker).
- **Consequências:**
  - (+) A coleta continua estática e abre sem internet, com CSP.
  - (+) A cópia do banco não depende do plano pago, e ninguém lê o conteúdo dela sem a chave privada.
  - (+) A primeira carga da coleta transfere 259,6 KB, contra 302,7 KB antes, sob 4G lento.
  - (+) A gravação durante a digitação ficou abaixo de 100 ms.
  - (−) O `'unsafe-inline'` nos scripts tira da CSP a defesa contra scripts injetados. Ela fica nas demais diretivas e na codificação da saída.
  - (−) A cópia não leva as mídias. Enquanto não houver cópia do Storage, perder o projeto é perder as fotos, os áudios e os vídeos.
  - (−) A restauração e a guarda da chave do age dependem de uma pessoa. O passo a passo está em `docs/operacao/copia-do-banco.md`.
  - (−) Trocar a senha também desconecta os aparelhos de coleta. A pessoa entra de novo em cada um, com internet. O que estava guardado no aparelho não se perde.

## Referências

FOWLER, M. **Patterns of enterprise application architecture**. Boston: Addison-Wesley, 2002.

GAMMA, E.; HELM, R.; JOHNSON, R.; VLISSIDES, J. **Design patterns**: elements of reusable object-oriented software. Reading: Addison-Wesley, 1994.

GITHUB. **Disabling and enabling a workflow**. 2026a. Disponível em: <https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows>. Acesso em: 28 dez. 2026.

GITHUB. **Configuring the retention period for GitHub Actions artifacts and logs in your organization**. 2026b. Disponível em: <https://docs.github.com/en/organizations/managing-organization-settings/configuring-the-retention-period-for-github-actions-artifacts-and-logs-in-your-organization>. Acesso em: 28 dez. 2026.

GO AUTHORS. **Package bcrypt** (golang.org/x/crypto/bcrypt). 2026. Disponível em: <https://pkg.go.dev/golang.org/x/crypto/bcrypt>. Acesso em: 28 dez. 2026.

OWASP. **Application Security Verification Standard 5.0**. 2025. Disponível em: <https://github.com/OWASP/ASVS/tree/master/5.0/en>. Acesso em: 28 dez. 2026.

OWASP. **Password storage cheat sheet**. OWASP Cheat Sheet Series, 2026. Disponível em: <https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html>. Acesso em: 28 dez. 2026.

SUPABASE. **Pricing**. 2026a. Disponível em: <https://supabase.com/pricing>. Acesso em: 28 dez. 2026.

SUPABASE. **Database backups**. 2026b. Disponível em: <https://supabase.com/docs/guides/platform/backups>. Acesso em: 26 dez. 2026.

SUPABASE. **Backup and restore using the CLI**. 2026e. Disponível em: <https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore>. Acesso em: 28 dez. 2026.

SUPABASE. **Connect to your database**. 2026f. Disponível em: <https://supabase.com/docs/guides/database/connecting-to-postgres>. Acesso em: 28 dez. 2026.

VALSORDA, F. **age**: a simple, modern and secure file encryption tool. Versão 1.4.0. 2026. Disponível em: <https://github.com/FiloSottile/age>. Acesso em: 28 dez. 2026.

VERCEL. **How to set a Content Security Policy (CSP) for your Next.js application**. Next.js 16.5 documentation, 2026h. Documentação do pacote instalado (`node_modules/next/dist/docs/app/guides/content-security-policy.md`), consultada em: 28 dez. 2026.
