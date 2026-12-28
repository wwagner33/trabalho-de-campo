---
title: "Plataforma Trabalho de Campo — Plano de Desenvolvimento do Protótipo"
author: "Elaborado para o Prof. Me. Wellington Wagner Ferreira Sarmento (UFC / Projeto Cientista Chefe Terra)"
date: "26 de dezembro de 2026"
lang: pt-BR
---

# Plataforma Trabalho de Campo — Plano de Desenvolvimento do Protótipo

| Item | Valor |
|---|---|
| Versão do plano | 0.4 (27/12/2026: Fases 1 e 2 executadas no ambiente local; D25 a D32). Versão 0.3: coleta mantida na web, com cópia de segurança cifrada e aviso sem internet; D19 a D24 |
| Data | 27/12/2026 (versão 0.1: 26/12/2026; versões 0.2 e 0.3: 27/12/2026) |
| Documento de origem | Definições da "Plataforma Trabalho em Campo" (arquivo de texto anexado) |
| Alvo | Protótipo para o Ceará (184 municípios), equipe de até 10 pessoas, até 500 formulários por pesquisa |
| Repositório | `wwagner33/trabalho-de-campo` (GitHub, criado como público em 27/12/2026, embora a premissa P5 previsse privado; transferência para `Projeto-Cientista-Chefe-Terra` ao final) |
| Publicação | Vercel (<https://trabalho-de-campo-ten.vercel.app>, região `gru1`) + Supabase (projeto `trabalho-de-campo`, região `sa-east-1`) |
| Situação | Fase 0 publicada em <https://trabalho-de-campo-ten.vercel.app>, com o logotipo do CCTERRA e o aviso sem internet; aguardando validação nos aparelhos (ver `docs/fase-0.md`). Fases 1 e 2 concluídas no ambiente local, a publicar juntas (ver `docs/fase-1.md` e `docs/fase-2.md`) |

**Como ler este documento.** As seções 1 a 4 explicam o que será construído e por quê. As seções 5 a 8 definem como. A seção 9 é o roteiro de execução, fase a fase, com critérios de aceite. A seção 11 lista o que depende do solicitante. A seção 13 indica como devolver o plano para execução.

## Sumário

1. [Síntese executiva](#1-síntese-executiva)
2. [Escopo, decisões e premissas](#2-escopo-decisões-e-premissas)
3. [Análise da especificação](#3-análise-da-especificação)
4. [Ferramentas similares e lições incorporadas](#4-ferramentas-similares-e-lições-incorporadas)
5. [Arquitetura](#5-arquitetura)
6. [Especificação dos módulos](#6-especificação-dos-módulos)
7. [Identidade visual e interface](#7-identidade-visual-e-interface)
8. [Requisitos transversais](#8-requisitos-transversais)
9. [Plano de execução](#9-plano-de-execução)
10. [Riscos](#10-riscos)
11. [Pré-requisitos e responsabilidades](#11-pré-requisitos-e-responsabilidades)
12. [Matriz de rastreabilidade](#12-matriz-de-rastreabilidade)
13. [Como submeter este plano para execução](#13-como-submeter-este-plano-para-execução)
- [Apêndice A — Glossário](#apêndice-a--glossário)
- [Apêndice B — Pesquisa demonstrativa](#apêndice-b--pesquisa-demonstrativa)
- [Apêndice C — Rotas principais da API](#apêndice-c--rotas-principais-da-api)
- [Referências](#referências)

Os diagramas estão em Mermaid e são desenhados automaticamente no GitHub, no VS Code (com extensão de pré-visualização Mermaid) e em outros visualizadores compatíveis; nos demais, aparecem como texto.

---

## 1. Síntese executiva

A Plataforma Trabalho de Campo reúne, em um único sistema, o ciclo completo de uma pesquisa de campo: cadastro da pesquisa e da equipe, construção do formulário, coleta em celular ou tablet (inclusive sem conexão), acompanhamento da coleta em mapa e análise estatística básica com exportação dos dados.

O protótipo proposto tem as seguintes características:

- **Um repositório, um endereço.** Interface em Next.js e serviço em Python (FastAPI), publicados juntos na Vercel; banco de dados, autenticação e arquivos no Supabase.
- **Coleta offline como aplicativo web instalável (PWA).** O coletor instala o aplicativo a partir do navegador, baixa a pesquisa e passa a trabalhar sem rede; os dados ficam no aparelho e são enviados quando houver conexão. Funciona em Android e em iPhone/iPad, com as restrições do iOS tratadas explicitamente (seção 6.3).
- **Python onde ele agrega mais.** Regras de negócio, validação, sincronização, estatística (pandas, SciPy), gráficos (Matplotlib), exportação e geração de PDF ficam no serviço Python. O Next.js é necessário porque a coleta offline exige código executado no próprio aparelho.
- **Segurança por desenho.** Cadastro apenas por convite, autorização concentrada em uma única camada, arquivos privados, pseudonimização de identificadores com chave secreta e trilha de auditoria.
- **Entrega em sete fases**, cada uma publicada na Vercel e encerrada com um ponto de validação pelo solicitante. Os maiores riscos técnicos (offline no iOS, publicação conjunta Next.js + Python) são testados já na Fase 0.

Duas observações merecem destaque desde já:

1. **Ferramentas maduras cobrem boa parte do que foi especificado.** KoboToolbox e ODK já oferecem construtor de formulários, lógica condicional, coleta offline, GPS, mídia e exportação. O desenvolvimento próprio se justifica pelos diferenciais listados na seção 4.2; onde for possível, o protótipo reutiliza os conceitos consagrados por essas ferramentas em vez de reinventá-los.
2. **Os planos gratuitos impõem limites concretos.** O principal é o armazenamento de arquivos do Supabase (1 GB), que comporta fotos comprimidas de 500 formulários, mas não um uso intenso de vídeo (seção 5.3).

---

## 2. Escopo, decisões e premissas

### 2.1 Objetivo do protótipo

Demonstrar, com uma pesquisa demonstrativa e uma equipe de até 10 pessoas, que o ciclo completo funciona de ponta a ponta no Ceará: criar a pesquisa, montar o formulário, coletar offline em campo, acompanhar no mapa e analisar os dados. Desempenho para centenas ou milhares de usuários não é objetivo desta versão.

### 2.2 Decisões confirmadas pelo solicitante (26/12/2026)

| # | Tema | Decisão |
|---|---|---|
| D1 | Dispositivos de coleta | Android **e** iPhone/iPad |
| D2 | Análise estatística | Análises prontas (parametrizadas por menus) na v1; scripts Python editáveis em fase posterior, em ambiente isolado |
| D3 | Banco de dados e arquivos | Supabase, plano gratuito |
| D4 | Entrada de usuários | Somente por convite do administrador ou do coordenador; a pessoa entra como equipe de campo e pode solicitar perfil de pesquisador |
| D5 | Tecnologia | Python e Next.js (este apenas onde necessário) |
| D6 | Código e publicação | GitHub e Vercel do solicitante |
| D7 | Identidade visual | Baseada em <https://ccterra-site.vercel.app/> |
| D8 | Formulários | Importação de Markdown; exportação em Markdown e PDF |
| D9 | Critério prioritário | Simplicidade e facilidade de uso para quem usa a aplicação (equipe de campo e pesquisadores) desempatam qualquer decisão de interface (27/12/2026) |
| D10 | Supabase (E1) | Um único projeto remoto, `trabalho-de-campo`, para prévia e demonstração; desenvolvimento com o Supabase local (Docker). O coordenador informou ter apagado os projetos dispensáveis (27/12/2026); o executor não apaga projetos. Na mesma data, "Portuno API" e "Malha Fundiária" ainda constavam na organização do Supabase, inativos |
| D11 | Repositório (E2) | Conta pessoal durante o protótipo; transferência para a organização ao final |
| D12 | Licença (E3) | GPL-3.0-or-later |
| D13 | Domínio (E4) | Endereço da Vercel |
| D14 | E-mail (E5) | SMTP próprio da aplicação, desde que as mensagens não caiam como spam; serviço a escolher na Fase 1. Até lá, links de uso único repassados pelo convidante |
| D15 | Vídeo (E6) | Restrito por pergunta e com cota por pesquisa |
| D16 | Execução (E7) | Desenvolvimento local no computador do solicitante. A Fase 0 foi construída no ambiente em nuvem do Claude, porque o chat não estava ligado ao computador; o resultado é o mesmo repositório |
| D17 | Aparelhos de teste | 3 aparelhos Android. Sem iPhone/iPad por ora: o código segue compatível com iOS, e a validação em iOS fica pendente (risco R1 aberto para iOS) |
| D18 | Administrador inicial | wwagner@virtual.ufc.br |
| D19 | Plataforma da coleta (27/12/2026) | Continua **web** (PWA instalada na tela inicial), sem aplicativo nativo. O Electron foi descartado por gerar apenas aplicativos de computador; o empacotamento nativo (Capacitor com SQLite cifrado) permanece somente como contingência do risco R1 (ADR 0005) |
| D20 | Cópia de segurança manual | Botão **Salvar cópia de segurança** na coleta: gera um ou mais arquivos (até 50 MB cada) com os formulários, as mídias e um resumo; cada arquivo é cifrado com a chave pública da pesquisa e só pode ser aberto pelo servidor, na importação feita pela interface web (seção 6.3.8) |
| D21 | Aviso sem internet | Toda vez que a coleta abre ou fica sem internet, uma janela explica como não perder os dados (não limpar os dados do navegador, não desinstalar, salvar a cópia de segurança, abrir o aplicativo quando a internet voltar); uma faixa permanece visível enquanto durar a falta de conexão. Implantado já na Fase 0 |
| D22 | Cifra dos dados no aparelho | Formulários e mídias gravados cifrados (AES-256-GCM, WebCrypto). A chave de dados é protegida por uma chave derivada do PIN e, onde houver suporte, por uma chave obtida da biometria (extensão PRF da WebAuthn). Antecipada da Fase 6 para a Fase 3 |
| D23 | Gravação durável | Transações com durabilidade estrita para formulários e mídias; pedido de armazenamento persistente; cada formulário só é dado como entregue após a confirmação do servidor |
| D24 | Par de chaves por pesquisa | Gerado no cadastro da pesquisa (Fase 1). A chave pública segue com a pesquisa baixada para o aparelho; a chave privada fica no servidor, cifrada com um segredo da aplicação |
| D25 | Criação de pesquisas | O perfil de administração também pode criar pesquisas (confirmado pelo coordenador em 27/12/2026) |
| D26 | Início da coleta na Fase 1 | Permitido sem formulário publicado, apenas para validar as situações (confirmado pelo coordenador em 27/12/2026); a Fase 2 passa a exigir o formulário |
| D27 | Linguagem das condições (Fase 2, a confirmar) | Texto curto (`q10 = 1 e q03 >= 18`) guardado como árvore de dados, com as mesmas regras e os mesmos casos em TypeScript e em Python; pergunta sem resposta torna falsa qualquer comparação (ADR 0007) |
| D28 | Rascunho e versões (Fase 2, a confirmar) | Um rascunho por pesquisa, salvo automaticamente, com número de revisão contra gravações cruzadas; versão publicada imutável, garantida por gatilho no banco; publicação só pela coordenação |
| D29 | Formulário para a equipe de campo (Fase 2, a confirmar) | Vê apenas as versões publicadas, nunca o rascunho |
| D30 | Início da coleta (Fase 2, a confirmar) | Exige uma versão publicada do formulário, o que encerra a D26 |
| D31 | Limites do formulário (Fase 2, a confirmar) | 500 perguntas, 100 seções, 300 opções por pergunta, tamanhos máximos de texto, números de até 15 dígitos, envios de até 2 MiB |
| D32 | Códigos de valores ausentes (Fase 2, a confirmar) | A configuração por pesquisa da seção 6.2.3 fica para a Fase 5, com a exportação; até lá valem os padrões (`-7`, `-9`, `NSA` e vazio) |
| D33 | Padrões de projeto | Usados sempre que resolverem um problema concreto (por exemplo: fila serial, voo único, método-modelo, estratégia, repositório, fachada, observador), citados no comentário do módulo ou no ADR (confirmado pelo coordenador em 27/12/2026) |
| D34 | Cifra local e bloqueio (Fase 3, a confirmar) | Chave de dados aleatória, envolvida pela chave do PIN (PBKDF2-HMAC-SHA-512, 220 mil iterações, conforme a OWASP) e, onde houver, pela da biometria (PRF, HKDF-SHA-256); bloqueio após 5 minutos sem uso; pausa de 30 s após 5 erros de PIN; "Esqueci o PIN" apaga os dados do aparelho (ADR 0008) |
| D35 | Aparelho habilitado (Fase 3, a confirmar) | Segredo próprio de 256 bits por aparelho, guardado no servidor só como resumo; a revogação, pela pessoa ou pela administração, vale no contato seguinte e pode apagar os dados locais; cada aparelho pertence a uma pessoa |
| D36 | Sincronização (Fase 3, a confirmar) | Identificadores gerados no aparelho; resposta por item (aceito, já recebido, rejeitado); lotes de até 50 formulários, 20 relatórios e 3,5 MB; o formulário só é "enviado" quando todos os arquivos chegam; envio ao desbloquear, ao voltar a internet, a cada 5 minutos e pelo botão |
| D37 | Mídias (Fase 3, a confirmar) | Foto em JPEG reduzida a 2.000 px; áudio WebM, MP4, Ogg, MP3 ou AAC; vídeo MP4, WebM ou MOV; limites da especificação conferidos no aparelho e no servidor; cota de vídeo de 200 MB por pesquisa (ajustável); opção de enviar os arquivos só a pedido |
| D38 | Retificação (Fase 3, a confirmar) | Motivo obrigatório; no aparelho, por quem coletou; na web, até o fim do período, pela coordenação em qualquer envio e pelos demais membros apenas nos próprios; todas as revisões preservadas |
| D39 | Cópia de segurança (Fase 3, a confirmar) | Formato TDC1 (cabeçalho sem dados pessoais; conteúdo AES-256-GCM; chave RSA-OAEP-SHA-256); importação pela coordenação, pelos pesquisadores ou pela própria pessoa; a autoria das revisões importadas é de quem coletou; lembrete após 20 formulários ou 24 horas (ajustáveis) |
| D40 | Período e expurgo (Fase 3, a confirmar) | O aplicativo não começa formulário fora do período; passado o prazo de envio (P9), a pesquisa sai do aparelho e os formulários já enviados são apagados com aviso; os não enviados ficam |
| D41 | Limites no aparelho (Fase 3, a confirmar) | Até 100 itens sem envio no aparelho (o limite é o da pesquisa, ajustável pela coordenação) e 30 MB livres para começar um formulário |
| D42 | Prova da Fase 0 (Fase 3, a confirmar) | Mantida em `/coleta/teste`, com link na primeira tela do aplicativo, para o reteste dos aparelhos; `/coleta` passa a ser o aplicativo de coleta |
| D43 | Indicadores do painel (Fase 4, a confirmar) | "Recebido" é o formulário gravado no servidor, e a retificação não conta de novo; percentual = recebidos ÷ meta × 100, com uma casa decimal e sem teto (a meta pode ser ultrapassada); o geral é a soma dos recebidos sobre a soma das metas; dias contados no fuso de Fortaleza (ADR 0009) |
| D44 | Ponto fora do município (Fase 4, a confirmar) | Sinalizado quando o ponto está a mais de 250 m do município informado, ou a mais do que a precisão declarada pelo GPS, o que for maior, por causa da simplificação da malha intermediária do IBGE |
| D45 | Hora divergente (Fase 4, a confirmar) | Diferença de mais de 10 minutos entre o relógio do aparelho, enviado com cada lote, e o do servidor; ou finalização mais de 10 minutos depois do recebimento |
| D46 | Pendências do aparelho (Fase 4, a confirmar) | Informadas pelo aplicativo a cada sincronização, por pesquisa (formulários e relatórios à espera); o painel mostra a soma dos aparelhos não revogados com a hora da informação |
| D47 | Quem vê o monitoramento (Fase 4, a confirmar) | Coordenação e pesquisadores veem a pesquisa inteira; a equipe de campo vê só o próprio progresso, inclusive no mapa e na tabela de pessoas |
| D48 | Mapa do monitoramento (Fase 4, a confirmar) | Fundo do OpenStreetMap só na web da coordenação, dentro da política de uso da OSMF, que veda o uso sem internet; pontos agrupados (raio de 56 px) e desenhados em canvas; fluidez aceita quando, com a CPU 4 vezes mais lenta, nenhuma tarefa da página passa de 200 ms ao mover o mapa com 500 pontos |
| D49 | Quem analisa e exporta (Fase 5, a confirmar) | Coordenação e pesquisadores da pesquisa analisam e fazem a exportação pseudonimizada; a equipe de campo não tem acesso à análise; a exportação identificada e o ajuste dos códigos de ausentes são só da coordenação (ADR 0010) |
| D50 | Código da pseudonimização (Fase 5, a confirmar) | Os 16 primeiros caracteres hexadecimais do HMAC-SHA-256; chave da pesquisa derivada por HKDF-SHA-256 da chave mestra `CHAVE_PSEUDONIMIZACAO`, com o identificador da pesquisa no contexto; valor normalizado antes (NFKC, espaços, minúsculas; só os dígitos quando o valor tem apenas dígitos e pontuação, como um CPF) |
| D51 | Generalização, coordenadas e comentário (Fase 5, a confirmar) | Números em faixas de 10 e datas reduzidas ao ano; na exportação pseudonimizada, as coordenadas saem trocadas pelo município (padrão), arredondadas para duas casas ou removidas, e as exatas só na identificada; o comentário livre do coletor sai da pseudonimizada; variáveis com código não entram nas análises |
| D52 | Sessão de análise sem estado no servidor (Fase 5, a confirmar) | A lista de análises fica no navegador (`sessionStorage`); o relatório em PDF e o script refazem os cálculos a partir dos pedidos; cada item do relatório leva os próprios filtros; até 30 itens por relatório |
| D53 | Conjunto de dados (Fase 5, a confirmar) | Revisão mais recente de cada formulário; pergunta que não existia na versão respondida conta como "Não se aplica"; escala com os pontos rotulados nas pontas, numérica mesmo na exportação com rótulos; até 50 mil formulários por pedido e 4 MB por resposta |
| D54 | Técnicas (Fase 5, a confirmar) | Qui-quadrado sem a correção de Yates, com o teste exato de Fisher nas tabelas 2 × 2 e aviso quando mais de 20% das esperadas ficam abaixo de 5; tamanhos de efeito: V de Cramér, *d* de Cohen, correlação bisserial de postos, η² e ε²; sem moda quando nenhum valor se repete |
| D55 | Números e gráficos (Fase 5, a confirmar) | Mesmo arredondamento na tela e no PDF (empate para longe do zero, sobre o valor binário exato); gráficos gerados no servidor com Matplotlib, em SVG na tela e em PNG no relatório, sempre com a tabela; setores com no máximo seis fatias ("Outras" agrupa o resto) |
| D56 | Exportação e auditoria (Fase 5, a confirmar) | Toda exportação, pseudonimizada ou identificada, entra na auditoria com o formato, as opções, o número de formulários e os filtros; nos arquivos de texto, um texto que comece com `=`, `+`, `-` ou `@` ganha uma tabulação na frente, dentro das aspas, para não virar fórmula (OWASP) |
| D57 | Mídias na exportação (Fase 5, a confirmar) | A planilha "Mídias" traz o link da página do formulário na plataforma, que exige entrar e ter acesso, e não um link temporário do arquivo, como previa a seção 6.5.5: quem receber a planilha não abre as fotos sem acesso |
| D58 | Códigos de valores ausentes (Fase 5, a confirmar; conclui a D32) | Ajustáveis pela coordenação por pesquisa, mesmo depois de encerrada a coleta; o servidor recusa um código numérico que possa ser resposta válida (valor de opção ou dentro do mínimo e do máximo de uma pergunta); a mudança entra na auditoria |
| D59 | Política de conteúdo (Fase 6, a confirmar) | CSP sem *nonce*, com `'unsafe-inline'` só em scripts e estilos, porque o *nonce* obrigaria a gerar cada página a cada pedido e a coleta deixaria de abrir sem internet; demais diretivas restritas (`object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`); a API com `default-src 'none'`; HSTS de dois anos (ADR 0011) |
| D60 | Cópia do banco (Fase 6, a confirmar) | Semanal, no GitHub Actions, com papéis, esquema e dados, cifrada com o age; só a chave pública no GitHub e a privada em dois lugares desconectados; artefato guardado por 90 dias; a restauração revoga de novo os privilégios dos papéis públicos e confere a segurança em nível de linha. Não leva as mídias do Storage, as configurações do serviço de contas nem as variáveis da Vercel |
| D61 | Projeto sempre ativo (Fase 6, a confirmar) | Consulta diária ao banco pelo GitHub Actions; as duas tarefas só rodam com a variável `TAREFAS_DO_BANCO=ligadas` e usam o *pooler* em modo sessão, com `sslmode=require` |
| D62 | Desvio na primeira carga da coleta (Fase 6, a confirmar) | Meta de 3 s não atingida na medição local com 4G lento e CPU 4 vezes mais lenta (3,66 s até a tela responder; LCP de 1,67 s). Aceito, com o teste de guarda em 4 s; a medida será refeita num celular de verdade, na Vercel, que comprime com Brotli |
| D63 | Senhas e troca de senha (Fase 6, a confirmar) | Pelo menos 10 caracteres (o ASVS recomenda 15; a equipe digita no celular), até 72 bytes, sem regras de composição, diferente do e-mail e fora das 9.126 senhas mais usadas; a própria pessoa troca a senha informando a atual, e todas as sessões terminam, inclusive as dos aparelhos de coleta; 5 recusas da senha atual em 15 minutos suspendem a troca; ao sair, a aba esquece as análises |
| D64 | Mídias e links temporários (Fase 6, a confirmar) | O servidor confere o tipo declarado e o tamanho, não os primeiros bytes do arquivo, porque nunca abre as mídias (ASVS 5.2.2, com justificativa); os links temporários do Storage, com a assinatura no endereço, valem 10 minutos para um arquivo ou uma vez no envio (ASVS 14.2.1, com justificativa) |
| D65 | Rotas sem sessão (Fase 6, a confirmar) | Só saúde, configuração pública, links de uso único, situação do aparelho e `/diagnostico/partida`; `/diagnostico/bibliotecas` só para a administração; a documentação da API continua pública |
| D66 | Prazos de correção de dependências (Fase 6, a confirmar) | Produção: crítica em 2 dias úteis, alta em 7 dias, moderada em 30; baixa e dependências só de build na revisão seguinte, até 90 dias; sem correção publicada, avaliação em 7 dias e exceção registrada se o trecho não for alcançável; auditoria a cada envio e toda semana |
| D67 | Método das medições de desempenho (Fase 6, a confirmar) | Perfis do Lighthouse: 4G lento (562,5 ms de latência, 1,47 Mbit/s, CPU 4 vezes mais lenta) para o celular e banda larga para o computador (GOOGLE, 2026b); digitação a uma tecla a cada 150 ms; salvamento medido do pedido até a gravação cifrada; limiares "bons" dos indicadores essenciais da web no percentil 75 |

### 2.3 Premissas adotadas (confirmar ou corrigir na revisão)

Cada premissa abaixo foi adotada para permitir o planejamento. Todas podem ser alteradas antes da execução; as marcadas com (★) alteram o esforço de forma relevante.

| # | Premissa | Motivo |
|---|---|---|
| P1 | O nome do sistema é **Plataforma Trabalho de Campo** | O arquivo usa "Trabalho em Campo"; a solicitação usa "Trabalho de Campo" |
| P2 (★) | A pesquisa demonstrativa usa **somente dados fictícios** (nomes e CPFs sintéticos) | Evita tratamento de dados pessoais reais em planos gratuitos (seções 5.3 e 8.1) |
| P3 | Cada pesquisa tem **um formulário**, com versões | A especificação fala em "um formulário vinculado a uma pesquisa" |
| P4 | "Localidade" significa **município do Ceará com meta de coletas**, mais um campo de texto opcional para comunidade, distrito ou assentamento | Necessário para o cálculo de percentuais por município |
| P5 | Repositório **privado** na conta pessoal `wwagner33`; licença GPL-3.0-or-later (D12) | "Meu GitHub"; a conta também tem acesso à organização `Projeto-Cientista-Chefe-Terra` |
| P6 | Interface apenas em português do Brasil; fuso `America/Fortaleza` | Protótipo regional |
| P7 | O administrador **não** acessa dados de uma pesquisa da qual não é membro; pode incluir-se como membro, com registro em auditoria | Princípio do menor privilégio |
| P8 | Pesquisa com dados coletados **não é excluída**, apenas arquivada; a exclusão definitiva só é possível antes da primeira coleta | Proteção contra perda acidental |
| P9 | Retificações são permitidas até o fim do período da pesquisa; formulários coletados dentro do período podem ser sincronizados até 7 dias depois | A especificação define o fim do período como limite da coleta, mas não trata de envios atrasados |
| P10 (★) | O convite é um **link de primeiro acesso de uso único**, gerado pelo sistema e repassado pelo próprio convidante (WhatsApp, e-mail pessoal etc.) | O serviço de e-mail embutido do Supabase só entrega a membros da organização do projeto (seção 5.3) |
| P11 | Mapa-base de OpenStreetMap e malha municipal do IBGE | Dados abertos; a malha pode ser trocada pela do IPECE |
| P12 | Limites locais: até 100 formulários não sincronizados por pesquisa em cada aparelho | Valor citado na especificação |

### 2.4 Fora do escopo da v1

- Aplicativos nativos nas lojas (Google Play, App Store).
- Mapas offline no aparelho (o GPS funciona sem rede; o mapa não é necessário para coletar).
- Scripts de análise editáveis pelo usuário (previstos para depois da v1, decisão D2).
- Gráficos complexos (a própria especificação os remete a ferramentas externas).
- Grupos de perguntas repetidas, campos calculados, formulários multilíngues e vários formulários por pesquisa.
- Questionários públicos respondidos por pessoas sem conta.
- Importação e exportação no padrão XLSForm (registrada como evolução desejável, seção 4.3).
- Outros estados além do Ceará.

---

## 3. Análise da especificação

### 3.1 Leitura dos requisitos

A especificação descreve sete blocos funcionais, aqui renomeados para uso no restante do plano:

| Bloco | Itens da especificação | Natureza |
|---|---|---|
| **Gestão** de usuários e pesquisas | a.i a a.vi | Web, online |
| **Monitoramento** da coleta | a.vii | Web, online |
| **Construtor** de formulários | g, h | Web, online |
| **Coleta** em campo | b, seção "Ferramenta Coleta de dados em campo" | PWA, **offline** |
| **Armazenamento** | c | Serviço |
| **Análise** estatística e gráficos | d, e, seção "Ferramenta de Análise Estatística" | Web, online |
| **Relatórios e exportação** | f | Web, online |

### 3.2 Lacunas, ambiguidades e resolução proposta

| # | Trecho | Problema identificado | Resolução adotada |
|---|---|---|---|
| A1 | a.i × a.iv | O item a.i diz que o administrador cadastra usuários; o a.iv diz que "todo mundo é cadastrado como equipe de campo" e pode pedir perfil de pesquisador | Decisão D4: cadastro só por convite; todo convidado entra como equipe de campo; a promoção a pesquisador é solicitada pelo usuário e aceita de forma automática ou manual, conforme a configuração do item a.vi |
| A2 | a.ii, a.iv, a.v | Os termos "pesquisador", "pesquisador de campo", "equipe de campo" e "coordenador" se misturam | Dois níveis distintos: **perfil global** (administrador, pesquisador, equipe de campo) e **papel na pesquisa** (coordenador, pesquisador membro, membro de campo). Ver matriz na seção 5.6 |
| A3 | a.ii | "Responsável ou responsáveis" | Uma pesquisa admite mais de um coordenador; quem cria é o primeiro |
| A4 | a.ii, a.vii | As metas por município aparecem só no exemplo (Caucaia 100, Brejo Santo 50, Maranguape 20) | O cadastro da pesquisa inclui a lista de municípios e a meta de cada um; os percentuais derivam dessas metas |
| A5 | a.iii | "Remoção dos dados cadastrais" de uma pesquisa com coletas | Premissa P8: arquivamento em vez de exclusão |
| A6 | Coleta | "Não precisando fazer login e senha sempre, pois pode ser habilitado com biometria" | A sessão permanece ativa no aparelho habilitado; a abertura do aplicativo exige biometria do aparelho ou PIN. Limitações sem rede descritas na seção 6.3.6 |
| A7 | Coleta | "Guarda até 100 formulários, dependendo do espaço" | Limite configurável (padrão 100) combinado com verificação do espaço realmente disponível antes de cada novo formulário ou mídia |
| A8 | Coleta | "Envia os dados assim que puder se comunicar" | No iPhone/iPad, navegadores não executam sincronização com o aplicativo fechado. O envio ocorre com o aplicativo aberto: ao abrir, ao recuperar a conexão e por botão manual (seção 6.3.4) |
| A9 | Coleta | "Mantém cópia local até o encerramento da pesquisa" | Mantida; após o encerramento e com tudo sincronizado, o aplicativo expurga os dados locais daquela pesquisa, com aviso |
| A10 | Coleta | "Atualizar os dados coletados [...] deixando indicação" | Cada retificação gera uma nova revisão, com motivo obrigatório, autor, data e hora; as revisões anteriores são preservadas |
| A11 | Coleta | Limites de mídia (imagem 10 MB, vídeo 20 MB, áudio 10 MB) × armazenamento gratuito | Limites aplicados no aparelho e no servidor; fotos são redimensionadas e comprimidas antes de gravar; cota de mídia por pesquisa visível ao coordenador |
| A12 | Coleta | "Relatório de campo no formato PDF, DOCX ou TXT" | O relatório pode ser digitado no aplicativo (texto) **ou** anexado como arquivo nesses três formatos |
| A13 | g | "Variáveis [...] sendo a coluna e linha na tabela" | Cada pergunta gera uma variável (coluna do conjunto de dados); cada formulário enviado é uma linha. O construtor oferece uma "visão planilha" das variáveis (dicionário de dados editável) |
| A14 | h | "Flag não se aplica" | Pergunta condicionada não exibida recebe automaticamente o valor especial **Não se aplica**, distinto de **Sem resposta** (pergunta opcional deixada em branco). Ambos são tratados como ausentes nas análises e exportados com códigos configuráveis |
| A15 | d | "Execução de script simples" | Decisão D2. Cada análise pronta corresponde a um pequeno script Python que o pesquisador pode ver e baixar para reproduzir fora da plataforma |
| A16 | Análise | "Anonimização [...] usando hashs" | Hash simples de CPF é reversível por força bruta. Adota-se HMAC com chave secreta; em termos da LGPD isso é **pseudonimização**, não anonimização (seção 6.5.4) |
| A17 | Geral | Formulário alterado depois de iniciada a coleta | Versões imutáveis: publicar cria a versão *n*; alterar cria *n*+1; cada envio fica ligado à versão em que foi preenchido |
| A18 | Geral | Relógio e GPS do aparelho podem estar errados | Registram-se a hora do aparelho e a hora de recebimento no servidor, além da precisão do GPS; divergências são sinalizadas no monitoramento |

---

## 4. Ferramentas similares e lições incorporadas

### 4.1 Panorama

| Ferramenta | Licença / modelo | O que oferece de relevante | O que o protótipo aproveita |
|---|---|---|---|
| **KoboToolbox** | Código aberto; serviço hospedado | Construtor gráfico com mais de 25 tipos de pergunta, lógica condicional e validação; formulários também em XLSForm; coleta offline pelo aplicativo Android KoboCollect e por formulários web que funcionam offline depois de carregados no navegador (KOBOTOOLBOX, 2026a, 2026b) | Construtor gráfico com importação de formato textual; formulário web offline após carregamento |
| **ODK** (Collect + Central) | Código aberto; serviço pago ou instalação própria | Coleta offline com sincronização ao reencontrar conexão (ODK, 2026a); padrão XLSForm (ODK, 2026b); edição de envios finalizados usando a versão do formulário vigente no preenchimento (ODK, 2026c) | Versões imutáveis de formulário; regra de retificação; vocabulário de tipos e de lógica condicional |
| **Epicollect5** | Gratuito (Universidade de Oxford) | Projetos baixados para coleta offline, com GPS e mídia; dados vistos em mapa, tabelas e gráficos; exportação CSV/JSON (EPICOLLECT5, 2026; AANENSEN et al., 2009) | Passo explícito "baixar pesquisa" antes de ir a campo; mapa central de coletas |
| **SurveyCTO** | Comercial | Plataforma dedicada à coleta de campo, que usa a geolocalização como verificação adicional do local da coleta (DOBILITY, 2026) | Sinalizações de qualidade no monitoramento (sem GPS, fora do município, retificado) |
| **ArcGIS Survey123** | Comercial (Esri) | Formulários XLSForm, coleta offline, integração com camadas geográficas (ESRI, 2026a, 2026b) | Tratamento da localização como dado de primeira classe |
| **REDCap** | Gratuito para instituições parceiras | Captura eletrônica de dados orientada a metadados, com dicionário de dados e trilha de auditoria (HARRIS et al., 2009) | Dicionário de variáveis como eixo do formulário; auditoria de alterações |
| **Google Forms** | Gratuito | Simplicidade do construtor (citado na especificação) | Ergonomia do construtor: adicionar, duplicar, reordenar |
| **surveydown**, **survey-md** | Código aberto | Questionários definidos em texto Markdown (HELVESTON, 2024; SURVEY-MD, 2026) | Precedente para o formato Markdown de formulário (seção 6.2.4) |

Uma avaliação comparativa de ferramentas desse tipo concluiu que ODK e KoboToolbox eram as opções de código aberto mais completas e que a análise dos dados continuava dependendo de ferramentas externas (STEINBERG; SCHINDLER; KLAN, 2019). Essa segunda constatação coincide com um dos diferenciais pretendidos aqui.

### 4.2 Construir ou adotar?

Adotar KoboToolbox ou ODK resolveria coleta, formulários e exportação com esforço muito menor. O desenvolvimento próprio se justifica se os pontos abaixo forem de fato desejados:

1. análise estatística e gráficos **integrados**, com scripts Python visíveis e reproduzíveis;
2. monitoramento por **metas municipais** do Ceará, com percentuais gerais e por município;
3. formulários em **Markdown**, versionáveis em Git junto com os demais documentos da pesquisa;
4. identidade visual e domínio do **CCTERRA**;
5. controle direto sobre o tratamento dos dados (pseudonimização, auditoria, local de hospedagem);
6. valor formativo e de pesquisa do próprio desenvolvimento.

### 4.3 Padrões e convenções adotados

- **Semântica do XLSForm** para tipos de pergunta, obrigatoriedade, restrições e relevância condicional (ODK, 2026b), ainda que o formato de arquivo seja Markdown. Isso mantém aberta a futura exportação para XLSForm e, com ela, a interoperabilidade com Kobo e ODK.
- **Sintaxe de atributos do Pandoc** (`{chave=valor}`) para anotar perguntas em Markdown (MACFARLANE, 2026).
- **Dicionário de variáveis** exportado junto com os dados, à maneira do REDCap.

---

## 5. Arquitetura

### 5.1 Visão geral

```mermaid
flowchart LR
    subgraph DISP["Celular ou tablet (Android, iOS)"]
        PWA["Aplicativo de Coleta (PWA)"]
        IDB[("IndexedDB: pesquisas, respostas, mídias, fila de envio")]
        PWA <--> IDB
    end
    subgraph NAV["Navegador (computador ou tablet)"]
        WEB["Gestão, Construtor, Monitoramento, Análise"]
    end
    subgraph VER["Vercel: um projeto, dois serviços"]
        FE["Next.js: interface e service worker"]
        API["FastAPI (Python): regras, sincronização, análise, exportação"]
    end
    subgraph SUPA["Supabase (região São Paulo)"]
        AUTH["Auth"]
        DB[("Postgres + PostGIS")]
        ST[("Storage privado")]
    end
    PWA -->|"HTTPS"| FE
    WEB -->|"HTTPS"| FE
    PWA -->|"/api com token"| API
    WEB -->|"/api com token"| API
    PWA -->|"entrada"| AUTH
    WEB -->|"entrada"| AUTH
    PWA -->|"envio direto com URL assinada"| ST
    API --> DB
    API --> ST
    API -->|"valida token"| AUTH
```

Princípios do desenho:

- **Toda regra de acesso a dados passa pela API Python.** O navegador nunca consulta o banco diretamente. Há, portanto, um único lugar onde a autorização é decidida e testada.
- **Arquivos de mídia não passam pela API.** A API apenas autoriza o envio; o arquivo vai do aparelho diretamente ao Storage. Isso é imposto pelo limite de corpo de requisição da Vercel (seção 5.3).
- **O aplicativo de Coleta não depende da rede para funcionar.** Tudo o que ele precisa é baixado antes; a sessão expirada nunca bloqueia o acesso aos dados locais.
- **A Coleta é uma página única renderizada no aparelho.** Ela ocupa a rota `/coleta` e navega internamente sem pedir novas páginas ao servidor. Assim, um único documento pré-armazenado pelo service worker basta para o uso offline, e as demais rotas web podem continuar sendo renderizadas no servidor.

### 5.2 Pilha tecnológica

| Camada | Escolha | Justificativa |
|---|---|---|
| Interface | Next.js (App Router, versão estável corrente) + TypeScript | Necessário para a coleta offline no aparelho; o guia oficial cobre PWA (VERCEL, 2026g) |
| Estilo | Tailwind CSS + componentes acessíveis (Radix/shadcn) | Mesma base do site do CCTERRA (Tailwind); componentes com acessibilidade pronta |
| Service worker | Serwist | Citado no guia de PWA do Next.js como opção para armazenamento offline por service worker (VERCEL, 2026g) |
| Dados locais | IndexedDB com Dexie | Armazena JSON e arquivos binários; disponível em todos os navegadores atuais (LEPAGE, 2024) |
| Serviço | FastAPI (Python) + Pydantic | Detectado pela Vercel sem configuração especial (VERCEL, 2026b); validação declarativa |
| Acesso ao banco | SQLAlchemy 2 + psycopg 3, pelo pooler do Supabase em modo transação | Adequado a funções sem servidor (conexões curtas) |
| Banco | Postgres + PostGIS (Supabase) | Consultas espaciais (ponto em polígono) para os municípios |
| Autenticação | Supabase Auth (e-mail e senha), cadastro público desativado | Evita implementar guarda de senhas; convites por link |
| Arquivos | Supabase Storage, repositório privado, URLs assinadas | Envio direto do aparelho; suporte a envio retomável (SUPABASE, 2026d) |
| Estatística | pandas, NumPy, SciPy | Padrão de fato em Python; cabem no limite de pacote de 500 MB (VERCEL, 2026a) |
| Gráficos | Matplotlib no servidor (SVG/PNG) | O mesmo gráfico aparece na tela, no relatório PDF e no script reproduzível |
| PDF | fpdf2 | Python puro, sem dependências de sistema |
| Planilhas | openpyxl | Exportação XLSX |
| Mapa | Leaflet + OpenStreetMap + GeoJSON dos municípios | Leve e suficiente para 500 pontos e 184 polígonos |
| Testes | pytest, Vitest, Playwright | Unidade (Python e TypeScript) e ponta a ponta, inclusive simulando ausência de rede |
| CI | GitHub Actions | Lint, testes e auditoria de dependências a cada envio de código |

Alternativas consideradas e descartadas para a v1:

- **Aplicativo nativo ou empacotado com Capacitor**: mais robusto offline, porém exige distribuição pelas lojas; fica como plano de contingência do risco R1.
- **Motores de formulário existentes** (Enketo, ODK Web Forms, SurveyJS): maduros, mas seu modelo de formulário teria de ser reproduzido também em Python para a validação no servidor; o ODK Web Forms ainda está em pré-lançamento (ODK, 2026d).
- **Gráficos interativos em JavaScript**: duplicariam a implementação dos gráficos do relatório em PDF.
- **Acesso direto do navegador ao banco com políticas de segurança em nível de linha (RLS)**: menos código, mas duas camadas de autorização para manter e testar.

### 5.3 Restrições das plataformas que moldam o desenho

| Restrição (verificada em 26/12/2026) | Consequência no projeto |
|---|---|
| Funções da Vercel aceitam corpo de requisição de até 4,5 MB por padrão; respostas também são limitadas a 4,5 MB, salvo quando transmitidas em fluxo (VERCEL, 2026a) | Mídias vão direto ao Storage; a sincronização de respostas usa lotes pequenos; exportações grandes são transmitidas em fluxo |
| Funções Python admitem pacote de até 500 MB descompactado; no plano Hobby, duração máxima de 300 s e 2 GB de memória (VERCEL, 2026a) | pandas, SciPy e Matplotlib são viáveis; análises de 500 linhas ficam muito abaixo do limite de tempo |
| A região padrão das funções é `iad1` (EUA) e pode ser alterada (VERCEL, 2026a) | Configurar `gru1` (São Paulo), próxima ao banco |
| *Vercel Services* permite Next.js e FastAPI no mesmo projeto e domínio; a documentação atual o declara em beta em todos os planos, inclusive o Hobby (VERCEL, 2026c) | Adotado. Configuração validada localmente com `vercel dev --local` na Fase 0; alternativa mantida: dois projetos Vercel |
| O plano Hobby da Vercel é restrito a uso pessoal não comercial (VERCEL, 2026d); os termos preveem uso do conteúdo de contas Hobby para treinar modelos de IA (VERCEL, 2026e) | Compatível, em princípio, com uma demonstração acadêmica com dados fictícios (P2); como o projeto tem financiamento, convém confirmar o enquadramento com a Vercel. **Antes de qualquer dado real, conferir os termos vigentes e migrar para o plano Pro ou para hospedagem institucional** |
| Supabase gratuito: 500 MB de banco, 1 GB de arquivos, 50 MB por arquivo, projeto pausado após 1 semana sem atividade, até 2 projetos ativos (SUPABASE, 2026a) | Compressão de imagens, cota de mídia, tarefa diária que mantém o projeto ativo durante o piloto |
| Supabase gratuito não tem backups automáticos; a documentação recomenda exportações periódicas (SUPABASE, 2026b) | Rotina semanal de exportação do banco (seção 8.1) |
| O e-mail embutido do Supabase Auth só entrega a endereços da equipe da organização e tem limite de envio baixo (SUPABASE, 2026c) | Convite por link (P10); SMTP próprio é opcional |
| A API de sincronização em segundo plano não existe no Safari nem no Firefox (CAN I USE, 2026) | Sincronização com o aplicativo aberto, em todas as plataformas |
| No Safari, dados gravados por sites podem ser apagados após 7 dias sem uso; aplicativos web **instalados** na tela inicial ficam fora dessa regra e têm armazenamento separado do Safari (LEPAGE, 2024) | No iOS, a instalação na tela inicial é etapa obrigatória da habilitação do aparelho |
| Cotas de armazenamento variam por navegador e aparelho (MDN, 2026) | O aplicativo consulta o espaço disponível antes de gravar e solicita armazenamento persistente |

**Ordem de grandeza do armazenamento** (estimativas, a confirmar no piloto):

| Item | Estimativa | Observação |
|---|---|---|
| Respostas de 500 formulários | Poucos megabytes | Irrelevante diante dos 500 MB do banco |
| Foto comprimida (lado maior de 2.000 px) | 0,3 a 0,8 MB cada | 500 formulários × 2 fotos ≈ 0,5 GB, metade da cota |
| Áudio | 0,5 a 1 MB por minuto | Depende do codec do aparelho |
| Vídeo | 20 MB equivalem a poucos segundos em alta resolução | 50 vídeos no limite esgotam sozinhos a cota de 1 GB |

Conclusão prática: no plano gratuito, vídeo deve ser exceção (habilitado por pergunta, com cota). Uso regular de vídeo pede o plano Pro do Supabase.

### 5.4 Estrutura do repositório

```text
trabalho-de-campo/
├── frontend/                 # Next.js (interface web e PWA de coleta)
│   ├── app/
│   │   ├── (web)/            # gestão, construtor, monitoramento, análise
│   │   └── coleta/           # aplicativo de coleta (pré-armazenado para uso offline)
│   ├── components/           # componentes de interface e tokens de identidade
│   ├── lib/                  # cliente da API, banco local (Dexie), sincronização
│   └── public/geo/           # malha municipal simplificada (GeoJSON)
├── backend/                  # FastAPI
│   ├── app/
│   │   ├── api/              # rotas por módulo
│   │   ├── dominio/          # regras: formulário, condição, permissões
│   │   ├── analise/          # estatística, gráficos, scripts-modelo
│   │   └── exportacao/       # CSV, TSV, XLSX, PDF, Markdown
│   └── tests/
├── compartilhado/            # casos de teste comuns (JSON) para TypeScript e Python
├── supabase/migrations/      # esquema do banco em SQL versionado
├── scripts/                  # carga de municípios, dados demonstrativos, backup
├── docs/                     # este plano, decisões de arquitetura (ADR), manuais
├── vercel.json               # serviços e rotas
└── .github/workflows/        # integração contínua
```

A pasta `compartilhado/` resolve um ponto delicado: a lógica condicional e a validação existem em duas linguagens (TypeScript no aparelho, Python no servidor). Um mesmo conjunto de casos de teste em JSON é executado pelas duas implementações, o que garante que se comportem de forma idêntica.

### 5.5 Modelo de dados

```mermaid
erDiagram
    USUARIO ||--o{ PESQUISA_MEMBRO : participa
    USUARIO ||--o{ SOLICITACAO_PERFIL : solicita
    USUARIO ||--o{ DISPOSITIVO : habilita
    PESQUISA ||--o{ PESQUISA_MEMBRO : tem
    PESQUISA ||--o{ PESQUISA_MUNICIPIO : abrange
    MUNICIPIO ||--o{ PESQUISA_MUNICIPIO : recebe
    PESQUISA ||--|| FORMULARIO : usa
    FORMULARIO ||--o{ FORMULARIO_VERSAO : versiona
    FORMULARIO_VERSAO ||--o{ SUBMISSAO : origina
    PESQUISA ||--o{ SUBMISSAO : reune
    USUARIO ||--o{ SUBMISSAO : coleta
    DISPOSITIVO ||--o{ SUBMISSAO : envia
    MUNICIPIO ||--o{ SUBMISSAO : localiza
    SUBMISSAO ||--|{ SUBMISSAO_REVISAO : registra
    SUBMISSAO ||--o{ MIDIA : anexa
    PESQUISA ||--o{ RELATORIO_CAMPO : recebe
    USUARIO ||--o{ RELATORIO_CAMPO : escreve
    USUARIO ||--o{ AUDITORIA : gera
```

| Tabela | Conteúdo essencial |
|---|---|
| `usuario` | Identificador (o mesmo do Supabase Auth), nome, e-mail, perfil global, situação |
| `solicitacao_perfil` | Pedido de perfil de pesquisador, situação (pendente, aprovada, negada, automática), quem decidiu e quando |
| `configuracao` | Parâmetros do sistema, entre eles o modo de aceite de pesquisador (automático ou manual) |
| `pesquisa` | Nome, descrição, início e fim do período, situação (rascunho, em coleta, encerrada, arquivada), códigos de valores ausentes |
| `pesquisa_membro` | Vínculo usuário–pesquisa com o papel (coordenador, pesquisador, campo) |
| `municipio` | Código IBGE, nome, geometria (184 registros) |
| `pesquisa_municipio` | Municípios da pesquisa e meta de coletas de cada um |
| `formulario`, `formulario_versao` | Definição em JSON, número da versão, situação (rascunho, publicada), autor e data da publicação |
| `submissao` | Identificador gerado no aparelho, pesquisa, versão do formulário, autor, dispositivo, município declarado e detectado, localidade, ponto e precisão do GPS, horas de coleta e de recebimento, comentário |
| `submissao_revisao` | Respostas em JSON, número da revisão, motivo da retificação, autor, datas. Somente inserção: nenhuma revisão é alterada ou apagada |
| `midia` | Submissão, variável, tipo, tamanho, resumo SHA-256, caminho no Storage, confirmação |
| `relatorio_campo` | Pesquisa, autor, texto e/ou arquivo anexado |
| `dispositivo` | Usuário, nome do aparelho, plataforma, data de habilitação, última sincronização, revogação |
| `auditoria` | Quem fez o quê, em qual entidade, quando |

As respostas ficam em JSON por revisão, indexadas pelo nome da variável. Para o volume previsto (até 500 formulários), montar a tabela "larga" em memória no momento da análise é imediato e dispensa um esquema dinâmico de colunas.

### 5.6 Perfis e permissões

Perfis globais: **administrador**, **pesquisador**, **equipe de campo**. Papéis dentro de cada pesquisa: **coordenador**, **pesquisador membro**, **membro de campo**.

| Ação | Admin. | Coordenador | Pesquisador membro | Membro de campo |
|---|:---:|:---:|:---:|:---:|
| Convidar usuário para a plataforma | ✔ | ✔ (vinculando à sua pesquisa) | — | — |
| Decidir solicitações de perfil; configurar aceite automático ou manual | ✔ | — | — | — |
| Desativar usuário; revogar dispositivo | ✔ | — (apenas remover da pesquisa) | — | — (apenas os próprios aparelhos) |
| Criar pesquisa | Exige perfil global de pesquisador (quem cria torna-se coordenador) | | | |
| Editar dados da pesquisa, equipe, municípios e metas; encerrar e arquivar | — | ✔ | — | — |
| Editar formulário em rascunho | — | ✔ | ✔ | — |
| Publicar versão do formulário | — | ✔ | — | — |
| Coletar dados; escrever relatório de campo | — | ✔ | ✔ | ✔ |
| Retificar envio | — | ✔ (qualquer, com motivo) | Os próprios | Os próprios |
| Ver monitoramento da pesquisa | — | ✔ | ✔ | Apenas o próprio progresso |
| Análise, gráficos e exportação **pseudonimizada** | — | ✔ | ✔ | — |
| Ver ou exportar dados **identificados** | — | ✔ (auditado) | — | — |

O administrador só alcança dados de uma pesquisa tornando-se membro dela, o que fica registrado em auditoria (premissa P7).

---

## 6. Especificação dos módulos

### 6.1 Gestão de usuários e pesquisas

**Usuários.**

- O administrador ou o coordenador informa nome e e-mail do convidado. O sistema cria a conta com perfil de equipe de campo e gera um **link de primeiro acesso de uso único** (validade de 72 horas), que o convidante repassa. O link contém um código aleatório, guardado no banco apenas como resumo criptográfico. A senha é definida pelo próprio convidado; ninguém mais a conhece.
- A **redefinição de senha** segue o mesmo mecanismo: o administrador gera um novo link de uso único. Se um servidor de e-mail próprio (SMTP) for configurado, os links passam a ser enviados também por e-mail, e o usuário pode pedir a redefinição sozinho.
- Na tela "Meu perfil", o usuário pode **solicitar o perfil de pesquisador**. Conforme a configuração definida pelo administrador, o pedido é aceito de imediato (modo automático) ou fica pendente até a decisão de um administrador (modo manual).
- O administrador vê a lista de usuários, de solicitações pendentes e de dispositivos habilitados, e pode desativar contas e revogar dispositivos.

**Pesquisas.** A criação segue quatro passos:

1. **Dados básicos**: nome, descrição, início e fim do período de coleta.
2. **Localidades**: seleção de municípios do Ceará (busca por nome na lista dos 184) e meta de formulários de cada um; a meta total é a soma.
3. **Equipe**: inclusão de usuários existentes ou convite de novos, com o papel de cada um (coordenador, pesquisador, campo).
4. **Formulário**: criação no construtor ou importação de Markdown.

Situações da pesquisa: *rascunho* → *em coleta* (formulário publicado e período vigente) → *encerrada* (fim do período ou encerramento pelo coordenador) → *arquivada*. Inserção, alteração e remoção dos dados cadastrais seguem a premissa P8.

### 6.2 Construtor de formulários

#### 6.2.1 Tipos de pergunta

| Tipo | Uso | Variáveis geradas | Mensuração padrão |
|---|---|---|---|
| `texto_curto` | Resposta de uma linha | 1 (texto) | — |
| `texto_longo` | Resposta discursiva (dado qualitativo) | 1 (texto) | — |
| `inteiro`, `decimal` | Quantidades, com mínimo e máximo | 1 (número) | Escalar |
| `escolha_unica` | Uma opção entre várias; cada opção tem valor e rótulo | 1 (código) | Nominal (ou ordinal, se indicado) |
| `multipla_escolha` | Várias opções | 1 por opção (0/1) | Nominal |
| `escala` | Likert de 5 ou 7 pontos, numérica de 0 a 10, com rótulos nos extremos | 1 (número) | Ordinal |
| `data`, `hora` | Datas e horários | 1 | Escalar |
| `imagem`, `audio`, `video` | Mídia da câmera, do microfone ou da galeria | 1 (referência ao arquivo) | — |
| `nota` | Texto de orientação ao entrevistador | Nenhuma | — |

Cada pergunta admite ainda: obrigatoriedade, texto de ajuda, restrições (mínimo, máximo, tamanho, expressão regular) e marcação de **dado sensível** com o tratamento desejado (`hash`, `remover` ou `generalizar`), usada pela pseudonimização (seção 6.5.4). O nível de mensuração (nominal, ordinal, escalar) determina quais estatísticas e gráficos a análise oferece para cada variável.

#### 6.2.2 Variáveis e visão planilha

- Ao criar uma pergunta, o sistema gera o nome da variável (`q01`, `q02`, …; para múltipla escolha, `q05_1`, `q05_2`, …). O pesquisador pode renomear; o sistema impede duplicidade e nomes inválidos (letras minúsculas, dígitos e sublinhado, começando por letra).
- A **visão planilha** apresenta o dicionário de dados em grade editável: uma linha por variável, com nome, enunciado, tipo, valores e rótulos, mensuração, obrigatoriedade, condição e tratamento de dado sensível. É o equivalente da folha *survey* do XLSForm e atende ao item g da especificação.
- O dicionário é exportado junto com os dados (seção 6.5.5).

#### 6.2.3 Lógica condicional e valores ausentes

- Em cada pergunta, o campo "Exibir somente se" define uma condição sobre respostas anteriores: `[variável] [operador] [valor]`, combináveis com E/OU. Operadores: igual, diferente, maior, menor, maior ou igual, menor ou igual, contém (para múltipla escolha), respondida.
- O exemplo da especificação (responder "sim" na questão 10 leva à 11; caso contrário, à 12) é expresso com duas condições: a questão 11 é exibida se `q10 = 1`; a 12, se `q10 = 2`.
- A condição é guardada como estrutura de dados, nunca como código executável, e é avaliada da mesma forma no aparelho e no servidor (casos de teste compartilhados, seção 5.4).
- Pergunta não exibida recebe **Não se aplica**; pergunta opcional deixada em branco recebe **Sem resposta**. Os códigos de exportação são configuráveis por pesquisa (padrão: `-7` e `-9` para variáveis numéricas e categóricas; `NSA` e vazio para texto). As análises excluem ambos e informam o número de casos válidos.

#### 6.2.4 Formato Markdown de formulário

O formato foi desenhado para ser legível em qualquer visualizador de Markdown, fácil de escrever à mão e sem perda na ida e volta (importar, editar graficamente, exportar).

Regras:

1. Cabeçalho YAML opcional com `titulo`, `descricao` e `versao`.
2. Título de nível 1 (`#`) abre uma **seção**; título de nível 2 (`##`) é uma **pergunta**. Parágrafo logo abaixo da pergunta é o texto de ajuda.
3. O nome da variável pode vir antes do enunciado (`## q10. Enunciado`). Se faltar, o sistema gera.
4. Atributos ficam entre chaves ao fim do título, na sintaxe de atributos do Pandoc: `{tipo=inteiro min=0 max=120 obrigatoria}`.
5. Opções são itens de lista. `- ( ) Rótulo` indica escolha única; `- [ ] Rótulo` indica múltipla escolha. O valor pode ser explicitado: `- (1) Sim`, `- [3] Feijão`.
6. Sem atributos, o tipo é inferido: lista com parênteses é escolha única; com colchetes, múltipla escolha; sem lista, texto curto. Asterisco ao fim do enunciado marca pergunta obrigatória.
7. Condição: `se="q10 = 1"`. Operadores `=`, `!=`, `>`, `>=`, `<`, `<=`, `contem`; conectivos `e`, `ou`; parênteses.
8. Dado sensível: `sensivel=hash`, `sensivel=remover` ou `sensivel=generalizar`.

Exemplo (trecho do formulário demonstrativo):

````markdown
---
titulo: Pesquisa demonstrativa — regularização fundiária
versao: 1
---

# Identificação

## q01. Nome do(a) entrevistado(a) {tipo=texto_curto obrigatoria sensivel=hash}

## q02. CPF {tipo=texto_curto padrao="\d{11}" sensivel=hash}

Somente números.

## q03. Idade em anos completos {tipo=inteiro min=18 max=120 obrigatoria}

# Situação do imóvel

## q10. A família possui título de domínio do imóvel? {tipo=escolha_unica obrigatoria}

- (1) Sim
- (2) Não

## q11. Em que ano o título foi emitido? {tipo=inteiro min=1900 max=2027 se="q10 = 1"}

## q12. Qual o principal motivo de não possuir o título? {tipo=texto_longo se="q10 = 2"}

## q13. O que a família produz no imóvel? {tipo=multipla_escolha}

- [1] Milho
- [2] Feijão
- [3] Mandioca
- [4] Criação de animais

## q14. Satisfação com o atendimento recebido {tipo=escala min=1 max=5 rotulo_min="Muito insatisfeito" rotulo_max="Muito satisfeito"}

## q15. Foto da frente do imóvel {tipo=imagem}
````

Na importação, erros e avisos são apresentados com o número da linha (por exemplo, variável repetida ou condição que cita variável inexistente), e o formulário abre no construtor gráfico para ajustes. A exportação gera sempre a forma canônica, com todos os atributos explícitos.

#### 6.2.5 Exportação em PDF

O PDF é um **questionário imprimível**: cabeçalho com a identidade visual, seções, enunciados numerados, caixas de marcação para as opções, linhas para respostas abertas e indicação textual dos saltos ("se respondeu Não, vá para a questão 12"). Além de documentar o instrumento (por exemplo, para submissão a comitê de ética), serve como contingência em papel no campo.

#### 6.2.6 Versões

O formulário nasce como rascunho. **Publicar** cria a versão 1, imutável. Qualquer alteração posterior gera um novo rascunho, que ao ser publicado se torna a versão seguinte. Os aparelhos baixam a versão mais recente na próxima sincronização; envios já feitos permanecem ligados à versão em que foram preenchidos, e retificações usam essa mesma versão, como faz o ODK Collect (ODK, 2026c). Recomenda-se não renomear variáveis depois da primeira coleta; o construtor avisa quando isso ocorre.

### 6.3 Coleta em campo (offline)

#### 6.3.1 Ciclo de uso

1. **Habilitar o aparelho** (uma vez, com rede): abrir o endereço, instalar o aplicativo na tela inicial, entrar com e-mail e senha, nomear o aparelho e ativar o bloqueio por biometria ou PIN.
2. **Baixar a pesquisa** (com rede): o aplicativo guarda localmente o formulário, as opções, os municípios da pesquisa e as metas.
3. **Coletar** (com ou sem rede): novo formulário → respostas com salvamento automático → mídias → comentário → finalizar. A localização é capturada automaticamente.
4. **Sincronizar** (quando houver rede): o aplicativo avisa e envia.
5. **Retificar**, se necessário, com indicação do motivo.
6. **Escrever o relatório de campo** da pesquisa, digitado ou anexado (PDF, DOCX ou TXT).

#### 6.3.2 Armazenamento local

- Banco local (IndexedDB) com as coleções: pesquisas baixadas, formulários (rascunhos, finalizados, sincronizados), mídias, fila de envio e configuração do aparelho.
- Antes de criar um formulário ou anexar uma mídia, o aplicativo verifica o limite de formulários não sincronizados (padrão 100) e o espaço efetivamente disponível, e solicita ao navegador armazenamento persistente.
- Fotos são redimensionadas (lado maior de 2.000 px) e comprimidas antes de gravar. Os limites da especificação (imagem 10 MB, vídeo 20 MB, áudio 10 MB) são conferidos no aparelho e novamente no servidor.
- Os dados sincronizados permanecem no aparelho até o encerramento da pesquisa; depois disso, com tudo enviado, são expurgados mediante aviso.
- Formulários e mídias são gravados **cifrados** (D22) e em transações com **durabilidade estrita** (D23): o navegador só confirma a gravação depois de escrevê-la no armazenamento, o que protege a última gravação numa queda brusca de energia.

#### 6.3.3 Preenchimento

- Em celulares, uma pergunta por tela, com barra de progresso e botões grandes; em tablets, perguntas agrupadas por seção.
- Validação imediata (obrigatoriedade, limites, formato) e aplicação automática dos saltos.
- **Localização**: latitude, longitude, precisão em metros e hora da leitura, obtidas do GPS do aparelho (funciona sem rede, embora a primeira leitura demore mais). Se a permissão for negada ou não houver sinal, o formulário é aceito e sinalizado como "sem localização". O coletor também informa o município, o que permite conferir a leitura do GPS.
- **Comentário** livre em cada formulário.
- **Mídias**: câmera, microfone ou galeria, com pré-visualização e possibilidade de refazer.

#### 6.3.4 Sincronização

```mermaid
sequenceDiagram
    autonumber
    participant C as Aplicativo de Coleta
    participant A as API (FastAPI)
    participant S as Storage
    participant B as Banco
    Note over C: Sem rede, tudo fica gravado no aparelho
    C->>C: Detecta conexão e avisa o usuário
    C->>A: Envia lote de respostas (JSON, idempotente)
    A->>B: Valida contra a versão do formulário e grava revisões
    A-->>C: Situação de cada item (aceito, já recebido, rejeitado)
    loop Para cada mídia pendente
        C->>A: Pede autorização de envio
        A-->>C: URL assinada
        C->>S: Envia o arquivo diretamente
        C->>A: Confirma o envio
        A->>S: Confere tipo e tamanho
        A->>B: Registra a mídia
    end
    A-->>C: Formulário marcado como sincronizado
```

- **Quando ocorre**: ao abrir o aplicativo, ao recuperar a conexão, periodicamente enquanto aberto e pelo botão "Sincronizar agora". Um aviso informa quantos formulários e quantos megabytes serão enviados; o envio das respostas começa em seguida, e o das mídias pode exigir confirmação (opção do usuário, útil em rede móvel).
- **Idempotência**: cada formulário recebe no aparelho um identificador único; reenviar o mesmo conteúdo não gera duplicata. Uma queda de conexão no meio do envio é resolvida com simples repetição.
- **Mídias**: seguem direto para o Storage. Para arquivos acima de 6 MB ou redes instáveis, o Supabase recomenda o envio retomável (SUPABASE, 2026d), que será adotado se o piloto mostrar falhas com o envio simples.
- **Visibilidade**: cada formulário exibe sua situação, e o aplicativo mostra permanentemente o número de pendências.

#### 6.3.5 Situações de um formulário e retificação

```mermaid
stateDiagram-v2
    [*] --> Rascunho
    Rascunho --> Finalizado: validar e concluir
    Finalizado --> Enviando: conexão disponível
    Enviando --> Sincronizado: respostas e mídias confirmadas
    Enviando --> Pendente: falha de rede ou rejeição
    Pendente --> Enviando: nova tentativa
    Sincronizado --> Retificado: edição com motivo
    Finalizado --> Retificado: edição com motivo
    Retificado --> Enviando: nova revisão
    Sincronizado --> [*]: expurgo após o encerramento
```

A retificação cria uma nova revisão, com motivo obrigatório. O formulário passa a exibir "Retificado em dd/mm/aaaa hh:mm por Fulano", e o histórico de revisões fica disponível ao coordenador. As análises usam sempre a revisão mais recente.

#### 6.3.6 Habilitação do aparelho e biometria

- **Sessão duradoura**: após a entrada inicial, a sessão é renovada automaticamente; e-mail e senha não são pedidos de novo enquanto o aparelho não for revogado.
- **Bloqueio local**: a abertura do aplicativo exige a biometria do aparelho, por meio da API WebAuthn com verificação do usuário, ou um PIN de seis dígitos como alternativa sempre disponível.
- **Limite a declarar**: sem rede, o servidor não pode conferir a prova biométrica. Nesse caso o desbloqueio funciona como trava do aplicativo, não como garantia criptográfica. A extensão PRF do WebAuthn permite derivar da chave de acesso (desbloqueada por biometria) uma chave para cifrar os dados locais. Segundo levantamento de dezembro de 2026, ela funciona no Android (Chrome, com o Gerenciador de Senhas do Google) e no iOS/iPadOS com Safari 18 ou superior (Chaves do iCloud), com variações entre provedores; a própria fonte recomenda tratá-la como recurso opcional, sempre com alternativa (DELITZ, 2025). Por decisão de 27/12/2026 (D22), ela é usada na Fase 3 onde houver suporte, sempre com o PIN como alternativa.
- **Aparelho habilitado**: a API só aceita envios de aparelhos registrados e não revogados, vinculados ao usuário que os habilitou.
- **Revogação**: o administrador ou o próprio usuário pode revogar um aparelho; a partir daí ele não sincroniza e a sessão é encerrada no contato seguinte. O apagamento dos dados locais nesse contato é uma opção explícita da revogação.
- O funcionamento do desbloqueio biométrico **sem rede** em Android e iOS é objeto de prova de conceito na Fase 0; se falhar em alguma plataforma, o PIN passa a ser o mecanismo padrão nela.

#### 6.3.7 Android e iOS: diferenças tratadas

| Aspecto | Android (Chrome) | iPhone/iPad (Safari) |
|---|---|---|
| Instalação | O navegador oferece a instalação | Manual: Compartilhar → Adicionar à Tela de Início; o aplicativo mostra o passo a passo |
| Persistência dos dados | Solicitação de armazenamento persistente | A instalação na tela inicial é obrigatória (seção 5.3); a entrada deve ser feita dentro do aplicativo instalado. Remover o ícone da tela inicial apaga os dados locais, por isso o aplicativo alerta permanentemente sobre pendências |
| Envio com o aplicativo fechado | Possível como melhoria futura (sincronização em segundo plano) | Não disponível; envio apenas com o aplicativo aberto |
| Gravação de áudio | Formato WebM/Opus | Formato MP4/AAC; o servidor aceita ambos |
| Versões mínimas | Chrome atual, Android 10 ou superior | iOS/iPadOS 17 ou superior (recomendado 18) |

#### 6.3.8 Aviso sem internet e cópia de segurança manual

**Aviso sem internet (D21).** Toda vez que o aplicativo abre ou fica sem internet, aparece uma janela com quatro orientações em linguagem simples: não limpar os dados do navegador, não desinstalar o aplicativo antes do envio, salvar a cópia de segurança e abrir o aplicativo quando a internet voltar. A janela fecha com um toque em **Entendi**; uma faixa permanece na tela enquanto durar a falta de conexão e reabre as orientações. A versão da Fase 0 já está publicada e coberta por teste automatizado.

**Cópia de segurança (D20).**

- O botão **Salvar cópia de segurança** gera um ou mais arquivos (até 50 MB cada, por causa das fotos), com os formulários ainda não confirmados pelo servidor, as mídias e um resumo (quantidade de formulários e soma de verificação SHA-256).
- Cada arquivo recebe uma chave aleatória (AES-256-GCM), protegida com a chave pública da pesquisa (RSA-OAEP, 3.072 bits, D24). A chave privada não sai do servidor: o pesquisador não precisa de senha, e um arquivo extraviado não expõe os entrevistados, como pede o dever de segurança da LGPD (BRASIL, 2018, art. 46).
- No Android, o arquivo vai para a pasta de downloads ou para o menu de compartilhamento; no iPhone/iPad, para o app Arquivos pelo menu de compartilhamento.
- A importação é feita na interface web pelo coordenador ou pelo próprio pesquisador: o servidor decifra, confere a soma, valida cada formulário e grava sem duplicar (identificador único por formulário). Arquivos de outra pesquisa ou adulterados são recusados com mensagem clara.
- O aplicativo mostra quantos formulários aguardam envio e sugere salvar a cópia depois de 20 formulários ou de 24 horas sem sincronizar (valores ajustáveis pelo coordenador).

**Limites que permanecem.** Se a pessoa limpar os dados do navegador antes de enviar e sem ter salvo a cópia, os dados se perdem; o aviso e a cópia existem para reduzir esse risco. Um aparelho desbloqueado nas mãos de outra pessoa, com o aplicativo aberto, continua vulnerável; o bloqueio automático após inatividade reduz essa janela.

### 6.4 Monitoramento

- **Mapa** do Ceará com os limites municipais e um ponto por formulário recebido (agrupados quando próximos). Ao tocar em um ponto: quem coletou, quando, município e situação.
- **Progresso geral**: formulários recebidos sobre a meta total, em número e percentual (no exemplo da especificação, *N* de 170).
- **Progresso por município**: tabela e coloração do mapa pelo percentual da meta; ao selecionar um município, o painel passa a mostrar apenas os números dele (*N* de 100 em Caucaia, *N* de 50 em Brejo Santo, *N* de 20 em Maranguape).
- **Por coletor**: formulários enviados, data da última sincronização e pendências informadas pelo aparelho.
- **Evolução diária** da coleta.
- **Sinalizações de qualidade**: sem localização; ponto fora do município declarado (verificação espacial no servidor); precisão do GPS acima de 100 m; retificado; hora do aparelho divergente da hora de recebimento.
- **Atualização**: consulta periódica a cada 30 segundos, suspensa quando a aba não está visível. Para 10 usuários, isso dispensa conexões permanentes e atende ao "tempo real" da especificação com atraso máximo de meio minuto.

### 6.5 Análise, visualização, anonimização e exportação

#### 6.5.1 Estatística descritiva

- Seleção das variáveis a analisar e filtros por município, coletor, período e valores de outra variável (subgrupos).
- Variáveis escalares: casos válidos, ausentes (por tipo), média, mediana, moda, desvio padrão, variância, mínimo, máximo, quartis, amplitude interquartil, assimetria, curtose e intervalo de confiança de 95% da média.
- Variáveis categóricas e ordinais: frequências absolutas, relativas e acumuladas; para múltipla escolha, frequência por opção.
- Tabelas de contingência entre duas variáveis categóricas.

#### 6.5.2 Associação e testes

| Situação | Técnica |
|---|---|
| Duas variáveis escalares | Correlação de Pearson; matriz de correlações |
| Variáveis ordinais ou não normais | Correlação de Spearman e de Kendall |
| Duas variáveis categóricas | Qui-quadrado de independência com V de Cramér; teste exato de Fisher em tabelas 2 × 2 com frequências esperadas baixas |
| Escalar entre dois grupos | Teste *t* de Welch; Mann–Whitney |
| Escalar entre três ou mais grupos | ANOVA de um fator; Kruskal–Wallis |
| Normalidade | Shapiro–Wilk |
| Consistência interna de escalas Likert | Alfa de Cronbach |

Cada resultado apresenta o método usado, o número de casos válidos, a estatística, o valor-*p*, uma medida de tamanho de efeito quando aplicável e um aviso quando os pressupostos do teste não são atendidos.

#### 6.5.3 Gráficos

Barras e colunas, setores, histograma, diagrama de caixa, dispersão, linha (série temporal) e barras empilhadas para escalas Likert. São gerados no servidor com Matplotlib e entregues em SVG (tela) e PNG (relatório), sempre acompanhados da tabela de dados correspondente. Gráficos mais elaborados ficam para ferramentas externas, como prevê a especificação.

#### 6.5.4 Pseudonimização de dados pessoais

- As variáveis marcadas como sensíveis são tratadas **por padrão** em telas, análises, gráficos e exportações:
  - `hash`: substituição por um código derivado por **HMAC-SHA-256** com chave secreta específica da pesquisa. O mesmo CPF gera sempre o mesmo código dentro da pesquisa, o que preserva a identificação de registros repetidos sem revelar o valor.
  - `remover`: a variável é omitida.
  - `generalizar`: idade em faixas, data reduzida ao ano, coordenadas arredondadas ou substituídas pelo município.
- **Por que não um hash simples**: o CPF tem nove dígitos livres e dois verificadores, isto é, no máximo um bilhão de valores válidos. Um hash sem chave pode ser revertido testando todos eles. Com HMAC, a reversão exige a chave, mantida apenas no servidor.
- **Enquadramento legal**: enquanto a chave existir, trata-se de pseudonimização. A LGPD a define, no artigo sobre estudos em saúde pública, como o tratamento em que a associação ao indivíduo só é possível com informação adicional mantida separadamente pelo controlador, em ambiente controlado e seguro (BRASIL, 2018, art. 13, § 4º); a definição é usada aqui por analogia. O dado só deixa de ser pessoal quando a anonimização não puder ser revertida com esforços razoáveis (BRASIL, 2018, art. 12). Combinações de município, idade e outras características podem reidentificar pessoas mesmo sem nome ou CPF; por isso as coordenadas também têm opção de generalização.
- A exportação identificada é restrita ao coordenador e registrada em auditoria.

#### 6.5.5 Exportação e relatórios

- **Dados**: CSV, TSV e XLSX. Opções: códigos ou rótulos; separador ponto e vírgula e marca de ordem de bytes para abertura direta no Excel em português; tratamento das coordenadas (exatas, arredondadas, só município, removidas).
- **Dicionário de variáveis** e metadados da pesquisa (versão do formulário, data, filtros aplicados) acompanham toda exportação; no XLSX, em planilhas separadas.
- **Mídias**: lista com vínculos de acesso temporário; o download em lote fica fora da v1.
- **Relatório em PDF**: o pesquisador escolhe tabelas e gráficos gerados na sessão de análise; o relatório inclui cabeçalho com a identidade visual, descrição da pesquisa, método de cada análise e data de geração.

#### 6.5.6 Scripts de análise

- **Na v1**: cada análise pronta é implementada como um script Python curto e parametrizado. O botão "Ver script" mostra o código com os parâmetros escolhidos, e o pesquisador pode baixá-lo e executá-lo em seu computador sobre o CSV exportado, obtendo o mesmo resultado.
- **Depois da v1**: edição e execução de scripts pelo pesquisador, no próprio navegador, com Pyodide (Python compilado para WebAssembly). Assim, nenhum código de usuário é executado no servidor.

---

## 7. Identidade visual e interface

### 7.1 Elementos extraídos do site do CCTERRA

A inspeção das folhas de estilo do site (PROJETO CIENTISTA CHEFE TERRA, 2026) identificou a paleta e a tipografia abaixo. As razões de contraste foram calculadas pela fórmula das WCAG.

| Nome no site | Cor | Uso no site | Contraste com branco | Contraste com preto | Uso proposto na plataforma |
|---|---|---|:---:|:---:|---|
| `lightBrown` | `#BF3B0C` | Fundo geral | 5,46 | 3,85 | Botões e ações primárias (texto branco) |
| `cor1b` | `#872F12` | Fundo das seções | 8,59 | 2,45 | Cabeçalho do aplicativo (texto branco) |
| `darkBrown` | `#62210B` | Destaques escuros | 12,06 | 1,74 | Títulos e texto sobre fundo claro |
| `yellow` | `#FCB603` | Barra de navegação | 1,77 | 11,83 | Faixa de navegação e avisos (somente texto escuro) |
| `orange` / `cor6b` | `#F48331` | Cartões | 2,58 | 8,14 | Cartões de destaque e indicadores (texto escuro) |
| `cor2b` | `#E65036` | Faixa dos títulos | 3,77 | 5,57 | Realces; texto branco apenas em corpo grande |
| `cor3b` | `#F2672D` | Sobreposições | 3,11 | 6,75 | Estados de foco e seleção |
| `cor5b` | `#C99989` | Detalhes | 2,50 | 8,40 | Bordas e superfícies secundárias |
| (verde) | `#47A545` | Detalhe | 3,12 | 6,74 | Situação "sincronizado" (ícone e texto escuro) |

- **Tipografia**: Montserrat (títulos e interface), Squada One (título de exibição do logotipo) e Montez (cursiva decorativa). Na plataforma: Montserrat para títulos e botões; fonte do sistema para textos longos e campos, o que elimina o carregamento de fontes adicionais; Squada One somente junto ao logotipo; Montez não será usada.
- **Formas**: cantos bem arredondados (raio de 1 rem) em cartões e botões; sombra de texto preta e dura nos títulos do site, reservada na plataforma à tela de abertura.
- **Acessibilidade herdada**: o site oferece controle de tamanho da letra (A+, A, A−); a plataforma reproduz o recurso.
- **Logotipo**: o mesmo do site (`CC_Terra.png`), a ser fornecido em arquivo original pelo solicitante.

### 7.2 Adaptação a uma ferramenta de trabalho

O site é uma página institucional com fundos escuros e saturados. Em formulários longos, tabelas e uso sob sol, esse esquema reduz a legibilidade. A proposta mantém a identidade reconhecível e inverte a relação figura–fundo:

- superfícies claras e quentes (branco e um creme derivado, `#FFF8F1`) para áreas de leitura e preenchimento;
- marrom no cabeçalho, amarelo na faixa de navegação, laranja nos cartões e botões primários em `#BF3B0C`;
- texto principal em marrom muito escuro (contraste de 11,45 de `#62210B` sobre `#FFF8F1`);
- cores de situação consistentes em todo o sistema: verde (sincronizado, concluído), amarelo (pendente), vermelho-alaranjado (erro, atenção), sempre acompanhadas de ícone e texto, nunca apenas de cor.

Todas as combinações de texto adotadas atendem ao nível AA das WCAG 2.2: contraste mínimo de 4,5:1 para texto e de 3:1 para texto grande e componentes (W3C, 2023).

---

## 8. Requisitos transversais

### 8.1 Segurança e privacidade

| Ameaça | Controles |
|---|---|
| Acesso por terceiros (o endereço é público) | Cadastro público desativado; convites de uso único; senha de no mínimo 10 caracteres; segundo fator (TOTP) opcional para administradores e coordenadores; limites de tentativas do serviço de autenticação |
| Acesso a pesquisa alheia ou elevação de privilégio | Verificação de pertencimento à pesquisa em todas as rotas; testes automatizados da matriz da seção 5.6; segurança em nível de linha habilitada no banco sem políticas para os papéis públicos, de modo que a chave pública do Supabase não lê nenhuma tabela |
| Exposição de identificadores | Pseudonimização por padrão; acesso identificado restrito e auditado |
| Exposição de mídias | Repositório privado; URLs assinadas de curta duração; nomes de arquivo aleatórios |
| Arquivo malicioso | Lista de tipos permitidos; conferência de tipo real e tamanho no servidor; anexos sempre entregues como download |
| Injeção de SQL ou de scripts | Consultas parametrizadas; validação de entrada (Pydantic); rótulos em Markdown renderizados sem HTML bruto; política de segurança de conteúdo (CSP) e demais cabeçalhos recomendados no guia de PWA do Next.js (VERCEL, 2026g) |
| Sequestro de sessão | HTTPS em tudo; tokens de curta duração com renovação; CSP restritiva; revogação de dispositivo |
| Perda ou roubo do aparelho | Bloqueio por biometria ou PIN, também após inatividade; dados locais cifrados (D22); revogação remota; sincronização o mais cedo possível |
| Perda dos dados no aparelho (limpeza, desinstalação, troca) | Aviso sem internet (D21); gravação durável e armazenamento persistente (D23); cópia de segurança manual (D20) |
| Extravio de um arquivo de cópia de segurança | Arquivo cifrado com a chave pública da pesquisa; só o servidor o abre (D20, D24) |
| Execução de código arbitrário no servidor | Nenhum script de usuário roda no servidor (decisão D2) |
| Perda de dados no servidor | Exportação semanal cifrada do banco por tarefa automática; revisões somente por inserção; cópia local nos aparelhos até o encerramento |
| Vazamento de segredos | Segredos apenas em variáveis de ambiente da Vercel; `.env.example` sem valores; varredura de segredos no GitHub |
| Dependências vulneráveis | `pip-audit` e `npm audit` na integração contínua; atualizações automáticas de segurança |
| Pausa do projeto gratuito por inatividade | Tarefa diária que consulta o banco; aviso ao administrador |

A verificação final de segurança (Fase 6) usa como roteiro o nível 1 do OWASP ASVS, versão 5.0 (OWASP, 2025).

**Proteção de dados pessoais.** O protótipo opera com dados fictícios (P2). Antes de qualquer coleta real, recomenda-se cumprir a lista abaixo:

1. confirmar a base legal do tratamento; para órgãos de pesquisa, a LGPD prevê a realização de estudos, garantida, sempre que possível, a anonimização dos dados (BRASIL, 2018, art. 7º, IV, e art. 11, II, "c");
2. obter aprovação do comitê de ética, quando exigida, e incluir o registro de consentimento no formulário (CONSELHO NACIONAL DE SAÚDE, 2012, 2016);
3. coletar apenas o necessário e marcar como sensíveis todas as variáveis identificadoras;
4. sair dos planos gratuitos (seção 5.3) e manter banco e funções na região de São Paulo;
5. definir prazo de retenção e procedimento de descarte dos dados e da chave de pseudonimização.

### 8.2 Facilidade de uso e acessibilidade

- **Coleta**: uma decisão por tela; salvamento automático; indicador permanente de conexão e de pendências; mensagens de erro junto ao campo; nenhum dado perdido ao girar a tela, fechar o aplicativo ou ficar sem bateria.
- **Alvos de toque** de no mínimo 44 × 44 px na coleta. O mínimo normativo do nível AA é 24 × 24 px; 44 × 44 px corresponde ao critério de nível AAA (W3C, 2023) e é mais adequado ao uso em pé, ao ar livre.
- **Web**: criação de pesquisa guiada em passos; pré-visualização do formulário em moldura de celular; estados vazios com orientação sobre o próximo passo.
- **Linguagem**: termos do domínio (pesquisa, formulário, coleta, retificação), sem jargão técnico.
- **Acessibilidade**: nível AA das WCAG 2.2; navegação completa por teclado nas ferramentas web; rótulos para leitores de tela; controle de tamanho da letra.
- **Avaliação**: ao fim do piloto, aplicação da Escala de Usabilidade do Sistema (BROOKE, 1996) à equipe e observação de tarefas típicas. Com cerca de 10 participantes, o resultado é indicativo, não conclusivo.

### 8.3 Responsividade

| Módulo | Projeto prioritário | Comportamento nos demais tamanhos |
|---|---|---|
| Coleta | Celular (a partir de 360 px de largura) | Em tablet, perguntas por seção e duas colunas quando couber |
| Gestão | Computador e celular | Tabelas viram cartões em telas estreitas |
| Monitoramento | Computador e tablet | Em celular, mapa em tela cheia e indicadores em painel deslizante |
| Construtor | Computador e tablet (a partir de 768 px) | Em celular, pré-visualização e edições simples |
| Análise | Computador | Em tablet, painéis empilhados; gráficos vetoriais se ajustam à largura |

Pontos de quebra: 360, 768, 1.024 e 1.280 px.

### 8.4 Desempenho

Metas definidas para este protótipo (a medir na Fase 6):

| Indicador | Meta |
|---|---|
| Abertura da Coleta já instalada, sem rede | Até 1 s |
| Primeira carga da Coleta em rede 4G, aparelho intermediário | Até 3 s |
| Troca de pergunta e salvamento automático | Imperceptíveis (menos de 100 ms) |
| Páginas web | Limiares "bons" dos indicadores essenciais da web: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1 (GOOGLE, 2026a) |
| API em operação normal | 95% das respostas em até 500 ms |
| Partida a frio da API | Até 3 s |
| Análise descritiva de 500 formulários × 100 variáveis | Até 5 s |

Medidas previstas: bibliotecas científicas carregadas apenas nas rotas de análise; se, mesmo assim, a partida a frio das rotas de sincronização ultrapassar a meta, a análise é separada em um segundo serviço Python (decisão a tomar com as medições da Fase 0); índices no banco por pesquisa, município e geometria; malha municipal simplificada para o mapa; paginação nas listagens.

### 8.5 Simplicidade

- Um repositório, um projeto na Vercel, um projeto no Supabase.
- Uma única camada de autorização (a API).
- Sem filas, sem conexões permanentes, sem microsserviços; consulta periódica onde bastar.
- Esquema do banco em SQL versionado, legível sem ferramentas.
- Poucas dependências, todas de uso amplo; cada nova dependência é justificada em registro de decisão (`docs/adr/`).
- Funcionalidade fora da especificação só entra se reduzir risco ou esforço.

---

## 9. Plano de execução

### 9.1 Modo de trabalho

- **Fluxo no Git**: o ramo `main` é protegido; cada fase tem seu ramo (`fase-0-fundacao`, `fase-1-gestao`, …) e entra por *pull request* com a integração contínua aprovada. A Vercel publica uma **prévia** de cada *pull request*; depois da validação do solicitante, a junção em `main` publica a **produção do protótipo**.
- **Acompanhamento**: no GitHub, um marco (*milestone*) por fase e uma *issue* por entrega, organizados em um quadro do GitHub Projects. Mensagens de *commit* no padrão Conventional Commits.
- **Ambientes**:

| Ambiente | Interface e API | Banco e arquivos | Dados |
|---|---|---|---|
| Local | `vercel dev` | Supabase local (CLI + Docker) | Descartáveis, recriados a cada teste |
| Prévia | Vercel, uma por *pull request* | Projeto Supabase `trabalho-de-campo` (D10) | Sintéticos e demonstrativos |
| Produção do protótipo | Vercel, ramo `main` | Projeto Supabase `trabalho-de-campo` (D10) | Pesquisa demonstrativa (fictícia) |

- **Migrações do banco**: SQL versionado, aplicado primeiro no ambiente local e depois no projeto remoto, antes da junção em `main`. A aplicação no ambiente de demonstração sempre depende de confirmação do solicitante.
- **Definição de pronto** de cada entrega: código revisado; testes automatizados aprovados; critérios de aceite verificados na prévia; documentação atualizada; nenhum segredo no repositório.

### 9.2 Visão geral das fases

```mermaid
flowchart LR
    F0["Fase 0: fundação e provas de conceito"] --> F1["Fase 1: identidade, acesso e gestão"]
    F1 --> F2["Fase 2: construtor de formulários"]
    F2 --> F3["Fase 3: coleta offline e sincronização"]
    F3 --> F4["Fase 4: monitoramento"]
    F3 --> F5["Fase 5: análise e exportação"]
    F4 --> F6["Fase 6: endurecimento e piloto"]
    F5 --> F6
```

| Fase | Resultado visível | Porte relativo | Depende de |
|---|---|:---:|---|
| 0 | Endereço na Vercel com interface e API; aplicativo de prova instalado em Android e iOS | Médio | — |
| 1 | Entrada por convite, perfis, cadastro de pesquisas com municípios e metas | Médio | 0 |
| 2 | Formulários criados graficamente ou importados de Markdown; exportação em Markdown e PDF | Grande | 1 |
| 3 | Coleta sem rede em campo, com sincronização, mídias, retificação e relatório | Grande | 2 |
| 4 | Mapa e percentuais por pesquisa e por município | Médio | 3 |
| 5 | Estatística, gráficos, pseudonimização, exportações e relatório em PDF | Grande | 3 |
| 6 | Pesquisa demonstrativa executada pela equipe; relatório do piloto | Médio | 4 e 5 |

As Fases 4 e 5 podem avançar em paralelo. A Fase 5 pode começar com dados sintéticos antes de a Fase 3 terminar, desde que o modelo de formulário da Fase 2 esteja estável.

### 9.3 Fases em detalhe

#### Fase 0 — Fundação e provas de conceito

**Objetivo**: montar a base do projeto e testar, antes de qualquer outra coisa, os dois maiores riscos técnicos (R1 e R2).

Entregas:

1. Repositório com a estrutura da seção 5.4, README, `.env.example`, integração contínua (lint, testes, auditoria de dependências) e proteção do ramo `main`.
2. Projeto na Vercel com dois serviços (Next.js em `/` e FastAPI em `/api`), região `gru1`, e a rota `/api/v1/saude` respondendo pelo mesmo domínio.
3. Projeto Supabase `trabalho-de-campo` na região de São Paulo (`sa-east-1`), com PostGIS habilitado, cadastro público desativado e migração inicial (D10).
4. **Aplicativo de prova** (PWA mínima) que: instala-se no Android e no iOS; abre sem rede; grava e relê 100 registros e 10 fotos no IndexedDB; obtém a posição do GPS sem rede; desbloqueia por biometria sem rede; conserva os dados depois de o aparelho ser reiniciado. A persistência prolongada no iOS (mais de 7 dias) é observada em paralelo durante as Fases 1 a 3.
5. Medição da partida a frio da API com pandas, SciPy e Matplotlib importados.
6. Registros de decisão (ADR) com os resultados e, se necessário, acionamento das contingências de R1 e R2.
7. Logotipo do CCTERRA nos ícones e no cabeçalho, e aviso sem internet (D21), acrescentados em 27/12/2026.

Critérios de aceite:

- [ ] O endereço público abre a página inicial, e `/api/v1/saude` responde pelo mesmo domínio.
- [ ] Envio a `main` publica automaticamente; cada *pull request* gera uma prévia.
- [ ] O aplicativo de prova passa no roteiro de dispositivos (`docs/testes/dispositivos.md`) em um Android e em um iPhone ou iPad.
- [ ] A partida a frio foi medida, e a decisão sobre separar o serviço de análise está registrada.

**Validação pelo solicitante**: instalar o aplicativo de prova nos aparelhos de teste e executar o roteiro.

#### Fase 1 — Identidade visual, acesso e gestão

Entregas:

1. Tokens de identidade (cores, tipografia, raios), componentes básicos, cabeçalho, navegação, controle de tamanho da letra e tela de entrada (seção 7).
2. Autenticação: entrada e saída; convites e redefinição de senha por link de uso único; segundo fator (TOTP) opcional para administradores e coordenadores.
3. Usuários: lista, convite, desativação; solicitação de perfil de pesquisador; configuração do aceite automático ou manual.
4. Pesquisas: assistente de criação (o passo do formulário fica provisório até a Fase 2), situações, edição, encerramento e arquivamento; geração do par de chaves de cada pesquisa (D24).
5. Carga dos 184 municípios do Ceará com geometria, a partir da API de malhas do IBGE (IBGE, 2026), e versão simplificada da malha para o mapa. Caminho estudado em 27/12/2026 na documentação da versão 4:
   - **Contornos:** `GET /api/v4/malhas/estados/23?intrarregiao=municipio&qualidade=intermediaria&formato=application/vnd.geo+json` devolve, num só arquivo GeoJSON, os municípios do Ceará identificados pelo código do IBGE. Sem o parâmetro `formato` (ou o cabeçalho `Accept`), a resposta vem em SVG.
   - **Nomes:** a API de malhas não traz os nomes; eles vêm da API de Localidades (`GET /api/v1/localidades/estados/23/municipios`), unidos aos contornos pelo código do IBGE.
   - **Qualidade:** as malhas são simplificadas para visualização, em três níveis (`minima`, `intermediaria`, `maxima`); a `intermediaria` atende ao mapa de metas. Se algum uso exigir precisão de localização, devem-se usar os arquivos SHP originais do IBGE.
   - **Atualização:** as malhas são revistas anualmente; a carga registra a data de obtenção e é repetida no início de cada pesquisa nova, se houver versão mais recente.
6. Auditoria das ações administrativas.
7. Testes automatizados de toda a matriz de permissões (seção 5.6).

Critérios de aceite:

- [ ] Só se entra por convite; a tentativa de cadastro direto é recusada.
- [ ] A solicitação de perfil de pesquisador funciona nos modos automático e manual.
- [ ] Uma pesquisa com Caucaia (100), Brejo Santo (50) e Maranguape (20) exibe meta total de 170.
- [ ] Um membro de uma pesquisa não acessa outra (teste automatizado e manual).
- [ ] A verificação automatizada de acessibilidade (axe) não aponta violações graves.

**Validação pelo solicitante**: aprovar as telas quanto à identidade visual, em celular e em computador, e criar uma pesquisa de teste.

#### Fase 2 — Construtor de formulários

Entregas:

1. Esquema do formulário (JSON) e sua validação em TypeScript e em Python.
2. Construtor gráfico: adicionar, editar, duplicar e reordenar perguntas (com o mouse e com o teclado); seções.
3. Visão planilha do dicionário de variáveis.
4. Editor de condições e motor de avaliação nas duas linguagens, com os casos de teste compartilhados.
5. Pré-visualização em moldura de celular, percorrendo os saltos.
6. Importação de Markdown com relatório de erros por linha; exportação em Markdown canônico e em PDF.
7. Versões: publicação, novo rascunho e histórico.

Critérios de aceite:

- [ ] O exemplo da seção 6.2.4 é importado sem erros, editado e exportado; reimportar o arquivo exportado produz um formulário idêntico (teste de ida e volta).
- [ ] Uma bateria de pelo menos 50 casos de condição produz resultados idênticos em TypeScript e em Python.
- [ ] Na pré-visualização, responder "Não" em `q10` salta `q11`, que recebe "Não se aplica".
- [ ] O PDF do questionário é legível quando impresso em A4.
- [ ] Publicar a versão 2 não altera a versão 1.

**Validação pelo solicitante**: escrever um formulário próprio em Markdown, importá-lo e ajustá-lo no construtor.

#### Fase 3 — Coleta offline e sincronização

Entregas:

1. Aplicativo de Coleta em `/coleta`, com instalação guiada para Android e iOS, habilitação do aparelho e bloqueio por biometria ou PIN.
2. Download da pesquisa; preenchimento com salvamento automático; mídias com compressão e limites; localização; comentário.
3. Fila de envio e sincronização idempotente; envio de mídias por URL assinada; avisos; painel de pendências.
4. Retificação com motivo e histórico de revisões.
5. Relatório de campo digitado ou anexado (PDF, DOCX, TXT).
6. Limite de pendências e verificação de espaço; expurgo após o encerramento da pesquisa.
7. **Cópia de segurança manual** (D20, seção 6.3.8): botão **Salvar cópia de segurança**, arquivos cifrados com a chave da pesquisa e importação pela interface web. Cobre também o aparelho que não consegue sincronizar antes de ser devolvido ou trocado.
8. Revogação de aparelhos.
9. Testes ponta a ponta com a rede desligada (Playwright) e roteiro manual em aparelhos reais.
10. Cifra dos dados locais com chave protegida pelo PIN e pela biometria (D22) e gravação durável (D23).
11. Aviso sem internet completo (D21), com a contagem de formulários pendentes.

Critérios de aceite:

- [ ] Em modo avião, coletar 20 formulários com fotos, fechar o aplicativo, reiniciar o aparelho e reabri-lo: os 20 estão presentes.
- [ ] Ao religar a rede, o aviso aparece e os 20 formulários são sincronizados sem duplicatas, mesmo com a conexão interrompida no meio do envio.
- [ ] Arquivos acima dos limites são recusados com mensagem clara.
- [ ] A retificação exibe data, hora, autor e motivo; a revisão anterior é preservada.
- [ ] Um aparelho revogado não sincroniza.
- [ ] Uma cópia de segurança salva em modo avião e importada pela web recupera todos os formulários, sem duplicatas; o arquivo não pode ser aberto sem o servidor.
- [ ] Os formulários gravados no IndexedDB não são legíveis sem o desbloqueio do aplicativo.
- [ ] Coleta iniciada fora do período é recusada; formulário coletado dentro do período é aceito até 7 dias depois do fim (P9).
- [ ] O roteiro de dispositivos é aprovado em Android e em iOS.

**Validação pelo solicitante**: uma saída de campo simulada, com o aparelho em modo avião, seguida da sincronização.

#### Fase 4 — Monitoramento

Entregas: mapa com Leaflet e OpenStreetMap, respeitando a atribuição e a política de uso dos servidores de mapas; pontos agrupados; coloração dos municípios pelo percentual da meta; indicadores geral, por município e por coletor; evolução diária; sinalizações de qualidade; verificação espacial no banco (ponto em polígono com PostGIS); atualização periódica.

Critérios de aceite:

- [ ] Com 170 envios sintéticos, os percentuais geral e por município coincidem com um cálculo independente.
- [ ] Um ponto posto deliberadamente fora do município declarado é sinalizado.
- [ ] Um novo envio aparece no painel em até 30 segundos.
- [ ] O mapa com 500 pontos permanece fluido em um celular intermediário.

**Validação pelo solicitante**: acompanhar, no computador, uma coleta feita por outra pessoa no celular.

#### Fase 5 — Análise, pseudonimização, exportação e relatórios

Entregas: montagem do conjunto de dados (revisão mais recente, rótulos, valores ausentes); seleção de variáveis e filtros; estatística descritiva; associação e testes (seção 6.5.2); gráficos; "Ver script"; pseudonimização por HMAC, remoção e generalização; exportação em CSV, TSV e XLSX com dicionário; relatório em PDF; auditoria das exportações identificadas.

Critérios de aceite:

- [ ] Os resultados de todas as técnicas coincidem, com tolerância de 10⁻⁶, com uma execução independente em Python ou em R sobre o CSV exportado.
- [ ] O script baixado reproduz o resultado fora da plataforma.
- [ ] Nenhuma variável marcada como sensível aparece em claro nas exportações pseudonimizadas (teste automatizado).
- [ ] O mesmo CPF gera o mesmo código dentro de uma pesquisa e códigos diferentes em pesquisas diferentes.
- [ ] O CSV abre corretamente no Excel em português (acentos e separador), no pandas e no R.
- [ ] Um pesquisador membro não consegue fazer exportação identificada.

**Validação pelo solicitante**: conferir as análises do conjunto sintético com uma ferramenta estatística de sua preferência.

#### Fase 6 — Endurecimento, pesquisa demonstrativa e piloto

Entregas:

1. Revisão de segurança pelo nível 1 do ASVS e correções; cabeçalhos de segurança e CSP.
2. Exportação semanal cifrada do banco e tarefa diária que mantém o projeto ativo, ambas no GitHub Actions. A conexão usa o *pooler* do Supabase em modo sessão, que aceita IPv4.
3. Medições de desempenho (seção 8.4) e de acessibilidade; testes na matriz de aparelhos (seção 9.4).
4. Pesquisa demonstrativa carregada (Apêndice B).
5. Manuais curtos para administrador, coordenador e coletor; o do coletor em uma página ilustrada.
6. Piloto com a equipe (até 10 pessoas), aplicação da Escala de Usabilidade do Sistema e relatório do piloto com a lista de ajustes.
7. Opcional: cifragem dos dados locais com a extensão PRF do WebAuthn (seção 6.3.6).

Critérios de aceite:

- [ ] Nenhum requisito aplicável do nível 1 do ASVS fica pendente sem justificativa.
- [ ] As metas da seção 8.4 são atingidas, ou cada desvio é justificado.
- [ ] A restauração do backup foi testada em um projeto vazio.
- [ ] A pesquisa demonstrativa foi executada de ponta a ponta: criação, formulário, coleta offline, monitoramento, análise e exportação.
- [ ] O relatório do piloto foi entregue.

**Validação pelo solicitante**: conduzir o piloto com a equipe.

### 9.4 Matriz de aparelhos e navegadores

| Uso | Mínimo para os testes | Recomendado |
|---|---|---|
| Coleta (Android) | 1 celular intermediário com Android 10 ou superior e Chrome atual | Mais 1 tablet Android |
| Coleta (iOS) | 1 iPhone com iOS 17 ou superior | Mais 1 iPad com iPadOS 17 ou superior |
| Ferramentas web | Chrome, Edge, Firefox e Safari atuais em computador | Mais 1 tablet para o monitoramento |

### 9.5 Estratégia de testes

| Nível | Ferramenta | Abrangência |
|---|---|---|
| Unidade | pytest; Vitest | Domínio, permissões, condições, estatística; banco local e fila de sincronização |
| Contrato | Casos JSON compartilhados | Mesma resposta das implementações em TypeScript e em Python para condições e validações |
| Integração | pytest com Supabase local | API e banco, executados na integração contínua |
| Ponta a ponta | Playwright | Fluxos principais em emulação de celular, inclusive sem rede |
| Permissões | pytest parametrizado | Toda a matriz da seção 5.6, para cada rota |
| Estatística | Valores de referência | Comparação com cálculos independentes e com dados sintéticos de relação conhecida |
| Manual | Roteiros em `docs/testes/` | Aparelhos reais, instalação, GPS, câmera, biometria |

---

## 10. Riscos

| # | Risco | Prob. | Impacto | Mitigação | Contingência |
|---|---|:---:|:---:|---|---|
| R1 | A coleta offline no iOS não ser confiável (dados apagados, câmera, GPS ou biometria com falhas) | Média | Alto | Instalação obrigatória na tela inicial; prova de conceito na Fase 0; alertas de pendências; aviso sem internet; cópia de segurança cifrada | Empacotar a mesma interface com Capacitor e SQLite cifrado e distribuir por TestFlight (ADR 0005), ou restringir o piloto ao Android |
| R2 | Vercel Services instável ou indisponível no plano Hobby (funcionando desde 27/12/2026) | Baixa | Médio | Prova de conceito na Fase 0 | Dois projetos Vercel (interface e API) com CORS restrito ao domínio da interface |
| R3 | Partida a frio lenta da API Python | Média | Médio | Bibliotecas científicas carregadas só nas rotas de análise | Separar a análise em outro serviço Python |
| R4 | Esgotar os limites gratuitos do Supabase (arquivos, pausa por inatividade) | Média | Alto | Compressão de fotos, vídeo restrito, cota visível, tarefa diária de atividade | Plano Pro do Supabase (US$ 25/mês) |
| R5 | Perda de dados no aparelho (limpeza pelo usuário, remoção do ícone no iOS, troca de aparelho) | Média | Alto | Sincronização frequente; aviso sem internet (D21); gravação durável (D23); aviso antes de expurgos | Cópia de segurança cifrada (D20), importada pela web |
| R6 | Divergência da lógica condicional entre TypeScript e Python | Baixa | Alto | Casos de teste compartilhados | Validação no servidor como referência; rejeição explicada ao coletor |
| R7 | Inserção de dados pessoais reais no protótipo | Média | Alto | Premissa P2; aviso "ambiente de demonstração" na interface | Exclusão dos dados e da chave de pseudonimização |
| R8 | Mudança de limites ou termos das plataformas | Média | Médio | Conferência na Fase 0 e antes do piloto | Hospedagem institucional |
| R9 | GPS impreciso ou sem sinal em área rural | Alta | Baixo | Precisão registrada; município declarado pelo coletor | Sinalização no monitoramento |
| R10 | Rede móvel lenta para enviar mídias | Alta | Médio | Compressão; envio retomável; confirmação antes de enviar mídias | Sincronizar em Wi-Fi ao retornar |
| R11 | Perda da chave de pseudonimização | Baixa | Médio | Cópia da chave guardada separadamente do backup do banco | Nova chave: registros novos deixam de se ligar aos antigos, sem perda de dados |
| R12 | Crescimento do escopo | Alta | Médio | Lista explícita do que está fora do escopo (seção 2.4) | Novos pedidos entram no acúmulo de tarefas para depois da v1 |

---

## 11. Pré-requisitos e responsabilidades

### 11.1 A cargo do solicitante

1. **Revisar** as premissas P1 a P12 e as decisões em aberto da seção 11.3.
2. **Autorizar** a criação do repositório privado e dos projetos na Vercel e no Supabase (cada criação é confirmada antes de ser feita).
3. **Importar o repositório na Vercel** uma única vez, pelo painel; a partir daí, cada envio de código é publicado automaticamente.
4. **Cadastrar os segredos** (chave de serviço do Supabase, endereço do banco, chave de pseudonimização) nas variáveis de ambiente da Vercel e do GitHub. Os segredos não devem transitar pela conversa.
5. **Fornecer** o logotipo em arquivo original e confirmar o uso do nome e da identidade do CCTERRA.
6. **Indicar** os e-mails dos administradores iniciais e da equipe do piloto.
7. **Disponibilizar** pelo menos um Android e um iPhone ou iPad para os testes.
8. **Validar** cada fase na prévia antes da publicação em produção.

### 11.2 A cargo do executor

Código, testes, documentação, integração contínua, migrações e publicação das prévias. O executor pede confirmação explícita antes de: criar repositórios ou projetos; aplicar migrações no ambiente de demonstração; publicar em produção; e qualquer ação que gere custo.

### 11.3 Decisões tomadas na revisão (27/12/2026)

As decisões em aberto E1 a E7 da versão 0.1 foram respondidas pelo solicitante e estão registradas como D10 a D16 na seção 2.2. A nota sobre E1 chegou incompleta ("Apagar o Portuno API e b"); adotou-se a opção (b) sem apagar nenhum projeto, porque a exclusão é definitiva e não foi confirmada. Em seguida, o coordenador informou ter apagado os projetos dispensáveis; o executor não apagou nenhum.

Ainda em 27/12/2026, depois de comparar a PWA com Electron e com aplicativos nativos (ADR 0005), o solicitante decidiu manter a coleta na web e torná-la o mais segura possível, com cópia de segurança manual e aviso sem internet. As decisões estão registradas como D19 a D24 (seção 2.2) e detalhadas na seção 6.3.8.

---

## 12. Matriz de rastreabilidade

| Requisito | Onde é atendido | Fase |
|---|---|:---:|
| a.i Administrador cadastra usuários e atribui perfis | 6.1; 5.6 | 1 |
| a.ii Pesquisa com nome, responsáveis, equipe, período e localidades | 6.1; 5.5 | 1 |
| a.iii Inserção, alteração e remoção dos dados da pesquisa | 6.1; P8 | 1 |
| a.iv Membro de campo atua por inserção; solicitação de perfil de pesquisador | 6.1; 5.6; D4 | 1 |
| a.v Criador é coordenador e insere pesquisadores e equipe | 6.1; 5.6 | 1 |
| a.vi Aceite automático ou manual do perfil de pesquisador | 6.1 | 1 |
| a.vii Mapa, coletor e percentuais geral e por município | 6.4 | 4 |
| b, c Coleta em campo e armazenamento | 6.3; 5.1; 5.5 | 3 |
| d Análise estatística por script simples | 6.5; 6.5.6; D2 | 5 |
| e Visualização em gráficos | 6.5.3 | 5 |
| f Relatórios e exportação | 6.5.5 | 5 |
| g Construtor com escalas, valores e variáveis automáticas editáveis; base em planilha | 6.2.1; 6.2.2 | 2 |
| h Perguntas condicionadas e "não se aplica" | 6.2.3 | 2 |
| Dados quantitativos e qualitativos; imagem 10 MB, vídeo 20 MB, áudio 10 MB | 6.2.1; 6.3.2 | 2 e 3 |
| Retificação com indicação, data e hora | 6.3.5 | 3 |
| Validação do aparelho e biometria | 6.3.6 | 0 e 3 |
| Armazenamento local de até 100 formulários | 6.3.2 | 3 |
| Envio automático, com aviso ao usuário | 6.3.4 | 3 |
| Cópia local até o encerramento | 6.3.2 | 3 |
| Geolocalização | 6.3.3 | 3 |
| Comentário no formulário e relatório de campo em PDF, DOCX ou TXT | 6.3.3; 6.3.1 | 3 |
| Estatística descritiva e filtragem de variáveis | 6.5.1 | 5 |
| Correlação e outras técnicas | 6.5.2 | 5 |
| Exportação em CSV, TSV e XLSX | 6.5.5 | 5 |
| Anonimização de nome, CPF etc. por hash | 6.5.4 | 5 |
| Somente a Coleta funciona offline; o restante é web | 5.1 | 0 a 5 |
| Código no GitHub e publicação na Vercel | 5.4; 9.1 | 0 |
| Python e Next.js | 5.2 | 0 |
| Foco no Ceará e seus municípios | 6.1; 6.4; Fase 1, entrega 5 | 1 e 4 |
| Identidade visual do site do CCTERRA | 7 | 1 |
| Segurança, facilidade de uso, responsividade, desempenho e simplicidade | 8.1 a 8.5 | Todas; verificação na 6 |
| Equipe de 10 pessoas e até 500 formulários | 2.1; 5.3; 8.4 | 6 |
| Pesquisa demonstrativa | Apêndice B | 6 |
| Importação de Markdown; exportação em Markdown e PDF | 6.2.4; 6.2.5 | 2 |
| Base em ferramentas similares do mercado | 4 | — |

---

## 13. Como submeter este plano para execução

1. **Revise o documento.** Correções podem ser feitas diretamente no arquivo, nas tabelas de premissas (2.3) e de decisões em aberto (11.3), ou anotadas na lista abaixo.
2. **Preencha a lista de autorização** e envie o arquivo de volta.
3. **Peça a execução fase por fase**, por exemplo: *"Execute a Fase 0 do plano anexo."* Ao final de cada fase, o executor entrega o endereço da prévia, o resultado dos critérios de aceite e as pendências encontradas; a fase seguinte começa depois da sua validação.
4. **No Claude Code**: coloque este arquivo em `docs/plano-desenvolvimento.md` no repositório e peça *"Execute a Fase N de docs/plano-desenvolvimento.md"*. O plano passa a acompanhar o código, e cada alteração dele fica registrada no histórico do Git.

```text
LISTA DE AUTORIZAÇÃO (marque com x)

[ X] Premissas P1 a P12 aprovadas (ou corrigidas no próprio documento)
[ X] Decisões E1 a E7: registradas como D10 a D16 (seção 2.2)
[ X] Autorizo criar o repositório privado: wwagner33/trabalho-de-campo
[ X] Autorizo criar os projetos no Supabase (região São Paulo)
[ X] Autorizo criar o projeto na Vercel (região gru1)
[ X] Administradores iniciais (e-mails): wwagner@virtual.ufc.br
[ X] Aparelhos de teste: Android 3  iPhone/iPad ____________
[ X] Observações: ______________________________________________________
```

---

## Apêndice A — Glossário

| Termo | Significado neste plano |
|---|---|
| PWA (*progressive web app*) | Aplicação web que pode ser instalada na tela inicial e funcionar sem rede |
| *Service worker* | Programa do navegador que guarda os arquivos da aplicação e permite abri-la offline |
| IndexedDB | Banco de dados local do navegador, onde ficam formulários e mídias ainda não enviados |
| Sincronização idempotente | Envio que pode ser repetido sem gerar registros duplicados |
| URL assinada | Endereço temporário que autoriza o envio ou a leitura de um único arquivo |
| HMAC | Código derivado de um dado e de uma chave secreta; sem a chave, não é possível recalcular o código |
| Pseudonimização | Substituição de identificadores por códigos que só podem ser religados à pessoa com informação mantida em separado |
| RLS (*row level security*) | Regras do banco que limitam quais linhas cada usuário pode ler ou alterar |
| Partida a frio | Tempo extra da primeira requisição depois de um período sem uso de uma função sem servidor |
| WebAuthn | Padrão web de autenticação por chaves de acesso, biometria ou chave de segurança |
| PostGIS | Extensão geográfica do PostgreSQL, usada aqui para testar se um ponto está dentro de um município |
| Prévia (*preview deployment*) | Publicação temporária gerada pela Vercel para cada proposta de alteração do código |

## Apêndice B — Pesquisa demonstrativa

| Item | Definição proposta |
|---|---|
| Nome | Pesquisa Demonstrativa — Situação Fundiária de Imóveis Rurais (dados fictícios) |
| Período | 30 dias, a partir do início do piloto |
| Municípios e metas | Caucaia (100), Brejo Santo (50) e Maranguape (20); meta total de 170 formulários, como no exemplo da especificação |
| Equipe | 1 administrador, 1 coordenador, 2 pesquisadores e 6 membros de campo (10 pessoas) |
| Dados | Respostas fictícias digitadas pela equipe em campo simulado, mais um gerador de 500 envios sintéticos com relações conhecidas entre variáveis, usado nos testes de carga e na conferência das análises |

Estrutura do formulário (cerca de 25 perguntas, cobrindo todos os tipos da seção 6.2.1):

| Seção | Conteúdo | Tipos exercitados |
|---|---|---|
| Identificação | Nome e CPF (sensíveis, `hash`); idade; número de moradores | Texto curto, inteiro |
| Imóvel | Área em hectares; tempo de ocupação; título de domínio, com o salto `q10` → `q11`/`q12` do exemplo; data da última visita de órgão público | Decimal, inteiro, escolha única, condição, data |
| Produção e serviços | Produção (múltipla escolha); acesso a água e energia | Múltipla e única escolha |
| Avaliação | Quatro itens Likert de 5 pontos sobre o atendimento, para testar o alfa de Cronbach | Escala |
| Registro | Foto da frente do imóvel; áudio opcional do depoimento; vídeo opcional (com cota); observações do entrevistador | Imagem, áudio, vídeo, texto longo, nota |

## Apêndice C — Rotas principais da API

Todas sob `/api/v1`, com autenticação por token, exceto as indicadas.

| Método e rota | Finalidade |
|---|---|
| `GET /saude` | Verificação de funcionamento (sem autenticação) |
| `POST /convites`; `POST /acesso/consultar`; `POST /acesso/definir-senha` | Convidar; conferir o link e definir a senha (estas duas dispensam autenticação; o código vai no corpo, para não ficar nos registros de acesso) |
| `GET /eu`; `POST /eu/solicitacao-perfil` | Dados do usuário; pedir perfil de pesquisador |
| `GET, PATCH /admin/usuarios`, `/admin/solicitacoes`, `/admin/configuracao` | Administração |
| `GET /municipios` | Lista dos 184 municípios do Ceará |
| `GET, POST /pesquisas`; `GET, PATCH /pesquisas/{id}` | Listar, criar, ver e editar pesquisas |
| `PUT /pesquisas/{id}/municipios`; `POST, PATCH, DELETE /pesquisas/{id}/membros`; `POST /pesquisas/{id}/situacao` | Localidades, metas, equipe e situação |
| `GET, PUT /pesquisas/{id}/formulario`; `POST /pesquisas/{id}/formulario/publicar` | Rascunho (com número de revisão) e publicação do formulário |
| `GET /pesquisas/{id}/formulario/versoes/{n}` | Versão publicada, imutável |
| `POST /formularios/importar`; `GET /pesquisas/{id}/formulario/exportar?formato=md\|pdf[&versao=n]` | Markdown e PDF, do rascunho ou de uma versão |
| `POST, GET /coleta/dispositivos`; `DELETE /coleta/dispositivos/{id}[?apagar=true]`; `GET /admin/usuarios/{id}/dispositivos` | Habilitar, listar e revogar aparelhos |
| `POST /coleta/aparelho/situacao` | O aparelho confere se foi revogado (sem sessão; identificador e segredo no corpo) |
| `POST /coleta/aparelho/pendencias` | O aparelho informa quantos formulários e relatórios de cada pesquisa ainda esperam envio |
| `GET /coleta/pesquisas` | Pacote das pesquisas a baixar para uso offline |
| `POST /coleta/sincronizar` | Lote de formulários, revisões e relatórios de campo (idempotente) |
| `POST /coleta/midias/{id}/autorizar`; `POST /coleta/midias/{id}/confirmar` | URL assinada e confirmação do envio de mídia |
| `GET /pesquisas/{id}/relatorios-campo` | Relatórios de campo recebidos (o envio segue com a sincronização) |
| `GET /pesquisas/{id}/envios`; `GET /pesquisas/{id}/envios/{envio}[?revisao=n]`; `POST /pesquisas/{id}/envios/{envio}/revisoes` | Formulários recebidos, histórico e retificação na web |
| `GET /pesquisas/{id}/midias/{midia}` | Link temporário para abrir uma foto, um áudio, um vídeo ou um anexo |
| `POST /pesquisas/{id}/copias`; `POST /pesquisas/{id}/copias/{copia}/importar` | Enviar e importar a cópia de segurança |
| `PUT /pesquisas/{id}/ajustes` | Ajustes da coleta (limite de pendências, lembrete da cópia, cota de vídeo) |
| `GET /pesquisas/{id}/monitoramento[?municipio=c]`; `GET /pesquisas/{id}/monitoramento/pontos[?municipio=c]` | Indicadores (geral, por município, por pessoa, evolução diária e sinais de qualidade); pontos em GeoJSON |
| `GET /pesquisas/{id}/analise` | O que a tela de análise precisa: variáveis já tratadas, técnicas, gráficos, filtros possíveis e códigos de ausentes |
| `POST /pesquisas/{id}/analises`; `POST /pesquisas/{id}/analises/script` | Executar análise; gerar o script correspondente (o pedido vai no corpo; nada fica guardado, D52) |
| `POST /pesquisas/{id}/graficos` | Gerar gráfico (SVG ou PNG), com a tabela de dados |
| `POST /pesquisas/{id}/exportacoes`; `POST /pesquisas/{id}/relatorios` | Exportar dados; gerar relatório em PDF, refazendo cada item no servidor |
| `PUT /pesquisas/{id}/ausentes` | Códigos de valores ausentes da pesquisa (coordenação) |

---

## Referências

Para documentação técnica online sem data de publicação, adota-se o ano de acesso; todos os endereços foram acessados em 26 dez. 2026. As restrições de plataforma da seção 5.3 refletem os documentos nessa data e devem ser conferidas novamente na Fase 0.

AANENSEN, D. M. et al. EpiCollect: linking smartphones to web applications for epidemiology, ecology and community data collection. **PLoS ONE**, v. 4, n. 9, e6968, 2009. DOI: 10.1371/journal.pone.0006968.

ANDROID DEVELOPERS. **Android developer verification**. Google, 2026. Disponível em: <https://developer.android.com/developer-verification/guides>.

APPLE. **Enrollment**. Apple Developer, 2026. Disponível em: <https://developer.apple.com/support/enrollment/>.

BRASIL. Lei nº 13.709, de 14 de agosto de 2018. Lei Geral de Proteção de Dados Pessoais (LGPD). **Diário Oficial da União**: Brasília, DF, 15 ago. 2018. Disponível em: <https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm>.

BROOKE, J. SUS: a "quick and dirty" usability scale. In: JORDAN, P. W. et al. (ed.). **Usability evaluation in industry**. London: Taylor & Francis, 1996. p. 189-194.

CAN I USE. **Background Sync API**. 2026. Disponível em: <https://caniuse.com/background-sync>.

CAPACITOR COMMUNITY. **@capacitor-community/sqlite**. GitHub, 2026. Disponível em: <https://github.com/capacitor-community/sqlite>.

CONSELHO NACIONAL DE SAÚDE (Brasil). Resolução nº 466, de 12 de dezembro de 2012. **Diário Oficial da União**: Brasília, DF, 13 jun. 2013.

CONSELHO NACIONAL DE SAÚDE (Brasil). Resolução nº 510, de 7 de abril de 2016. **Diário Oficial da União**: Brasília, DF, 24 maio 2016.

DELITZ, V. **Passkeys & WebAuthn PRF for end-to-end encryption (2026)**. Corbado, 16 abr. 2025. Atualizado em 16 dez. 2026. Disponível em: <https://www.corbado.com/blog/passkeys-prf-webauthn>.

DOBILITY. **12 innovations in mobile data collection technology for fieldwork**. SurveyCTO, 2026. Disponível em: <https://editor.surveycto.com/?p=31796>.

ELECTRON. **What is Electron?** OpenJS Foundation, 2026. Disponível em: <https://electronjs.org/docs/>.

EPICOLLECT5. **Epicollect5 user guide**. Oxford: Centre for Genomic Pathogen Surveillance, 2026. Disponível em: <https://docs.epicollect.net/>.

ESRI. **ArcGIS Survey123: general FAQ**. 2026a. Disponível em: <https://doc.arcgis.com/en/survey123/faq/faqgeneral.htm>.

ESRI. **XLSForm essentials**. 2026b. Disponível em: <https://doc.esri.com/en/arcgis-survey123/latest/create/main/xlsformessentials.html>.

GOOGLE. **Web Vitals**. web.dev, 2026a. Disponível em: <https://web.dev/articles/vitals>.

GOOGLE. **Network throttling and CPU throttling** (Lighthouse, `docs/throttling.md`). GitHub, 2026b. Disponível em: <https://github.com/GoogleChrome/lighthouse/blob/main/docs/throttling.md>.

HARRIS, P. A. et al. Research electronic data capture (REDCap): a metadata-driven methodology and workflow process for providing translational research informatics support. **Journal of Biomedical Informatics**, v. 42, n. 2, p. 377-381, 2009. DOI: 10.1016/j.jbi.2008.08.010.

HELVESTON, J. P. **Introducing {surveydown}**: a markdown-based framework for generating surveys with Quarto and shiny. 10 ago. 2024. Disponível em: <https://jhelvy.github.io/jhelvy_quarto/blog/2024-08-10-introducing-surveydown/index.html>.

IBGE. **API de malhas geográficas**: versão 4. Rio de Janeiro: IBGE, 2026. Disponível em: <https://servicodados.ibge.gov.br/api/docs/malhas?versao=4>.

IBGE. **API de localidades**: versão 1. Rio de Janeiro: IBGE, 2026. Disponível em: <https://servicodados.ibge.gov.br/api/docs/localidades>.

KOBOTOOLBOX. **Welcome to KoboToolbox support**. 2026a. Disponível em: <https://support.kobotoolbox.org/welcome.html>.

KOBOTOOLBOX. **Collecting data using web forms**. 2026b. Disponível em: <https://support.kobotoolbox.org/data_through_webforms.html>.

LEPAGE, P. **Storage for the web**. web.dev, atualizado em 23 set. 2024. Disponível em: <https://web.dev/articles/storage-for-the-web>.

MACFARLANE, J. **Pandoc user's guide**. 2026. Disponível em: <https://pandoc.org/MANUAL.html>.

MDN. **Storage quotas and eviction criteria**. Mozilla, 2026. Disponível em: <https://developer.mozilla.org/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria>.

ODK. **Getting started with ODK**. 2026a. Disponível em: <https://docs.getodk.org/getting-started/>.

ODK. **XLSForm**. 2026b. Disponível em: <https://docs.getodk.org/xlsform/>.

ODK. **Managing forms in Collect**. 2026c. Disponível em: <https://docs.getodk.org/collect-forms/>.

ODK. **ODK Web Forms**. GitHub, 2026d. Disponível em: <https://github.com/getodk/web-forms>.

OWASP. **Application Security Verification Standard 5.0**. 2025. Disponível em: <https://owasp.org/www-project-application-security-verification-standard/>.

PROJETO CIENTISTA CHEFE TERRA. **Cientista Chefe Terra**: site oficial. Fortaleza, 2026. Disponível em: <https://ccterra-site.vercel.app/>.

STEINBERG, M. D.; SCHINDLER, S.; KLAN, F. Software solutions for form-based, mobile data collection: a comparative evaluation. In: WORKSHOP ON BIG (AND SMALL) DATA IN SCIENCE AND HUMANITIES, 2019. **Lecture Notes in Informatics (LNI)**. Bonn: Gesellschaft für Informatik, 2019. Disponível em: <https://elib.dlr.de/127978/1/paper_dataCollectionTools.pdf>.

SUPABASE. **Pricing**. 2026a. Disponível em: <https://supabase.com/pricing>.

SUPABASE. **Database backups**. 2026b. Disponível em: <https://supabase.com/docs/guides/platform/backups>.

SUPABASE. **Send emails with custom SMTP**. 2026c. Disponível em: <https://supabase.com/docs/guides/auth/auth-smtp>.

SUPABASE. **Resumable uploads**. 2026d. Disponível em: <https://supabase.com/docs/guides/storage/uploads/resumable-uploads>.

SURVEY-MD. **survey-md**. npm, 2026. Disponível em: <https://npmjs.com/package/survey-md>.

VERCEL. **Vercel Functions limits**. Atualizado em 11 dez. 2026. 2026a. Disponível em: <https://vercel.com/docs/functions/limitations>.

VERCEL. **Using the Python runtime with Vercel Functions**. Atualizado em 12 ago. 2026. 2026b. Disponível em: <https://vercel.com/docs/functions/runtimes/python>.

VERCEL. **Services**. 2026c. Disponível em: <https://vercel.com/docs/services>.

VERCEL. **Fair use guidelines**. 2026d. Disponível em: <https://vercel.com/docs/limits/fair-use-guidelines>.

VERCEL. **Terms of service**. 2026e. Disponível em: <https://vercel.com/terms>.

VERCEL. **Vercel Services**: run full stack on Vercel. 30 jun. 2026. 2026f. Disponível em: <https://vercel.com/blog/vercel-services-run-full-stack-on-vercel>.

VERCEL. **How to build a Progressive Web Application (PWA) with Next.js**. Next.js Docs, atualizado em 23 nov. 2026. 2026g. Disponível em: <https://nextjs.org/docs/app/guides/progressive-web-apps>.

W3C. **Web Content Accessibility Guidelines (WCAG) 2.2**. W3C Recommendation, 5 out. 2023. Disponível em: <https://www.w3.org/TR/WCAG22/>.

WEBKIT. **Updates to storage policy**. WebKit Blog, 2023. Disponível em: <https://webkit.org/?p=14403>.
