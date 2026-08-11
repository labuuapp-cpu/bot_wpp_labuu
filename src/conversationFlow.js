const {
  PROFILE_QUESTION,
  INVALID_PROFILE_MESSAGE,
  THANK_YOU_MESSAGE,
  OUTRO_PROMPT_MESSAGE,
  QUESTIONS,
} = require('./questions');

const STEP_INDEX = { pergunta_1: 0, pergunta_2: 1, pergunta_3: 2 };

function processAnswer(state, texto) {
  if (state.step === 'aguardando_perfil') {
    // Remove seletores de variação/emoji de teclado (ex: "1️⃣" -> "1") e aceita
    // qualquer resposta que comece com o dígito esperado (ex: "1.", "1 - ajudante").
    const resposta = texto.trim().replace(/[\u{FE0F}\u{20E3}]/gu, '');
    if (resposta === '1' || resposta.startsWith('1')) {
      const perfil = 'ajudante';
      return {
        novoEstado: { step: 'pergunta_1', perfil, respostas: [] },
        mensagemParaEnviar: QUESTIONS[perfil][0].text,
        registroCompleto: null,
      };
    }
    if (resposta === '2' || resposta.startsWith('2')) {
      const perfil = 'contratante';
      return {
        novoEstado: { step: 'pergunta_1', perfil, respostas: [] },
        mensagemParaEnviar: QUESTIONS[perfil][0].text,
        registroCompleto: null,
      };
    }
    return {
      novoEstado: state,
      mensagemParaEnviar: INVALID_PROFILE_MESSAGE,
      registroCompleto: null,
    };
  }

  const stepIndex = STEP_INDEX[state.step];
  if (stepIndex === undefined || !QUESTIONS[state.perfil]) {
    // Estado desconhecido/malformado (ex: step "concluido" ou perfil inválido
    // chegando aqui por engano) - responde de forma segura em vez de lançar.
    return {
      novoEstado: state,
      mensagemParaEnviar: INVALID_PROFILE_MESSAGE,
      registroCompleto: null,
    };
  }
  const question = QUESTIONS[state.perfil][stepIndex];
  const letra = texto.trim().toLowerCase();

  // "e" sozinho é a letra da opção "Outro", não uma resposta em si - a pessoa
  // precisa escrever o texto dela. Não avança o estado, só reforça o pedido.
  if (letra === 'e') {
    return {
      novoEstado: state,
      mensagemParaEnviar: OUTRO_PROMPT_MESSAGE,
      registroCompleto: null,
    };
  }

  const respostaTexto = Object.prototype.hasOwnProperty.call(question.options, letra)
    ? question.options[letra]
    : texto.trim();
  const novasRespostas = [...state.respostas, respostaTexto];

  if (stepIndex < 2) {
    const proximoStep = `pergunta_${stepIndex + 2}`;
    return {
      novoEstado: { step: proximoStep, perfil: state.perfil, respostas: novasRespostas },
      mensagemParaEnviar: QUESTIONS[state.perfil][stepIndex + 1].text,
      registroCompleto: null,
    };
  }

  return {
    novoEstado: { step: 'concluido', perfil: state.perfil, respostas: novasRespostas },
    mensagemParaEnviar: THANK_YOU_MESSAGE,
    registroCompleto: {
      perfil: state.perfil,
      resposta_1: novasRespostas[0],
      resposta_2: novasRespostas[1],
      resposta_3: novasRespostas[2],
      data_hora: new Date().toISOString(),
    },
  };
}

module.exports = { processAnswer, PROFILE_QUESTION };
