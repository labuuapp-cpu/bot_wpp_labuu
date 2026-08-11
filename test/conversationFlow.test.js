const test = require('node:test');
const assert = require('node:assert/strict');
const { processAnswer } = require('../src/conversationFlow');
const {
  PROFILE_QUESTION,
  INVALID_PROFILE_MESSAGE,
  THANK_YOU_MESSAGE,
  OUTRO_PROMPT_MESSAGE,
  QUESTIONS,
} = require('../src/questions');

const ESTADO_INICIAL = { step: 'aguardando_perfil', perfil: null, respostas: [] };

test('profile "1" starts the ajudante branch with its first question', () => {
  const result = processAnswer(ESTADO_INICIAL, '1');
  assert.deepEqual(result.novoEstado, { step: 'pergunta_1', perfil: 'ajudante', respostas: [] });
  assert.equal(result.mensagemParaEnviar, QUESTIONS.ajudante[0].text);
  assert.equal(result.registroCompleto, null);
});

test('profile "2" starts the contratante branch with its first question', () => {
  const result = processAnswer(ESTADO_INICIAL, '2');
  assert.deepEqual(result.novoEstado, { step: 'pergunta_1', perfil: 'contratante', respostas: [] });
  assert.equal(result.mensagemParaEnviar, QUESTIONS.contratante[0].text);
  assert.equal(result.registroCompleto, null);
});

test('an invalid profile answer re-prompts without changing state', () => {
  const result = processAnswer(ESTADO_INICIAL, 'oi');
  assert.deepEqual(result.novoEstado, ESTADO_INICIAL);
  assert.equal(result.mensagemParaEnviar, INVALID_PROFILE_MESSAGE);
  assert.equal(result.registroCompleto, null);
});

test('a lettered answer (a-d) maps to its fixed option text and advances to the next question', () => {
  const estado = { step: 'pergunta_1', perfil: 'ajudante', respostas: [] };
  const result = processAnswer(estado, 'b');
  assert.deepEqual(result.novoEstado, {
    step: 'pergunta_2',
    perfil: 'ajudante',
    respostas: ['Ajudante de pintor'],
  });
  assert.equal(result.mensagemParaEnviar, QUESTIONS.ajudante[1].text);
  assert.equal(result.registroCompleto, null);
});

test('lettered answers are case-insensitive', () => {
  const estado = { step: 'pergunta_1', perfil: 'ajudante', respostas: [] };
  const result = processAnswer(estado, 'B');
  assert.equal(result.novoEstado.respostas[0], 'Ajudante de pintor');
});

test('a non-lettered answer is accepted as free-form "outro" text', () => {
  const estado = { step: 'pergunta_1', perfil: 'ajudante', respostas: [] };
  const result = processAnswer(estado, 'Encanador');
  assert.deepEqual(result.novoEstado, {
    step: 'pergunta_2',
    perfil: 'ajudante',
    respostas: ['Encanador'],
  });
});

test('answering the last question completes the flow and returns a record', () => {
  const estado = {
    step: 'pergunta_3',
    perfil: 'ajudante',
    respostas: ['Ajudante de pintor', 'Guarulhos'],
  };
  const result = processAnswer(estado, 'a');
  assert.deepEqual(result.novoEstado, {
    step: 'concluido',
    perfil: 'ajudante',
    respostas: ['Ajudante de pintor', 'Guarulhos', 'Falta de indicação/rede de contatos'],
  });
  assert.equal(result.mensagemParaEnviar, THANK_YOU_MESSAGE);
  assert.equal(result.registroCompleto.perfil, 'ajudante');
  assert.equal(result.registroCompleto.resposta_1, 'Ajudante de pintor');
  assert.equal(result.registroCompleto.resposta_2, 'Guarulhos');
  assert.equal(result.registroCompleto.resposta_3, 'Falta de indicação/rede de contatos');
  assert.equal(typeof result.registroCompleto.data_hora, 'string');
  assert.ok(!Number.isNaN(Date.parse(result.registroCompleto.data_hora)));
});

test('the contratante branch produces its own question text and options', () => {
  const estado = { step: 'pergunta_1', perfil: 'contratante', respostas: [] };
  const result = processAnswer(estado, 'c');
  assert.deepEqual(result.novoEstado.respostas, ['Elétrica/hidráulica']);
  assert.equal(result.mensagemParaEnviar, QUESTIONS.contratante[1].text);
});

test('a reply matching an inherited Object.prototype property name is treated as free-form text, not the inherited value', () => {
  const estado = { step: 'pergunta_1', perfil: 'ajudante', respostas: [] };
  const result = processAnswer(estado, 'constructor');
  assert.equal(result.novoEstado.respostas[0], 'constructor');
});

test('processAnswer called with a concluido state does not throw and returns a safe result', () => {
  const estado = { step: 'concluido', perfil: 'ajudante', respostas: ['a', 'b', 'c'] };
  assert.doesNotThrow(() => processAnswer(estado, 'oi'));
  const result = processAnswer(estado, 'oi');
  assert.equal(typeof result.mensagemParaEnviar, 'string');
  assert.equal(result.registroCompleto, null);
});

test('the keycap emoji "1️⃣" selects the ajudante profile', () => {
  const result = processAnswer(ESTADO_INICIAL, '1️⃣');
  assert.equal(result.novoEstado.perfil, 'ajudante');
  assert.equal(result.mensagemParaEnviar, QUESTIONS.ajudante[0].text);
});

test('the keycap emoji "2️⃣" selects the contratante profile', () => {
  const result = processAnswer(ESTADO_INICIAL, '2️⃣');
  assert.equal(result.novoEstado.perfil, 'contratante');
  assert.equal(result.mensagemParaEnviar, QUESTIONS.contratante[0].text);
});

test('replying just "e" prompts the person to write their own answer, without advancing or recording it', () => {
  const estado = { step: 'pergunta_1', perfil: 'ajudante', respostas: [] };
  const result = processAnswer(estado, 'e');
  assert.deepEqual(result.novoEstado, estado);
  assert.equal(result.mensagemParaEnviar, OUTRO_PROMPT_MESSAGE);
  assert.equal(result.registroCompleto, null);
});

test('replying "E" (uppercase) also triggers the outro prompt', () => {
  const estado = { step: 'pergunta_2', perfil: 'contratante', respostas: ['x'] };
  const result = processAnswer(estado, 'E');
  assert.deepEqual(result.novoEstado, estado);
  assert.equal(result.mensagemParaEnviar, OUTRO_PROMPT_MESSAGE);
});

test('a free-text answer that is not just "e" is still recorded normally', () => {
  const estado = { step: 'pergunta_1', perfil: 'ajudante', respostas: [] };
  const result = processAnswer(estado, 'encanador');
  assert.equal(result.novoEstado.respostas[0], 'encanador');
  assert.equal(result.novoEstado.step, 'pergunta_2');
});
