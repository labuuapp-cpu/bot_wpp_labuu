const { PROFILE_QUESTION, INVALID_PROFILE_MESSAGE, THANK_YOU_MESSAGE, QUESTIONS } = require('./questions');

const STEP_INDEX = { pergunta_1: 0, pergunta_2: 1, pergunta_3: 2 };

function processAnswer(state, texto) {
  if (state.step === 'aguardando_perfil') {
    const resposta = texto.trim();
    if (resposta === '1' || resposta === '2') {
      const perfil = resposta === '1' ? 'ajudante' : 'contratante';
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
  const question = QUESTIONS[state.perfil][stepIndex];
  const letra = texto.trim().toLowerCase();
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
