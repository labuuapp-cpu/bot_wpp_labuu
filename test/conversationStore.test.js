const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createConversationStore } = require('../src/conversationStore');

function makeTempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'conversation-store-test-'));
}

test('saveState then loadState round-trips the same state', () => {
  const store = createConversationStore(makeTempDir());
  const state = { step: 'pergunta_2', perfil: 'ajudante', respostas: ['Ajudante de pintor'] };
  store.saveState('5511999999999@s.whatsapp.net', state);
  const loaded = store.loadState('5511999999999@s.whatsapp.net');
  assert.deepEqual(loaded, state);
});

test('loadState returns null for a jid with no saved state', () => {
  const store = createConversationStore(makeTempDir());
  assert.equal(store.loadState('5511888888888@s.whatsapp.net'), null);
});

test('a corrupted conversations.json is treated as empty instead of throwing', () => {
  const dir = makeTempDir();
  fs.writeFileSync(path.join(dir, 'conversations.json'), '{ not valid json');
  const store = createConversationStore(dir);
  assert.equal(store.loadState('5511999999999@s.whatsapp.net'), null);
});

test('saveState preserves other jids already in the file', () => {
  const store = createConversationStore(makeTempDir());
  store.saveState('a@s.whatsapp.net', { step: 'pergunta_1', perfil: 'ajudante', respostas: [] });
  store.saveState('b@s.whatsapp.net', { step: 'pergunta_2', perfil: 'contratante', respostas: ['x'] });
  assert.deepEqual(store.loadState('a@s.whatsapp.net'), { step: 'pergunta_1', perfil: 'ajudante', respostas: [] });
  assert.deepEqual(store.loadState('b@s.whatsapp.net'), { step: 'pergunta_2', perfil: 'contratante', respostas: ['x'] });
});

test('appendResponse writes a header and a row on the first call', () => {
  const dir = makeTempDir();
  const store = createConversationStore(dir);
  store.appendResponse('5511999999999@s.whatsapp.net', {
    perfil: 'ajudante',
    resposta_1: 'Ajudante de pintor',
    resposta_2: 'Guarulhos',
    resposta_3: 'Falta de indicação/rede de contatos',
    data_hora: '2026-08-11T12:00:00.000Z',
  });
  const csv = fs.readFileSync(path.join(dir, 'respostas.csv'), 'utf8');
  const lines = csv.trim().split('\n');
  assert.equal(lines[0], 'jid;perfil;resposta_1;resposta_2;resposta_3;data_hora');
  assert.equal(
    lines[1],
    '5511999999999@s.whatsapp.net;ajudante;Ajudante de pintor;Guarulhos;Falta de indicação/rede de contatos;11/08/2026 09:00:00'
  );
});

test('appendResponse formats data_hora as dd/mm/aaaa hh:mm:ss instead of raw ISO', () => {
  const dir = makeTempDir();
  const store = createConversationStore(dir);
  store.appendResponse('5511999999999@s.whatsapp.net', {
    perfil: 'ajudante',
    resposta_1: 'x',
    resposta_2: 'y',
    resposta_3: 'z',
    data_hora: '2026-01-05T09:03:07.000Z',
  });
  const csv = fs.readFileSync(path.join(dir, 'respostas.csv'), 'utf8');
  const lines = csv.trim().split('\n');
  const lastField = lines[1].split(';').pop();
  assert.match(lastField, /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/);
});

test('appendResponse prepends a UTF-8 BOM only when creating a new CSV file', () => {
  const dir = makeTempDir();
  const store = createConversationStore(dir);
  store.appendResponse('5511999999999@s.whatsapp.net', {
    perfil: 'ajudante',
    resposta_1: 'Ajudante de pintor',
    resposta_2: 'Guarulhos',
    resposta_3: 'Falta de indicação/rede de contatos',
    data_hora: '2026-08-11T12:00:00.000Z',
  });
  const bufAfterFirstWrite = fs.readFileSync(path.join(dir, 'respostas.csv'));
  assert.equal(bufAfterFirstWrite[0], 0xef);
  assert.equal(bufAfterFirstWrite[1], 0xbb);
  assert.equal(bufAfterFirstWrite[2], 0xbf);

  const textAfterFirstWrite = bufAfterFirstWrite.toString('utf8');
  assert.equal(textAfterFirstWrite.charCodeAt(0), 0xfeff);

  store.appendResponse('5511888888888@s.whatsapp.net', {
    perfil: 'contratante',
    resposta_1: 'x',
    resposta_2: 'y',
    resposta_3: 'z',
    data_hora: '2026-08-11T13:00:00.000Z',
  });
  const fullText = fs.readFileSync(path.join(dir, 'respostas.csv'), 'utf8');
  // The BOM should appear exactly once, at the very start of the file.
  assert.equal(fullText.indexOf('\u{FEFF}'), 0);
  assert.equal(fullText.lastIndexOf('\u{FEFF}'), 0);
});

test('appendResponse escapes semicolons and quotes in free-text answers', () => {
  const dir = makeTempDir();
  const store = createConversationStore(dir);
  store.appendResponse('5511999999999@s.whatsapp.net', {
    perfil: 'ajudante',
    resposta_1: 'Encanador; "bombeiro" e gás',
    resposta_2: 'Guarulhos',
    resposta_3: 'Falta de indicação',
    data_hora: '2026-08-11T12:00:00.000Z',
  });
  const csv = fs.readFileSync(path.join(dir, 'respostas.csv'), 'utf8');
  const lines = csv.trim().split('\n');
  assert.equal(
    lines[1],
    '5511999999999@s.whatsapp.net;ajudante;"Encanador; ""bombeiro"" e gás";Guarulhos;Falta de indicação;11/08/2026 09:00:00'
  );
});

test('appendResponse does not need to quote a comma in free-text answers, since comma is no longer the delimiter', () => {
  const dir = makeTempDir();
  const store = createConversationStore(dir);
  store.appendResponse('5511999999999@s.whatsapp.net', {
    perfil: 'ajudante',
    resposta_1: 'Pedreiro, pintor e eletricista',
    resposta_2: 'Guarulhos',
    resposta_3: 'Falta de indicação',
    data_hora: '2026-08-11T12:00:00.000Z',
  });
  const csv = fs.readFileSync(path.join(dir, 'respostas.csv'), 'utf8');
  const lines = csv.trim().split('\n');
  assert.equal(
    lines[1],
    '5511999999999@s.whatsapp.net;ajudante;Pedreiro, pintor e eletricista;Guarulhos;Falta de indicação;11/08/2026 09:00:00'
  );
});

test('appendResponse appends a second row without repeating the header', () => {
  const dir = makeTempDir();
  const store = createConversationStore(dir);
  store.appendResponse('a@s.whatsapp.net', { perfil: 'ajudante', resposta_1: 'x', resposta_2: 'y', resposta_3: 'z', data_hora: 't1' });
  store.appendResponse('b@s.whatsapp.net', { perfil: 'contratante', resposta_1: 'x2', resposta_2: 'y2', resposta_3: 'z2', data_hora: 't2' });
  const csv = fs.readFileSync(path.join(dir, 'respostas.csv'), 'utf8');
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, 3);
  assert.equal(lines[0], 'jid;perfil;resposta_1;resposta_2;resposta_3;data_hora');
});
