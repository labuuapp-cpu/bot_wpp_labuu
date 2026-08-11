# Qualification Questions Flow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** After the existing welcome video is sent to someone who joins the community, the bot asks whether they're an "Ajudante" or "Contratante" and, based on that, asks 3 profile-specific multiple-choice questions, saving progress across restarts and writing completed answers to a local CSV.

**Architecture:** Three new pure/isolated modules — `src/questions.js` (static question data), `src/conversationFlow.js` (pure state-transition function), `src/conversationStore.js` (file-backed persistence for in-progress state and completed answers) — wired into `src/index.js` via a new `messages.upsert` listener and a `.then()` chained onto the existing `sendWelcome(...)` call.

**Tech Stack:** Node.js (CommonJS), built-in `node:fs`/`node:os`/`node:path`, built-in `node:test`/`node:assert` for unit tests. No new npm dependencies.

## Global Constraints

- The profile question is sent only after the welcome video's `sendWelcome(...)` promise resolves (chained, not fired in parallel) — no additional anti-ban delay before it (the video's own 30–90s delay already covers that).
- Exactly 4 questions per person: 1 profile question (accepts only `1` or `2`; anything else re-prompts) + 3 profile-specific questions (each accepts `a`/`b`/`c`/`d` case-insensitive, mapped to fixed text, or any other text treated as a free-form "outro" answer — never rejected).
- Conversation progress must survive a bot restart: it is persisted to `data/conversations.json` after every processed message.
- Completed answers (all 3 profile-specific questions answered) are appended as one row to `data/respostas.csv` with columns `jid,perfil,resposta_1,resposta_2,resposta_3,data_hora`.
- The bot ignores incoming messages from JIDs with no active conversation state, and from JIDs whose conversation is already `concluido` — it never re-opens a finished conversation and never responds to unrelated messages.
- File read/write errors (corrupted JSON, disk failure, etc.) are caught and logged; they never crash the process. A corrupted `conversations.json` is treated as an empty state store.
- `data/conversations.json` and `data/respostas.csv` contain personal data (phone numbers, free-text answers) and must never be committed to git.

---

### Task 1: `src/questions.js` — question data

**Files:**
- Create: `src/questions.js`

**Interfaces:**
- Produces: `PROFILE_QUESTION` (string), `INVALID_PROFILE_MESSAGE` (string), `THANK_YOU_MESSAGE` (string), `QUESTIONS` (object) — `QUESTIONS.ajudante` and `QUESTIONS.contratante` are each arrays of exactly 3 objects shaped `{ text: string, options: { a: string, b: string, c: string, d: string } }`, in question order. Task 2 (`conversationFlow.js`) imports and uses all four exports directly by these exact names.

This is a pure data module (no logic to unit test) — verified with a require-check instead of `node:test`.

- [ ] **Step 1: Create `src/questions.js`**

```js
const PROFILE_QUESTION = `Você está aqui como:

1️⃣ Ajudante buscando trabalho
2️⃣ Contratante buscando ajudantes`;

const INVALID_PROFILE_MESSAGE =
  'Não entendi. Responda com 1 (Ajudante) ou 2 (Contratante).';

const THANK_YOU_MESSAGE = 'Obrigado! Suas respostas foram registradas.';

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
  QUESTIONS,
};
```

- [ ] **Step 2: Verify the module loads and has the right shape**

Run:
```bash
node -e "
const q = require('./src/questions');
console.assert(typeof q.PROFILE_QUESTION === 'string', 'PROFILE_QUESTION missing');
console.assert(typeof q.INVALID_PROFILE_MESSAGE === 'string', 'INVALID_PROFILE_MESSAGE missing');
console.assert(typeof q.THANK_YOU_MESSAGE === 'string', 'THANK_YOU_MESSAGE missing');
console.assert(q.QUESTIONS.ajudante.length === 3, 'ajudante needs 3 questions');
console.assert(q.QUESTIONS.contratante.length === 3, 'contratante needs 3 questions');
console.assert(q.QUESTIONS.ajudante[0].options.a === 'Ajudante de pedreiro/construção civil', 'option a text mismatch');
console.log('ok');
"
```
Expected: prints `ok` with no assertion errors.

- [ ] **Step 3: Commit**

```bash
git add src/questions.js
git commit -m "feat: add qualification question data"
```

---

### Task 2: `src/conversationFlow.js` — pure state-transition function

**Files:**
- Create: `src/conversationFlow.js`
- Test: `test/conversationFlow.test.js`

**Interfaces:**
- Consumes: `PROFILE_QUESTION`, `INVALID_PROFILE_MESSAGE`, `THANK_YOU_MESSAGE`, `QUESTIONS` from `./questions` (Task 1).
- Produces: `processAnswer(state, texto)` where `state` is `{ step: 'aguardando_perfil'|'pergunta_1'|'pergunta_2'|'pergunta_3', perfil: 'ajudante'|'contratante'|null, respostas: string[] }` and `texto` is the raw string the person sent. Returns `{ novoEstado: state-shaped object, mensagemParaEnviar: string, registroCompleto: null | { perfil, resposta_1, resposta_2, resposta_3, data_hora } }`. Caller (Task 4, `src/index.js`) is responsible for never calling this with a state whose `step` is `'concluido'` — that case is filtered out before calling. Task 3 (`conversationStore.js`) and Task 4 both use the exact field names `resposta_1`/`resposta_2`/`resposta_3`/`data_hora`/`perfil` from `registroCompleto`.

- [ ] **Step 1: Write the failing tests**

Create `test/conversationFlow.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { processAnswer } = require('../src/conversationFlow');
const { PROFILE_QUESTION, INVALID_PROFILE_MESSAGE, THANK_YOU_MESSAGE, QUESTIONS } = require('../src/questions');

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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/conversationFlow.test.js`
Expected: FAIL — `Cannot find module '../src/conversationFlow'`.

- [ ] **Step 3: Implement `src/conversationFlow.js`**

```js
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
  const respostaTexto = question.options[letra] || texto.trim();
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
```

Note: `PROFILE_QUESTION` is re-exported here purely for convenience so `src/index.js` (Task 4) can import it from either module; its canonical source is still `src/questions.js`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/conversationFlow.test.js`
Expected: PASS, 8 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/conversationFlow.js test/conversationFlow.test.js
git commit -m "feat: add pure state machine for qualification questions"
```

---

### Task 3: `src/conversationStore.js` — persistence layer

**Files:**
- Create: `src/conversationStore.js`
- Test: `test/conversationStore.test.js`

**Interfaces:**
- Produces: `createConversationStore(dataDir)` returning `{ loadState(jid), saveState(jid, state), appendResponse(jid, record) }`, plus a default-bound instance's three functions (`loadState`, `saveState`, `appendResponse`) exported directly, pre-bound to the real `data/` directory at the project root. `loadState(jid)` returns the saved state object or `null` if none exists. `saveState(jid, state)` persists it (creating `data/` if needed). `appendResponse(jid, record)` appends one CSV row, writing the header first if the file doesn't exist yet; `record` is shaped exactly like `registroCompleto` from Task 2 (`{ perfil, resposta_1, resposta_2, resposta_3, data_hora }`). Task 4 (`src/index.js`) imports `loadState`, `saveState`, `appendResponse` (the default-bound versions) directly from `./conversationStore`.

- [ ] **Step 1: Write the failing tests**

Create `test/conversationStore.test.js`:

```js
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
  assert.equal(lines[0], 'jid,perfil,resposta_1,resposta_2,resposta_3,data_hora');
  assert.equal(
    lines[1],
    '5511999999999@s.whatsapp.net,ajudante,Ajudante de pintor,Guarulhos,Falta de indicação/rede de contatos,2026-08-11T12:00:00.000Z'
  );
});

test('appendResponse escapes commas and quotes in free-text answers', () => {
  const dir = makeTempDir();
  const store = createConversationStore(dir);
  store.appendResponse('5511999999999@s.whatsapp.net', {
    perfil: 'ajudante',
    resposta_1: 'Encanador, "bombeiro" e gás',
    resposta_2: 'Guarulhos',
    resposta_3: 'Falta de indicação',
    data_hora: '2026-08-11T12:00:00.000Z',
  });
  const csv = fs.readFileSync(path.join(dir, 'respostas.csv'), 'utf8');
  const lines = csv.trim().split('\n');
  assert.equal(
    lines[1],
    '5511999999999@s.whatsapp.net,ajudante,"Encanador, ""bombeiro"" e gás",Guarulhos,Falta de indicação,2026-08-11T12:00:00.000Z'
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
  assert.equal(lines[0], 'jid,perfil,resposta_1,resposta_2,resposta_3,data_hora');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/conversationStore.test.js`
Expected: FAIL — `Cannot find module '../src/conversationStore'`.

- [ ] **Step 3: Implement `src/conversationStore.js`**

```js
const fs = require('node:fs');
const path = require('node:path');

const CSV_HEADER = 'jid,perfil,resposta_1,resposta_2,resposta_3,data_hora\n';

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function createConversationStore(dataDir) {
  const conversationsFile = path.join(dataDir, 'conversations.json');
  const responsesFile = path.join(dataDir, 'respostas.csv');

  function readAllStates() {
    try {
      if (!fs.existsSync(conversationsFile)) return {};
      const raw = fs.readFileSync(conversationsFile, 'utf8');
      if (!raw.trim()) return {};
      return JSON.parse(raw);
    } catch (err) {
      console.error(
        '[conversationStore] Erro ao ler conversations.json, tratando como vazio:',
        err.message
      );
      return {};
    }
  }

  function writeAllStates(states) {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(conversationsFile, JSON.stringify(states, null, 2));
    } catch (err) {
      console.error('[conversationStore] Erro ao salvar conversations.json:', err.message);
    }
  }

  function loadState(jid) {
    const states = readAllStates();
    return states[jid] || null;
  }

  function saveState(jid, state) {
    const states = readAllStates();
    states[jid] = state;
    writeAllStates(states);
  }

  function appendResponse(jid, record) {
    try {
      fs.mkdirSync(dataDir, { recursive: true });
      const isNewFile = !fs.existsSync(responsesFile);
      const row =
        [
          csvEscape(jid),
          csvEscape(record.perfil),
          csvEscape(record.resposta_1),
          csvEscape(record.resposta_2),
          csvEscape(record.resposta_3),
          csvEscape(record.data_hora),
        ].join(',') + '\n';
      if (isNewFile) {
        fs.writeFileSync(responsesFile, CSV_HEADER + row);
      } else {
        fs.appendFileSync(responsesFile, row);
      }
    } catch (err) {
      console.error('[conversationStore] Erro ao salvar resposta no CSV:', err.message);
    }
  }

  return { loadState, saveState, appendResponse };
}

const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');
const defaultStore = createConversationStore(DEFAULT_DATA_DIR);

module.exports = {
  createConversationStore,
  loadState: defaultStore.loadState,
  saveState: defaultStore.saveState,
  appendResponse: defaultStore.appendResponse,
};
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/conversationStore.test.js`
Expected: PASS, 7 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/conversationStore.js test/conversationStore.test.js
git commit -m "feat: add file-backed persistence for qualification conversations"
```

---

### Task 4: Wire the flow into `src/index.js` and gitignore the data directory

**Files:**
- Modify: `src/index.js:1-12` (imports), `src/index.js:83-91` (welcome-sending loop)
- Modify: `.gitignore:1-7`

**Interfaces:**
- Consumes: `loadState`, `saveState`, `appendResponse` from `./conversationStore` (Task 3); `processAnswer` from `./conversationFlow` (Task 2); `PROFILE_QUESTION` from `./questions` (Task 1).
- Not unit-testable per the same reasoning as the rest of `src/index.js` (requires a real WhatsApp connection) — verified with a syntax check and a manual smoke test.

- [ ] **Step 1: Add the .gitignore entry**

`.gitignore` currently ends with:
```
node_modules/
auth/
.env
media/*
!media/.gitkeep
.worktrees/
.superpowers/
```

Add a new line for the data directory:
```
node_modules/
auth/
.env
media/*
!media/.gitkeep
.worktrees/
.superpowers/
data/
```

- [ ] **Step 2: Add the new imports to `src/index.js`**

Current top of file (lines 1-12):
```js
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcodeTerminal = require('qrcode-terminal');
const { Boom } = require('@hapi/boom');
const { loadConfig } = require('./config');
const { getWelcomeTargets } = require('./welcomeHandler');
const { sendWelcome } = require('./sendWelcome');
```

Change to:
```js
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcodeTerminal = require('qrcode-terminal');
const { Boom } = require('@hapi/boom');
const { loadConfig } = require('./config');
const { getWelcomeTargets } = require('./welcomeHandler');
const { sendWelcome } = require('./sendWelcome');
const { processAnswer } = require('./conversationFlow');
const { loadState, saveState, appendResponse } = require('./conversationStore');
const { PROFILE_QUESTION } = require('./questions');
```

- [ ] **Step 3: Chain the profile question onto the welcome send, and add the `messages.upsert` listener**

Current `group-participants.update` handler (lines 76-92):
```js
  sock.ev.on('group-participants.update', (event) => {
    const targets = getWelcomeTargets(event, config.targetGroupId);
    for (const jid of targets) {
      if (welcomedJids.has(jid)) {
        continue;
      }
      welcomedJids.add(jid);
      sendWelcome(sock, jid, {
        videoPath: config.welcomeVideoPath,
        text: config.welcomeText,
        minDelayMs: config.minDelayMs,
        maxDelayMs: config.maxDelayMs,
      }).catch((err) => {
        console.error(`[bot] Erro inesperado ao processar boas-vindas para ${jid}:`, err.message);
      });
    }
  });
}
```

Replace with:
```js
  sock.ev.on('group-participants.update', (event) => {
    const targets = getWelcomeTargets(event, config.targetGroupId);
    for (const jid of targets) {
      if (welcomedJids.has(jid)) {
        continue;
      }
      welcomedJids.add(jid);
      sendWelcome(sock, jid, {
        videoPath: config.welcomeVideoPath,
        text: config.welcomeText,
        minDelayMs: config.minDelayMs,
        maxDelayMs: config.maxDelayMs,
      })
        .then(() => {
          if (!loadState(jid)) {
            saveState(jid, { step: 'aguardando_perfil', perfil: null, respostas: [] });
            sock.sendMessage(jid, { text: PROFILE_QUESTION }).catch((err) => {
              console.error(`[bot] Erro ao enviar pergunta de perfil para ${jid}:`, err.message);
            });
          }
        })
        .catch((err) => {
          console.error(`[bot] Erro inesperado ao processar boas-vindas para ${jid}:`, err.message);
        });
    }
  });

  sock.ev.on('messages.upsert', (upsert) => {
    const messages = upsert.messages || [];
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;

      const jid = msg.key.remoteJid;
      if (!jid || jid.endsWith('@g.us')) continue;

      const texto = msg.message.conversation || msg.message.extendedTextMessage?.text;
      if (!texto) continue;

      const state = loadState(jid);
      if (!state || state.step === 'concluido') continue;

      const { novoEstado, mensagemParaEnviar, registroCompleto } = processAnswer(state, texto);
      saveState(jid, novoEstado);
      if (registroCompleto) {
        appendResponse(jid, registroCompleto);
      }
      sock.sendMessage(jid, { text: mensagemParaEnviar }).catch((err) => {
        console.error(`[bot] Erro ao enviar mensagem de qualificação para ${jid}:`, err.message);
      });
    }
  });
}
```

- [ ] **Step 4: Syntax-check the file**

Run: `node --check src/index.js`
Expected: no output, exit code 0.

- [ ] **Step 5: Run the full automated test suite**

Run: `npm test`
Expected: all tests pass (5 config + 5 welcomeHandler + 3 sendWelcome + 8 conversationFlow + 7 conversationStore = 28 tests), 0 failures.

- [ ] **Step 6: Manual smoke test**

This step needs a real WhatsApp connection, so it's done by the user, not automated:
1. Run `npm start` and wait for `[bot] Conectado ao WhatsApp com sucesso.`.
2. Have a test account join the configured `TARGET_GROUP_ID` group.
3. Confirm the welcome video arrives, followed by the profile question.
4. Reply `1`, confirm the first "ajudante" question arrives; reply `b`, confirm it advances; reply with free text for one question to confirm the "outro" path works; answer the last question and confirm the thank-you message arrives.
5. Check `data/respostas.csv` — confirm one row was written with the right answers.
6. Restart the bot mid-conversation with a second test account (stop after question 1, `Ctrl+C`, `npm start` again) and confirm the next reply continues from where it left off instead of restarting the flow.

- [ ] **Step 7: Commit**

```bash
git add src/index.js .gitignore
git commit -m "feat: wire qualification questions flow into the message pipeline"
```
