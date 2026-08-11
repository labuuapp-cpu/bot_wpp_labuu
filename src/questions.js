const PROFILE_QUESTION = `Você está aqui como:

1️⃣ Ajudante buscando trabalho
2️⃣ Contratante buscando ajudantes`;

const INVALID_PROFILE_MESSAGE =
  'Não entendi. Responda com 1 (Ajudante) ou 2 (Contratante).';

const THANK_YOU_MESSAGE = 'Obrigado! Suas respostas foram registradas.';

const OUTRO_PROMPT_MESSAGE =
  'Pode escrever sua resposta abaixo! Só entendo as alternativas (a, b, c ou d) ou o texto que você escrever — não precisa digitar só a letra "e".';

const QUESTIONS = {
  ajudante: [
    {
      text: `1. Com o que você trabalha hoje?
a) Ajudante de pedreiro/construção civil
b) Ajudante de pintor
c) Ajudante de elétrica/hidráulica
d) Ajudante de carpintaria/marcenaria
e) Outro: ______`,
      options: {
        a: 'Ajudante de pedreiro/construção civil',
        b: 'Ajudante de pintor',
        c: 'Ajudante de elétrica/hidráulica',
        d: 'Ajudante de carpintaria/marcenaria',
      },
    },
    {
      text: `2. Qual região você atende?
a) Guarulhos
b) Zona Norte de SP
c) Grande São Paulo (outras cidades)
d) Atendo em qualquer região, conforme o serviço
e) Outro: ______`,
      options: {
        a: 'Guarulhos',
        b: 'Zona Norte de SP',
        c: 'Grande São Paulo (outras cidades)',
        d: 'Atendo em qualquer região, conforme o serviço',
      },
    },
    {
      text: `3. Qual sua maior dificuldade hoje pra conseguir serviço?
a) Falta de indicação/rede de contatos
b) Não sei onde divulgar meu trabalho
c) Muita concorrência, poucos serviços disponíveis
d) Demora ou calote no pagamento
e) Outro: ______`,
      options: {
        a: 'Falta de indicação/rede de contatos',
        b: 'Não sei onde divulgar meu trabalho',
        c: 'Muita concorrência, poucos serviços disponíveis',
        d: 'Demora ou calote no pagamento',
      },
    },
  ],
  contratante: [
    {
      text: `1. Para qual tipo de serviço você costuma contratar ajudantes?
a) Obra/construção civil (alvenaria, reboco, etc.)
b) Pintura
c) Elétrica/hidráulica
d) Carpintaria/marcenaria
e) Outro: ______`,
      options: {
        a: 'Obra/construção civil (alvenaria, reboco, etc.)',
        b: 'Pintura',
        c: 'Elétrica/hidráulica',
        d: 'Carpintaria/marcenaria',
      },
    },
    {
      text: `2. Em qual região você contrata?
a) Guarulhos
b) Zona Norte de SP
c) Grande São Paulo (outras cidades)
d) Varia conforme a obra
e) Outro: ______`,
      options: {
        a: 'Guarulhos',
        b: 'Zona Norte de SP',
        c: 'Grande São Paulo (outras cidades)',
        d: 'Varia conforme a obra',
      },
    },
    {
      text: `3. Qual sua maior dificuldade hoje pra encontrar ajudante qualificado?
a) Ajudante falta ou não é pontual
b) Não confio na qualidade do serviço sem indicação
c) Demora pra achar alguém disponível
d) Preço/negociação de pagamento
e) Outro: ______`,
      options: {
        a: 'Ajudante falta ou não é pontual',
        b: 'Não confio na qualidade do serviço sem indicação',
        c: 'Demora pra achar alguém disponível',
        d: 'Preço/negociação de pagamento',
      },
    },
  ],
};

module.exports = {
  PROFILE_QUESTION,
  INVALID_PROFILE_MESSAGE,
  THANK_YOU_MESSAGE,
  OUTRO_PROMPT_MESSAGE,
  QUESTIONS,
};
