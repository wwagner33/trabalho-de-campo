# Cópia semanal do banco e tarefa que mantém o projeto ativo

Roteiro para o administrador da plataforma. Decisões D60 e D61 do plano; ADR 0011.

## 1. O que as tarefas fazem

| Tarefa (GitHub Actions) | Quando | O que faz |
|---|---|---|
| **Cópia semanal do banco** (`.github/workflows/copia-do-banco.yml`) | Domingo, 3h em Fortaleza, ou quando alguém pedir | Exporta o banco com o `supabase db dump` em três arquivos (papéis, estrutura e dados), como manda a documentação do Supabase (SUPABASE, 2026e); confere cada um com SHA-256; empacota e cifra o pacote para a chave pública do age (VALSORDA, 2026); guarda o arquivo `.tar.gz.age` como artefato da execução por 90 dias |
| **Manter o banco ativo** (`.github/workflows/manter-ativo.yml`) | Todo dia, 6h17 em Fortaleza | Conta as pesquisas no banco. O Supabase pausa o projeto gratuito depois de uma semana sem atividade (SUPABASE, 2026a) |

As duas usam o *pooler* do Supabase em modo sessão, porque a conexão direta ao banco só aceita IPv6 no plano gratuito e o GitHub Actions usa IPv4 (SUPABASE, 2026f).

**O que a cópia não inclui:**

- **os arquivos de mídia** (fotos, áudios, vídeos e cópias de segurança dos aparelhos). O banco guarda só os dados sobre eles; os arquivos ficam no Storage, que tem cópia própria só nos planos pagos. Durante o piloto, com dados fictícios, a perda é aceitável. Antes de uma coleta real, é preciso decidir como copiar o Storage (D60);
- a configuração do serviço de contas, as chaves de API e as variáveis de ambiente da Vercel (SUPABASE, 2026e);
- a chave de pseudonimização (`CHAVE_PSEUDONIMIZACAO`). Guarde uma cópia dela num lugar **diferente** da chave do age (plano, risco R11). Sem ela, os códigos dos formulários novos deixam de se ligar aos dos antigos.

## 2. Ligar as tarefas (uma vez)

1. **Instale o age** no seu computador. No Windows: `winget install --id FiloSottile.age`.
2. **Gere o par de chaves** num terminal: `age-keygen -o chave-copia-do-banco.txt`. O comando mostra a chave pública, que começa com `age1pq1`.
3. **Guarde o arquivo `chave-copia-do-banco.txt` em dois lugares fora do computador do dia a dia**, como um cofre de senhas e um pendrive guardado. Sem esse arquivo, nenhuma cópia abre, nem para você. Ele nunca vai para o GitHub, para o chat ou para o e-mail.
4. No painel do Supabase, abra **Connect** e copie o endereço do **Session pooler** (porta 5432). Troque `[YOUR-PASSWORD]` pela senha do banco. Se a senha tiver `&`, `#`, `?`, `@` ou espaço, use a forma codificada (por exemplo, `%40` no lugar de `@`). Acrescente `?sslmode=require` ao fim do endereço: assim a conexão recusa seguir sem cifra, em vez de tentar sem ela quando a cifra falha (o padrão do PostgreSQL, `prefer`, aceita conexão sem cifra; POSTGRESQL GLOBAL DEVELOPMENT GROUP, 2026).
5. No GitHub, abra o repositório e vá a **Settings → Secrets and variables → Actions**:
   - em **Secrets**, crie `URL_DO_BANCO_SESSAO` com o endereço do passo 4;
   - em **Variables**, crie `DESTINATARIO_AGE` com a chave pública do passo 2 (pública: pode ficar à vista);
   - em **Variables**, crie `TAREFAS_DO_BANCO` com o valor `ligadas`.
6. Em **Actions**, abra **Cópia semanal do banco** e clique em **Run workflow**. Ao fim, a execução mostra o artefato `copia-do-banco-N`. Faça o mesmo com **Manter o banco ativo**.

Para desligar as duas tarefas, mude `TAREFAS_DO_BANCO` para qualquer outro valor.

## 3. Atenção

- **Repositório público.** O GitHub desativa as tarefas agendadas depois de 60 dias sem atividade no repositório (GITHUB, 2026a). Se isso acontecer, reative-as em **Actions**.
- **Falhas.** Quando uma tarefa agendada falha, o GitHub avisa por e-mail quem a programou. Uma falha da tarefa diária pede atenção no mesmo dia: o projeto pode estar perto de ser pausado.
- **Prazo.** Os artefatos de repositório público duram no máximo 90 dias (GITHUB, 2026b). Para guardar uma cópia por mais tempo, baixe o arquivo `.age` e guarde-o com os documentos do projeto. Mesmo guardado fora do GitHub, ele continua cifrado.

## 4. Restaurar a cópia

A restauração vai para um projeto **novo e vazio** do Supabase, sem as migrações aplicadas: a estrutura vem da própria cópia.

1. Crie o projeto no painel do Supabase, na região São Paulo (`sa-east-1`). O plano gratuito permite até 2 projetos ativos.
2. Baixe o artefato da execução desejada (um `.zip` que contém o arquivo `.tar.gz.age`) e extraia-o.
3. Copie o endereço do *Session pooler* do projeto novo, como no passo 4 da seção 2.
4. No Git Bash, na pasta do repositório, rode o comando abaixo. Ele usa o `psql` instalado ou, sem ele, o da imagem `postgres:17` pelo Docker:

   ```bash
   URL_DESTINO='postgresql://postgres.REF-NOVO:SENHA@HOST-DO-POOLER:5432/postgres?sslmode=require' \
     bash scripts/restaurar_copia.sh banco-AAAAMMDDTHHMMSSZ.tar.gz.age chave-copia-do-banco.txt
   ```

   O script abre a cópia, confere as somas SHA-256 e aplica tudo **numa única transação**, com os gatilhos desligados durante a carga dos dados (SUPABASE, 2026e). Ao fim, aplica `scripts/privilegios_apos_restaurar.sql`, que tira dos papéis `anon` e `authenticated` qualquer acesso às tabelas. Num projeto novo, esses papéis recebem acesso a toda tabela criada, e a cópia não traz os `revoke` das migrações. O arquivo confere o resultado: se sobrar algum acesso, ou alguma tabela sem segurança em nível de linha, a restauração inteira é desfeita.
5. Confira no **SQL Editor** do projeto novo se as quantidades batem com as do projeto original:

   ```sql
   select (select count(*) from public.pesquisa) as pesquisas,
          (select count(*) from public.submissao) as formularios,
          (select count(*) from public.submissao_revisao) as revisoes,
          (select count(*) from auth.users) as contas;
   ```

6. Para usar o projeto restaurado, troque na Vercel `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` e `DATABASE_URL` pelos valores dele. As senhas das contas continuam valendo. As chaves de cifra (`CHAVE_CIFRA_PESQUISAS` e `CHAVE_PSEUDONIMIZACAO`) **não mudam**.

**Teste local de 28/12/2026.** A cópia foi feita do banco local e restaurada num segundo Supabase local vazio, montado só para o teste. Ela tinha 8.985 formulários, 9.009 revisões, 506 contas, 184 municípios e 291 registros de arquivos, e saiu com 6,5 MB depois de cifrada. Tudo bateu: as quantidades de todas as tabelas, a soma das geometrias dos municípios, os 6 gatilhos, as configurações dos repositórios de arquivos e os privilégios de cada tabela, sequência e função. Uma conta de demonstração entrou com a senha original. A primeira tentativa revelou a falta dos `revoke`, e isso levou ao `privilegios_apos_restaurar.sql`. O critério de aceite da Fase 6 pede o teste num projeto vazio do próprio Supabase, que fica com o administrador (seção 4).

## Referências

GITHUB. **Disabling and enabling a workflow**. 2026a. Disponível em: <https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows>.

GITHUB. **Configuring the retention period for GitHub Actions artifacts and logs in your organization**. 2026b. Disponível em: <https://docs.github.com/en/organizations/managing-organization-settings/configuring-the-retention-period-for-github-actions-artifacts-and-logs-in-your-organization>.

POSTGRESQL GLOBAL DEVELOPMENT GROUP. **Database connection control functions** (parâmetro `sslmode`). PostgreSQL 17 documentation, 2026. Disponível em: <https://www.postgresql.org/docs/17/libpq-connect.html>.

SUPABASE. **Pricing**. 2026a. Disponível em: <https://supabase.com/pricing>.

SUPABASE. **Backup and restore using the CLI**. 2026e. Disponível em: <https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore>.

SUPABASE. **Connect to your database**. 2026f. Disponível em: <https://supabase.com/docs/guides/database/connecting-to-postgres>.

VALSORDA, F. **age**: a simple, modern and secure file encryption tool. Versão 1.4.0. 2026. Disponível em: <https://github.com/FiloSottile/age>. Especificação do formato: <https://age-encryption.org/v1>.
