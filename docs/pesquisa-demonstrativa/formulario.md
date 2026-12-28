---
titulo: Pesquisa Demonstrativa — Situação Fundiária de Imóveis Rurais (dados fictícios)
descricao: Formulário do Apêndice B do plano, com todos os tipos de pergunta. Use apenas respostas inventadas.
versao: 1
---

# Identificação

## Leia em voz alta: esta é uma pesquisa de demonstração; nenhuma resposta é real. {tipo=nota}

## q01. Nome do(a) entrevistado(a) {tipo=texto_curto obrigatoria sensivel=hash}

## q02. CPF {tipo=texto_curto padrao="\d{11}" sensivel=hash}

Somente números.

## q03. Idade em anos completos {tipo=inteiro min=18 max=120 obrigatoria sensivel=generalizar}

## q04. Sexo {tipo=escolha_unica obrigatoria}

- (1) Feminino
- (2) Masculino
- (3) Prefere não informar

## q05. Escolaridade {tipo=escolha_unica mensuracao=ordinal}

- (1) Nenhuma
- (2) Fundamental
- (3) Médio
- (4) Superior

## q06. Quantas pessoas moram no imóvel? {tipo=inteiro min=1 max=30 obrigatoria}

# Imóvel

## q07. Área do imóvel, em hectares {tipo=decimal min=0 max=10000 obrigatoria}

## q08. Há quantos anos a família ocupa o imóvel? {tipo=inteiro min=0 max=100}

## q09. Data da última visita de um órgão público {tipo=data}

## q10. A família possui título de domínio do imóvel? {tipo=escolha_unica obrigatoria}

- (1) Sim
- (2) Não

## q11. Em que ano o título foi emitido? {tipo=inteiro min=1900 max=2027 se="q10 = 1"}

## q12. Qual o principal motivo de não possuir o título? {tipo=texto_longo se="q10 = 2"}

# Produção e serviços

## q13. O que a família produz no imóvel? {tipo=multipla_escolha}

- [1] Milho
- [2] Feijão
- [3] Mandioca
- [4] Criação de animais

## q14. Renda mensal da família, em reais {tipo=decimal min=0 max=100000}

## q15. Como a família tem acesso à água? {tipo=escolha_unica}

- (1) Rede pública
- (2) Poço ou cisterna
- (3) Carro-pipa
- (4) Sem acesso regular

## q16. O imóvel tem energia elétrica? {tipo=escolha_unica}

- (1) Sim
- (2) Não

# Avaliação do atendimento

## Pergunte: "Quanto você concorda com cada frase sobre o atendimento que recebeu?" {tipo=nota}

## q17. As informações foram claras {tipo=escala min=1 max=5 rotulo_min="Discordo totalmente" rotulo_max="Concordo totalmente"}

## q18. A equipe foi respeitosa {tipo=escala min=1 max=5 rotulo_min="Discordo totalmente" rotulo_max="Concordo totalmente"}

## q19. As orientações foram úteis {tipo=escala min=1 max=5 rotulo_min="Discordo totalmente" rotulo_max="Concordo totalmente"}

## q20. O tempo de espera foi adequado {tipo=escala min=1 max=5 rotulo_min="Discordo totalmente" rotulo_max="Concordo totalmente"}

# Registro

## q21. Foto da frente do imóvel {tipo=imagem}

## q22. Áudio do depoimento (opcional) {tipo=audio}

## q23. Vídeo do imóvel (opcional) {tipo=video}

## q24. Hora do fim da entrevista {tipo=hora}

## q25. Observações do entrevistador {tipo=texto_longo}
