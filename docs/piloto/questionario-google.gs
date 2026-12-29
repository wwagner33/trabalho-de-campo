/**
 * Questionário do teste da Plataforma Trabalho de Campo com os bolsistas (Google Forms).
 *
 * Cria, na conta Google de quem o executa, um formulário com: apresentação e termo de consentimento,
 * perfil do participante, uma seção por tarefa (com desvio para quem não fez a tarefa), a Escala de
 * Usabilidade do Sistema e perguntas abertas. As respostas vão para uma planilha nova, que pode ser
 * baixada em CSV ou XLSX.
 *
 * Como usar (docs/piloto/README.md, "Questionário no Google Forms"):
 *   1. Em https://script.google.com, crie um projeto novo e cole este arquivo no lugar do código de exemplo.
 *   2. Preencha CONFIG.contato (e ajuste o resto de CONFIG, se quiser).
 *   3. Escolha a função criarQuestionario, clique em Executar e autorize o acesso ao Forms e às Planilhas.
 *   4. O registro de execução mostra os links do formulário e da planilha. Revise o formulário e publique-o.
 *
 * Organização: as tarefas são dados (TAREFAS); uma única função monta a seção de cada tarefa sempre na
 * mesma ordem (Método-modelo), e as perguntas próprias de cada tarefa entram num ponto fixo da seção.
 *
 * Referências: SUS (BROOKE, 1996), na versão brasileira de Lourenço, Carmona e Lopes (2022);
 * pergunta única de facilidade depois de cada tarefa, em 7 pontos (SAURO; DUMAS, 2009).
 */

const CONFIG = {
  titulo: 'Teste da Plataforma Trabalho de Campo — bolsistas',
  projeto: 'Projeto Cientista Chefe Terra (IDACE, UFC e FUNCAP)',
  coordenacao: 'Prof. Me. Wellington Wagner Ferreira Sarmento',
  contato: '', // e-mail ou telefone para dúvidas sobre o teste (obrigatório)
  duracao: 'cerca de uma hora',
  guardaDias: 180, // prazo de guarda das respostas depois do fim do teste
  registroDeUso: false, // true se, durante o teste, a plataforma também registrar o uso (modo de teste)
};

const PAPEIS = ['Equipe de campo', 'Coordenação', 'Pesquisa', 'Administração'];

const TAREFAS = [
  {
    titulo: 'Cadastro e primeira entrada',
    quem: 'Todas as pessoas.',
    pedido: 'Abra o link de convite que você recebeu, crie a sua senha e entre na plataforma.',
    termina: 'Aparece a tela "Minhas pesquisas".',
    extras: [],
  },
  {
    titulo: 'Convites e equipe',
    quem: 'Administração e coordenação.',
    pedido: 'Convide uma pessoa nova para a plataforma e inclua essa pessoa na equipe de uma pesquisa.',
    termina: 'O link de acesso foi gerado e a pessoa aparece na equipe da pesquisa.',
    extras: [],
  },
  {
    titulo: 'Formulário com internet',
    quem: 'Equipe de campo (e quem mais tiver um celular para o teste).',
    pedido:
      'No celular, abra o aplicativo de coleta, deixe-o pronto para coletar e aplique um questionário ' +
      'com a internet ligada. Invente as respostas.',
    termina: 'Aparece "Formulário guardado" e, na tela de início, "Tudo enviado.".',
    extras: [],
  },
  {
    titulo: 'Formulário sem internet',
    quem: 'Equipe de campo (e quem mais tiver um celular para o teste).',
    pedido:
      'Ponha o celular em modo avião e aplique três questionários. Depois, desligue o modo avião e ' +
      'envie o que ficou guardado no celular.',
    termina: 'Os três aparecem como "esperando envio" e, depois do envio, aparece "Tudo enviado.".',
    extras: [
      {
        tipo: 'escolha',
        titulo: 'Algum formulário se perdeu ou apareceu repetido?',
        opcoes: ['Não', 'Sim', 'Não sei'],
      },
    ],
  },
  {
    titulo: 'Análises',
    quem: 'Pesquisa e coordenação.',
    pedido:
      'Na pesquisa do teste, veja como as famílias se distribuem pela escolaridade e descubra se a ' +
      'renda muda com a escolaridade.',
    termina: 'As duas análises aparecem na tela.',
    extras: [
      {
        tipo: 'escolha',
        titulo: 'Os gráficos e as tabelas ficaram fáceis de entender?',
        opcoes: ['Sim', 'Em parte', 'Não'],
      },
    ],
  },
  {
    titulo: 'PDF do formulário',
    quem: 'Coordenação e pesquisa.',
    pedido: 'Baixe o formulário da pesquisa em PDF, pronto para imprimir, e abra o arquivo.',
    termina: 'O PDF abriu.',
    extras: [
      {
        tipo: 'escolha',
        titulo: 'O PDF ficou legível e pronto para imprimir?',
        opcoes: ['Sim', 'Em parte', 'Não'],
      },
      {
        tipo: 'escolha',
        titulo: 'Você imprimiu o PDF?',
        opcoes: ['Sim, e ficou bom', 'Sim, mas com problemas', 'Não imprimi'],
      },
    ],
  },
  {
    titulo: 'Relatório',
    quem: 'Pesquisa e coordenação.',
    pedido: 'Monte um relatório em PDF com as análises da tarefa "Análises" e abra o arquivo.',
    termina: 'O relatório em PDF abriu.',
    extras: [
      {
        tipo: 'escolha',
        titulo: 'O relatório trouxe tudo o que você escolheu?',
        opcoes: ['Sim', 'Não', 'Não sei'],
      },
    ],
  },
  {
    titulo: 'Exportação dos dados',
    quem: 'Coordenação e pesquisa.',
    pedido:
      'Exporte os dados da pesquisa em CSV ou em XLSX, sem os nomes, e abra o arquivo no programa ' +
      'que você usa para analisar dados.',
    termina: 'O arquivo abriu no programa.',
    extras: [
      { tipo: 'caixas', titulo: 'Qual formato você baixou?', opcoes: ['CSV', 'XLSX'] },
      {
        tipo: 'caixas',
        titulo: 'Em qual programa você abriu o arquivo?',
        opcoes: ['Excel', 'LibreOffice Calc', 'Planilhas Google', 'R', 'Python'],
        outro: true,
      },
      {
        tipo: 'escolha',
        titulo: 'Os acentos, as colunas e os números apareceram certos?',
        opcoes: ['Sim', 'Não', 'Não sei'],
      },
    ],
  },
];

// Tabela 1 de Lourenço, Carmona e Lopes (2022), "versão de consenso"; mesmo texto de docs/piloto/sus.md.
const SUS = [
  'Eu acho que gostaria de usar esse sistema frequentemente.',
  'Eu achei esse sistema desnecessariamente complexo.',
  'Eu achei esse sistema fácil de usar.',
  'Eu achei que precisaria de ajuda de uma pessoa técnica para ser capaz de usar esse sistema.',
  'Eu achei que as várias funções desse sistema foram bem integradas.',
  'Eu acho que o sistema apresenta muita inconsistência.',
  'Eu imagino que a maioria das pessoas pode aprender a usar esse sistema rapidamente.',
  'Eu achei esse sistema muito pesado para usar.',
  'Eu me senti muito seguro usando o sistema.',
  'Eu precisei aprender muitas coisas antes que pudesse utilizar esse sistema.',
];

function criarQuestionario() {
  if (!CONFIG.contato.trim()) {
    throw new Error('Preencha CONFIG.contato (e-mail ou telefone para dúvidas) antes de executar.');
  }

  const form = FormApp.create(CONFIG.titulo);
  if (typeof form.supportsAdvancedResponderPermissions === 'function' && form.supportsAdvancedResponderPermissions()) {
    form.setPublished(false); // fica sem publicar até a revisão
  }
  form
    .setDescription(apresentacao())
    .setCollectEmail(false)
    .setAllowResponseEdits(false)
    .setLimitOneResponsePerUser(false)
    .setProgressBar(true)
    .setShowLinkToRespondAgain(false)
    .setPublishingSummary(false)
    .setConfirmationMessage('Obrigado pela participação! Suas respostas foram registradas.');

  // Primeira página: termo de consentimento. Quem não concorda encerra aqui.
  form.addSectionHeaderItem().setTitle('Termo de consentimento').setHelpText(termo());
  const aceite = form.addMultipleChoiceItem().setTitle('Você concorda em participar do teste?').setRequired(true);
  aceite.setChoices([
    aceite.createChoice('Concordo em participar', FormApp.PageNavigationType.CONTINUE),
    aceite.createChoice('Não concordo', FormApp.PageNavigationType.SUBMIT),
  ]);

  secaoPerfil(form);

  // No Google Forms, o desvio acontece na troca de página. Por isso, cada tarefa tem duas páginas: a do
  // pedido, com "Você fez esta tarefa?", e a das perguntas. O "Não" leva à página do pedido seguinte, que
  // só existe depois de criada: a pergunta fica pendente até lá.
  let pendente = null;
  TAREFAS.forEach((tarefa, i) => {
    const titulo = `Tarefa ${i + 1} de ${TAREFAS.length}: ${tarefa.titulo}`;
    const pedido = form.addPageBreakItem().setTitle(titulo);
    if (pendente) ligarDesvio(pendente, pedido);
    pendente = secaoTarefa(form, pedido, titulo, tarefa);
  });

  const quebraSus = form
    .addPageBreakItem()
    .setTitle('Avaliação geral da plataforma')
    .setHelpText(
      'Pense em tudo o que você usou durante o teste. Marque um número em cada afirmação: ' +
        '1 = Discordo totalmente; 5 = Concordo totalmente. Se não souber, marque 3.'
    );
  ligarDesvio(pendente, quebraSus);
  SUS.forEach((afirmacao, i) => {
    form
      .addScaleItem()
      .setTitle(`${i + 1}. ${afirmacao}`)
      .setBounds(1, 5)
      .setLabels('Discordo totalmente', 'Concordo totalmente')
      .setRequired(true);
  });

  form.addPageBreakItem().setTitle('Para terminar').setHelpText('Todas as perguntas desta parte são opcionais.');
  [
    'O que mais atrapalhou?',
    'O que mais ajudou?',
    'O que faltou na plataforma?',
    'Quer contar mais alguma coisa sobre o teste?',
  ].forEach((pergunta) => form.addParagraphTextItem().setTitle(pergunta));

  const planilha = SpreadsheetApp.create(`${CONFIG.titulo} (respostas)`);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, planilha.getId());

  Logger.log('Formulário (edição): %s', form.getEditUrl());
  Logger.log('Formulário (link para os bolsistas, depois de publicar): %s', form.getPublishedUrl());
  Logger.log('Planilha de respostas: %s', planilha.getUrl());
}

function apresentacao() {
  return [
    'Obrigado por ajudar a testar a Plataforma Trabalho de Campo. Não há respostas certas ou erradas: ' +
      'quem está sendo avaliado é o sistema, não você.',
    '',
    'Como funciona:',
    '1. Leia o termo de consentimento e diga se concorda em participar.',
    '2. Deixe este formulário aberto (numa aba ou em outro aparelho) e faça as tarefas na plataforma, na ordem.',
    '3. Use só dados inventados. Nunca use nomes, CPF, endereços ou telefones de pessoas reais.',
    '4. Antes de cada tarefa, anote a hora. Ao terminar, responda à parte da tarefa neste formulário. ' +
      'Se você não fez uma tarefa, marque que não fez e siga para a próxima.',
    '5. Se ficar mais de 5 minutos sem saber o que fazer, pode desistir da tarefa e contar o que aconteceu. ' +
      'Isso também ajuda a melhorar o sistema.',
    '6. No fim, responda à avaliação geral (10 afirmações) e, se quiser, às perguntas abertas.',
  ].join('\n');
}

function termo() {
  const partes = [
    `Convidamos você a participar do teste da Plataforma Trabalho de Campo, do ${CONFIG.projeto}, ` +
      `sob a coordenação de ${CONFIG.coordenacao}.`,
    'Objetivo: avaliar se a plataforma é fácil de usar e encontrar problemas para corrigir antes do uso em campo.',
    `O que você vai fazer: algumas tarefas na plataforma, só com dados inventados, e este questionário ` +
      `(${CONFIG.duracao} ao todo).`,
    'Participação voluntária: você pode recusar ou parar a qualquer momento, sem dar motivo. ' +
      'Recusar ou desistir não afeta a sua bolsa nem a sua avaliação no projeto.',
    'Seus dados: neste formulário você se identifica só por um código (P01, P02…), sem nome nem e-mail. ' +
      'A lista que liga códigos e nomes fica guardada à parte, só com a coordenação. Os resultados serão ' +
      'apresentados em conjunto, sem identificar ninguém. As respostas ficam guardadas por até ' +
      `${CONFIG.guardaDias} dias depois do fim do teste e, então, são apagadas.`,
  ];
  if (CONFIG.registroDeUso) {
    partes.push(
      'Registro de uso: durante o teste, a plataforma também registra como é usada (telas abertas, tempo em ' +
        'cada tela, erros e tempo para gerar arquivos). Ela não registra respostas de formulários, textos ' +
        'digitados, senhas, endereço IP nem a localização do GPS.'
    );
  }
  partes.push(`Dúvidas: ${CONFIG.contato}.`);
  return partes.join('\n\n');
}

function secaoPerfil(form) {
  form.addPageBreakItem().setTitle('Sobre você e o seu aparelho');
  form
    .addTextItem()
    .setTitle('Seu código de participante')
    .setHelpText('O código que a coordenação lhe deu, por exemplo P01.')
    .setRequired(true)
    .setValidation(
      FormApp.createTextValidation()
        .setHelpText('Use a letra P seguida de dois números, por exemplo P01.')
        .requireTextMatchesPattern('^[Pp][0-9]{2}$')
        .build()
    );
  form
    .addCheckboxItem()
    .setTitle('Com que papel você usou a plataforma no teste?')
    .setHelpText('Marque todos os que valem.')
    .setChoiceValues(PAPEIS)
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('Que aparelho você mais usou no teste?')
    .setChoiceValues(['Celular Android', 'iPhone', 'Computador', 'Tablet'])
    .setRequired(true);
  form
    .addTextItem()
    .setTitle('Modelo do celular e versão do sistema')
    .setHelpText('Por exemplo: Samsung Galaxy A14, Android 14. Deixe em branco se não usou celular.');
  form
    .addCheckboxItem()
    .setTitle('Em que navegador você usou a plataforma?')
    .setChoiceValues(['Chrome', 'Safari', 'Firefox', 'Edge', 'Samsung Internet'])
    .showOtherOption(true)
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('Você já usou um aplicativo para coletar dados de pesquisa?')
    .setChoiceValues(['Sim', 'Não'])
    .setRequired(true);
}

/**
 * Monta as duas páginas de uma tarefa, sempre na mesma ordem (pedido, depois as perguntas comuns, as
 * próprias da tarefa e o relato livre), e devolve a pergunta "Você fez esta tarefa?".
 */
function secaoTarefa(form, pedido, titulo, tarefa) {
  pedido.setHelpText(`Quem faz: ${tarefa.quem}\n\nO que fazer: ${tarefa.pedido}\n\nTermina quando: ${tarefa.termina}`);
  const fez = form.addMultipleChoiceItem().setTitle('Você fez esta tarefa?').setRequired(true);

  form
    .addPageBreakItem()
    .setTitle(`${titulo} — como foi`)
    .setHelpText('Responda pensando na tarefa que você acabou de fazer.');
  form
    .addMultipleChoiceItem()
    .setTitle('Você conseguiu terminar?')
    .setChoiceValues(['Sim, sem ajuda', 'Sim, com ajuda', 'Não consegui'])
    .setRequired(true);
  form
    .addTextItem()
    .setTitle('Quanto tempo levou, em minutos?')
    .setHelpText('Um número aproximado basta.')
    .setRequired(true)
    .setValidation(
      FormApp.createTextValidation().setHelpText('Escreva um número de 0 a 240.').requireNumberBetween(0, 240).build()
    );
  form
    .addScaleItem()
    .setTitle('No geral, esta tarefa foi:')
    .setBounds(1, 7)
    .setLabels('Muito difícil', 'Muito fácil')
    .setRequired(true);
  form
    .addMultipleChoiceItem()
    .setTitle('Apareceu alguma mensagem de erro ou algo estranho?')
    .setChoiceValues(['Não', 'Sim'])
    .setRequired(true);

  tarefa.extras.forEach((extra) => {
    const item = extra.tipo === 'caixas' ? form.addCheckboxItem() : form.addMultipleChoiceItem();
    item.setTitle(extra.titulo).setChoiceValues(extra.opcoes);
    if (extra.outro) item.showOtherOption(true);
  });

  form
    .addParagraphTextItem()
    .setTitle('Conte o que aconteceu')
    .setHelpText('Onde travou, o que confundiu, o que você esperava encontrar, a mensagem de erro (se houve).');

  return fez;
}

/** "Sim" segue para a página das perguntas da tarefa; "Não" pula para a página indicada. */
function ligarDesvio(pergunta, proximaSecao) {
  pergunta.setChoices([
    pergunta.createChoice('Sim', FormApp.PageNavigationType.CONTINUE),
    pergunta.createChoice('Não fiz esta tarefa', proximaSecao),
  ]);
}
