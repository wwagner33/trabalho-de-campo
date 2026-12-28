# Roteiro do piloto

Para o coordenador do piloto e para quem observa. O piloto usa a plataforma publicada, com as Fases 1 a 6, e só dados fictícios.

## 1. Antes do piloto

1. **Publicação:** Fases 1 a 6 publicadas, migrações aplicadas no projeto remoto e `CHAVE_PSEUDONIMIZACAO` criada na Vercel. Esses passos exigem a confirmação do coordenador.
2. **Equipe:** 10 pessoas, como no Apêndice B do plano: 1 administração, 1 coordenação, 2 pesquisadores e 6 da equipe de campo. Dê a cada pessoa um código (P01 a P10) e anote o perfil.
3. **Aparelhos:** registre, para cada celular, o modelo, a versão do Android ou do iOS e o navegador. A matriz mínima está no plano (seção 9.4) e em `docs/testes/dispositivos.md`.
4. **Pesquisa do piloto:** a coordenação cria a pesquisa pela tela e importa o formulário `docs/pesquisa-demonstrativa/formulario.md` com **Importar de Markdown**. Use os municípios e as metas do Apêndice B: Caucaia (100), Brejo Santo (50) e Maranguape (20). Essa criação já é a tarefa C1.
5. **Materiais impressos:** o guia da equipe de campo (`docs/manuais/coleta.md`), o questionário SUS (`sus.md`) e uma folha de observação por participante (seção 3).
6. **Campo simulado:** um lugar sem sinal, ou os celulares em modo avião, para as tarefas sem internet.

## 2. Tarefas

Peça cada tarefa com as palavras da coluna "Pedido". Não mostre onde tocar. Ajude só se a pessoa pedir, ou se ela ficar parada por mais de 2 minutos, e anote a ajuda.

### Equipe de campo (6 pessoas)

| Código | Pedido | Termina quando |
|---|---|---|
| T1 | "Abra o link que você recebeu e deixe o celular pronto para coletar." | Aparece "Olá, …" com a pesquisa |
| T2 | "Aplique um questionário com internet." | "Formulário guardado" e, no início, "Tudo enviado" |
| T3 | "Agora sem internet: aplique três questionários. Em um deles, grave um áudio do depoimento." | Três formulários "esperando envio" |
| T4 | "Guarde uma cópia de segurança e mande o arquivo para você mesmo." | O arquivo chegou ao WhatsApp ou ao e-mail da pessoa |
| T5 | "A internet voltou. Envie o que está no celular." | "Tudo enviado" |
| T6 | "Você errou uma resposta num questionário enviado. Corrija." | Retificação salva, com motivo |
| T7 | "Escreva um relatório do dia de campo." | "Relatório guardado" |
| T8 | "Feche o aplicativo e abra de novo." | Desbloqueado com o PIN ou a digital |

### Coordenação (1 pessoa)

| Código | Pedido | Termina quando |
|---|---|---|
| C1 | "Crie a pesquisa do piloto com o formulário do arquivo." | Pesquisa criada, formulário importado sem erros |
| C2 | "Inclua a equipe na pesquisa e mande os links de acesso." | Todas as pessoas na equipe |
| C3 | "Publique o formulário e comece a coleta." | Versão 1 publicada e coleta iniciada |
| C4 | "Descubra qual município está mais atrasado e se há algum formulário com problema." | A pessoa aponta o município e um sinal de qualidade |
| C5 | "Uma pessoa da equipe mandou a cópia de segurança. Coloque-a na plataforma." | Cópia importada |
| C6 | "Exporte os dados para o Excel, sem os nomes." | CSV ou XLSX pseudonimizado baixado |

### Pesquisa (2 pessoas)

| Código | Pedido | Termina quando |
|---|---|---|
| R1 | "Veja como as famílias se distribuem pela escolaridade." | Frequências da q05 na tela |
| R2 | "Descubra se a renda muda com a escolaridade." | Uma análise adequada calculada |
| R3 | "Monte um relatório em PDF com as duas análises." | PDF baixado |

### Administração (1 pessoa)

| Código | Pedido | Termina quando |
|---|---|---|
| A1 | "Convide uma pessoa nova para a plataforma." | Link de acesso gerado |
| A2 | "Uma pessoa esqueceu a senha. Resolva." | Link de nova senha gerado |
| A3 | "Um celular da equipe foi perdido. Impeça que ele envie dados." | Aparelho desligado |

## 3. O que anotar em cada tarefa

| Campo | Como preencher |
|---|---|
| Resultado | **S** (sem ajuda), **A** (com ajuda) ou **N** (não concluiu) |
| Tempo | Do pedido até a tela do "Termina quando", em minutos |
| Erros | Toques ou caminhos errados que a pessoa notou e corrigiu |
| Ajuda | O que foi dito, nas palavras usadas |
| Falas | Frases da pessoa sobre a tela ("não achei…", "pensei que…") |
| Aparelho | Código do aparelho (quando for tarefa no celular) |

Além das tarefas, anote tudo o que der errado na plataforma: mensagens de erro, telas que demoram, dados que não chegam. Para cada problema, guarde a hora, o aparelho e, se possível, uma foto da tela.

## 4. Depois das tarefas

1. Aplique a SUS (`sus.md`) a cada participante, antes de qualquer conversa sobre a plataforma.
2. Faça uma conversa curta, em grupo: o que foi mais difícil, o que faltou, o que sobrou.
3. Confira com a coordenação, na plataforma, se todos os formulários de T2 e T3 chegaram, e se nenhum se repetiu.
4. Preencha o relatório (`relatorio-modelo.md`).
