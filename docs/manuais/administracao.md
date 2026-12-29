# Administração da plataforma — guia rápido

Para quem administra a plataforma. A administração cuida das pessoas e das configurações. Ela não vê os dados de uma pesquisa sem entrar na equipe dela, e essa entrada fica registrada.

## 1. Primeiro acesso

O primeiro administrador é criado uma única vez, pelo responsável técnico, com `scripts/criar_admin.py`. O script mostra um link de uso único, válido por 72 horas. Abra o link, crie a senha (pelo menos 10 caracteres; senhas muito usadas são recusadas) e ligue o **código de segurança** em **Meu perfil**.

## 2. Pessoas

Tudo fica em **Administração**:

- **Convidar pessoa:** nome, e-mail e perfil. Toque em **Gerar convite** e mande o **link de acesso** por um canal de confiança. Ele vale uma vez, por 72 horas.
- **Senha esquecida:** na lista **Pessoas**, toque em **Nova senha** (ou em **Novo convite**, para quem ainda não entrou). Mande o link à pessoa. Ao criar a senha nova, todas as sessões dela terminam.
- **Desativar:** a pessoa sai na hora de todas as sessões, e os links dela deixam de valer.
- **Aparelhos de coleta:** na lista **Pessoas**, abra os aparelhos da pessoa e desligue o que foi perdido. Ele não envia mais nada e, se pedido, apaga os dados guardados no próximo contato com a internet.

## 3. Pedidos de perfil de pesquisador

Quem quer criar pesquisas pede o perfil de pesquisador. Em **Como aceitar os pedidos**, escolha se o aceite é automático ou feito pela administração. Os pedidos à espera aparecem em **Pedidos de perfil de pesquisador**.

## 4. Pesquisas e auditoria

- **Pesquisas da plataforma** lista todas as pesquisas. Para entrar numa delas, use **Entrar com o papel**. A entrada fica registrada.
- **Últimas 100 ações** mostra o registro de auditoria: convites, exportações, consultas a dados identificados, trocas de senha e outras ações.

## 5. Rotinas de operação

- **Cópia semanal do banco** e **tarefa que mantém o projeto ativo:** passo a passo em [`../operacao/copia-do-banco.md`](../operacao/copia-do-banco.md). Guarde a chave do age em dois lugares desconectados.
- **Auditoria semanal das dependências:** um e-mail do GitHub avisa se ela falhar. Prazos de correção em [`../seguranca.md`](../seguranca.md).
- **Atenção:** o GitHub desliga as tarefas agendadas depois de 60 dias sem atividade no repositório. Confira a aba **Actions** uma vez por mês.
- **Segredos** (chaves do Supabase, endereço do banco, `CHAVE_PSEUDONIMIZACAO`) ficam só nas variáveis da Vercel e do GitHub. Nunca vão para mensagens, documentos ou o repositório.
