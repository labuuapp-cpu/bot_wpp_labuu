# Community Welcome Bot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Node.js bot that watches one WhatsApp community's main group via Baileys and, whenever someone joins, DMs them a fixed welcome video + caption after a randomized anti-ban delay.

**Architecture:** A Baileys socket (`src/index.js`) connects via QR and persists its session in `./auth/`. It listens for `group-participants.update` events and hands them to a pure filter function (`src/welcomeHandler.js`) that decides which JIDs should be welcomed. Matching JIDs go to `src/sendWelcome.js`, which waits a random delay then sends the video+caption DM. Config comes from `.env` via `src/config.js`. A standalone script (`scripts/list-groups.js`) helps the user discover the real `TARGET_GROUP_ID`.

**Tech Stack:** Node.js (CommonJS), `@whiskeysockets/baileys`, `@hapi/boom`, `pino`, `qrcode-terminal`, `dotenv`, built-in `node:test` + `node:assert` for unit tests.

## Global Constraints

- Connection library: Baileys (`@whiskeysockets/baileys`), QR-code auth — not the official Meta API.
- Scope: monitors exactly one community's main group (`TARGET_GROUP_ID`); subgroup join events are ignored.
- Message destination: the joining person's DM, never the group.
- Message content: one fixed video + one fixed caption, both sourced from `.env` (`WELCOME_VIDEO_PATH`, `WELCOME_TEXT`).
- Anti-ban: random delay between `MIN_DELAY_MS` and `MAX_DELAY_MS` (default 30000–90000) before each DM is sent.
- Session persistence: `useMultiFileAuthState` writing to `./auth/` so the QR is scanned only once.
- Reconnect automatically on any disconnect except an explicit logout; on logout, tell the user to rescan the QR.
- A single failed DM (e.g., bad JID) must be caught and logged, never crash the process.
- On startup, if `TARGET_GROUP_ID` doesn't match any group the logged-in number participates in, log an explicit warning.
- Deploy target: user's existing Ubuntu/Debian VPS, process kept alive with `pm2`.

---

### Task 1: Project scaffolding

**Files:**
- Create: `package.json`
- Create: `.gitignore`
- Create: `.env.example`
- Create: `media/.gitkeep`

**Interfaces:**
- Produces: an installable Node project with `@whiskeysockets/baileys`, `@hapi/boom`, `pino`, `qrcode-terminal`, `dotenv` as dependencies, and `npm test` wired to `node --test test/`. Later tasks assume `node_modules` is populated and `require('dotenv')`, `require('pino')`, `require('qrcode-terminal')`, `require('@hapi/boom')`, `require('@whiskeysockets/baileys')` all resolve.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "bot-wpp-labuu",
  "version": "1.0.0",
  "private": true,
  "description": "Bot de boas-vindas para Comunidade do WhatsApp",
  "main": "src/index.js",
  "scripts": {
    "start": "node src/index.js",
    "list-groups": "node scripts/list-groups.js",
    "test": "node --test test/"
  },
  "dependencies": {
    "@hapi/boom": "^10.0.1",
    "@whiskeysockets/baileys": "^6.7.9",
    "dotenv": "^16.4.5",
    "pino": "^9.3.2",
    "qrcode-terminal": "^0.12.0"
  }
}
```

- [ ] **Step 2: Create `.gitignore`**

```
node_modules/
auth/
.env
```

- [ ] **Step 3: Create `.env.example`**

```
TARGET_GROUP_ID=1234567890-1234567890@g.us
WELCOME_TEXT=Seja bem-vindo(a) à nossa comunidade! 🎉
WELCOME_VIDEO_PATH=./media/welcome.mp4
MIN_DELAY_MS=30000
MAX_DELAY_MS=90000
```

- [ ] **Step 4: Create `media/.gitkeep`**

Empty file — just a placeholder so the `media/` directory exists in git. The user will drop their real `welcome.mp4` here later (it's covered by `.gitignore`? No — only the video file itself is large/binary and user-specific, so add `media/*` except `.gitkeep` to `.gitignore` too):

Update `.gitignore` from Step 2 to:

```
node_modules/
auth/
.env
media/*
!media/.gitkeep
```

Content of `media/.gitkeep`: leave the file empty.

- [ ] **Step 5: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created, `package-lock.json` created, no errors.

- [ ] **Step 6: Verify install**

Run: `node -e "require('@whiskeysockets/baileys'); require('@hapi/boom'); require('pino'); require('qrcode-terminal'); require('dotenv'); console.log('ok')"`
Expected: prints `ok` with no errors.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json .gitignore .env.example media/.gitkeep
git commit -m "chore: scaffold Node project and dependencies"
```

---

### Task 2: `src/config.js` — environment config loader

**Files:**
- Create: `src/config.js`
- Test: `test/config.test.js`

**Interfaces:**
- Consumes: `process.env` (via `dotenv`), `fs.existsSync`.
- Produces: `loadConfig()` — no arguments, reads `process.env` at call time, returns `{ targetGroupId: string, welcomeText: string, welcomeVideoPath: string, minDelayMs: number, maxDelayMs: number }`. Throws `Error` with a Portuguese message if required vars are missing, the video path doesn't exist on disk, or the delay bounds are invalid (`NaN`, negative, or `minDelayMs > maxDelayMs`). Later tasks (`src/index.js`, `src/sendWelcome.js`) call `loadConfig()` once at startup and read these fields.

- [ ] **Step 1: Write the failing tests**

Create `test/config.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadConfig } = require('../src/config');

const REAL_FILE = __filename; // any file that actually exists on disk
const ENV_KEYS = ['TARGET_GROUP_ID', 'WELCOME_TEXT', 'WELCOME_VIDEO_PATH', 'MIN_DELAY_MS', 'MAX_DELAY_MS'];

function withEnv(vars, fn) {
  const original = {};
  for (const key of ENV_KEYS) original[key] = process.env[key];
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, vars);
  try {
    return fn();
  } finally {
    for (const key of ENV_KEYS) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
}

test('loadConfig returns parsed config when all vars are valid', () => {
  withEnv(
    {
      TARGET_GROUP_ID: '123-456@g.us',
      WELCOME_TEXT: 'Bem-vindo!',
      WELCOME_VIDEO_PATH: REAL_FILE,
      MIN_DELAY_MS: '1000',
      MAX_DELAY_MS: '2000',
    },
    () => {
      const config = loadConfig();
      assert.deepEqual(config, {
        targetGroupId: '123-456@g.us',
        welcomeText: 'Bem-vindo!',
        welcomeVideoPath: REAL_FILE,
        minDelayMs: 1000,
        maxDelayMs: 2000,
      });
    }
  );
});

test('loadConfig applies default delays when MIN_DELAY_MS/MAX_DELAY_MS are absent', () => {
  withEnv(
    {
      TARGET_GROUP_ID: '123-456@g.us',
      WELCOME_TEXT: 'Bem-vindo!',
      WELCOME_VIDEO_PATH: REAL_FILE,
    },
    () => {
      const config = loadConfig();
      assert.equal(config.minDelayMs, 30000);
      assert.equal(config.maxDelayMs, 90000);
    }
  );
});

test('loadConfig throws when TARGET_GROUP_ID is missing', () => {
  withEnv(
    { WELCOME_TEXT: 'Bem-vindo!', WELCOME_VIDEO_PATH: REAL_FILE },
    () => {
      assert.throws(() => loadConfig(), /TARGET_GROUP_ID/);
    }
  );
});

test('loadConfig throws when the video file does not exist on disk', () => {
  const missingPath = path.join(__dirname, 'does-not-exist.mp4');
  withEnv(
    {
      TARGET_GROUP_ID: '123-456@g.us',
      WELCOME_TEXT: 'Bem-vindo!',
      WELCOME_VIDEO_PATH: missingPath,
    },
    () => {
      assert.throws(() => loadConfig(), /não encontrado/);
    }
  );
});

test('loadConfig throws when MAX_DELAY_MS is less than MIN_DELAY_MS', () => {
  withEnv(
    {
      TARGET_GROUP_ID: '123-456@g.us',
      WELCOME_TEXT: 'Bem-vindo!',
      WELCOME_VIDEO_PATH: REAL_FILE,
      MIN_DELAY_MS: '5000',
      MAX_DELAY_MS: '1000',
    },
    () => {
      assert.throws(() => loadConfig(), /inválid/);
    }
  );
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/config.test.js`
Expected: FAIL — `Cannot find module '../src/config'`.

- [ ] **Step 3: Implement `src/config.js`**

```js
const fs = require('node:fs');
require('dotenv').config();

function loadConfig() {
  const targetGroupId = process.env.TARGET_GROUP_ID;
  const welcomeText = process.env.WELCOME_TEXT;
  const welcomeVideoPath = process.env.WELCOME_VIDEO_PATH;
  const minDelayMs = Number(process.env.MIN_DELAY_MS ?? 30000);
  const maxDelayMs = Number(process.env.MAX_DELAY_MS ?? 90000);

  const missing = [];
  if (!targetGroupId) missing.push('TARGET_GROUP_ID');
  if (!welcomeText) missing.push('WELCOME_TEXT');
  if (!welcomeVideoPath) missing.push('WELCOME_VIDEO_PATH');
  if (missing.length > 0) {
    throw new Error(`Variáveis de ambiente faltando: ${missing.join(', ')}`);
  }

  if (!fs.existsSync(welcomeVideoPath)) {
    throw new Error(`Arquivo de vídeo não encontrado: ${welcomeVideoPath}`);
  }

  if (
    Number.isNaN(minDelayMs) ||
    Number.isNaN(maxDelayMs) ||
    minDelayMs < 0 ||
    maxDelayMs < minDelayMs
  ) {
    throw new Error(
      'MIN_DELAY_MS/MAX_DELAY_MS inválidos: precisam ser números, MIN >= 0 e MAX >= MIN'
    );
  }

  return { targetGroupId, welcomeText, welcomeVideoPath, minDelayMs, maxDelayMs };
}

module.exports = { loadConfig };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/config.test.js`
Expected: PASS, 5 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/config.js test/config.test.js
git commit -m "feat: add env config loader with validation"
```

---

### Task 3: `src/welcomeHandler.js` — pure event filter

**Files:**
- Create: `src/welcomeHandler.js`
- Test: `test/welcomeHandler.test.js`

**Interfaces:**
- Consumes: nothing external — pure function.
- Produces: `getWelcomeTargets(event, targetGroupId)` where `event` is shaped like Baileys' `group-participants.update` payload (`{ id: string, participants: string[], action: string }`) and `targetGroupId` is a string. Returns `string[]` of JIDs to welcome (empty array if nothing matches). `src/index.js` (Task 5) calls this directly inside its `group-participants.update` listener.

- [ ] **Step 1: Write the failing tests**

Create `test/welcomeHandler.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { getWelcomeTargets } = require('../src/welcomeHandler');

const TARGET = '123-456@g.us';
const OTHER = '999-999@g.us';

test('ignores events from a group that is not the target group', () => {
  const event = { id: OTHER, action: 'add', participants: ['5511999999999@s.whatsapp.net'] };
  assert.deepEqual(getWelcomeTargets(event, TARGET), []);
});

test('ignores non-add actions on the target group', () => {
  const remove = { id: TARGET, action: 'remove', participants: ['5511999999999@s.whatsapp.net'] };
  const promote = { id: TARGET, action: 'promote', participants: ['5511999999999@s.whatsapp.net'] };
  assert.deepEqual(getWelcomeTargets(remove, TARGET), []);
  assert.deepEqual(getWelcomeTargets(promote, TARGET), []);
});

test('returns the participant JID when one person joins the target group', () => {
  const event = { id: TARGET, action: 'add', participants: ['5511999999999@s.whatsapp.net'] };
  assert.deepEqual(getWelcomeTargets(event, TARGET), ['5511999999999@s.whatsapp.net']);
});

test('returns all participant JIDs when multiple people join at once', () => {
  const event = {
    id: TARGET,
    action: 'add',
    participants: ['5511999999999@s.whatsapp.net', '5511888888888@s.whatsapp.net'],
  };
  assert.deepEqual(getWelcomeTargets(event, TARGET), [
    '5511999999999@s.whatsapp.net',
    '5511888888888@s.whatsapp.net',
  ]);
});

test('returns an empty array for a malformed/empty event', () => {
  assert.deepEqual(getWelcomeTargets(null, TARGET), []);
  assert.deepEqual(getWelcomeTargets({}, TARGET), []);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/welcomeHandler.test.js`
Expected: FAIL — `Cannot find module '../src/welcomeHandler'`.

- [ ] **Step 3: Implement `src/welcomeHandler.js`**

```js
function getWelcomeTargets(event, targetGroupId) {
  if (!event || event.id !== targetGroupId) return [];
  if (event.action !== 'add') return [];
  return event.participants || [];
}

module.exports = { getWelcomeTargets };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/welcomeHandler.test.js`
Expected: PASS, 5 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/welcomeHandler.js test/welcomeHandler.test.js
git commit -m "feat: add pure filter for group-participants.update events"
```

---

### Task 4: `src/sendWelcome.js` — delayed DM sender

**Files:**
- Create: `src/sendWelcome.js`
- Test: `test/sendWelcome.test.js`

**Interfaces:**
- Consumes: a `sock`-shaped object with an async `sendMessage(jid, content)` method (the real Baileys socket in production; a fake in tests).
- Produces: `sendWelcome(sock, jid, options)` where `options = { videoPath: string, text: string, minDelayMs: number, maxDelayMs: number }`. Returns a Promise that always resolves (never rejects — send failures are caught and logged internally). `src/index.js` (Task 5) calls this once per JID returned by `getWelcomeTargets`.

- [ ] **Step 1: Write the failing tests**

Create `test/sendWelcome.test.js`:

```js
const test = require('node:test');
const assert = require('node:assert/strict');
const { sendWelcome } = require('../src/sendWelcome');

function fakeSock(sendMessageImpl) {
  const calls = [];
  return {
    calls,
    sendMessage: async (jid, content) => {
      calls.push({ jid, content });
      return sendMessageImpl ? sendMessageImpl(jid, content) : undefined;
    },
  };
}

test('sends video+caption to the given jid with the configured content', async () => {
  const sock = fakeSock();
  await sendWelcome(sock, '5511999999999@s.whatsapp.net', {
    videoPath: './media/welcome.mp4',
    text: 'Bem-vindo!',
    minDelayMs: 0,
    maxDelayMs: 0,
  });

  assert.equal(sock.calls.length, 1);
  assert.equal(sock.calls[0].jid, '5511999999999@s.whatsapp.net');
  assert.deepEqual(sock.calls[0].content, {
    video: { url: './media/welcome.mp4' },
    caption: 'Bem-vindo!',
  });
});

test('waits at least minDelayMs before sending', async () => {
  const sock = fakeSock();
  const start = Date.now();
  await sendWelcome(sock, '5511999999999@s.whatsapp.net', {
    videoPath: './media/welcome.mp4',
    text: 'Bem-vindo!',
    minDelayMs: 50,
    maxDelayMs: 50,
  });
  assert.ok(Date.now() - start >= 50);
});

test('catches a sendMessage failure without throwing', async () => {
  const sock = fakeSock(() => {
    throw new Error('número bloqueou o bot');
  });

  await assert.doesNotReject(
    sendWelcome(sock, '5511999999999@s.whatsapp.net', {
      videoPath: './media/welcome.mp4',
      text: 'Bem-vindo!',
      minDelayMs: 0,
      maxDelayMs: 0,
    })
  );
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test test/sendWelcome.test.js`
Expected: FAIL — `Cannot find module '../src/sendWelcome'`.

- [ ] **Step 3: Implement `src/sendWelcome.js`**

```js
function randomDelay(minDelayMs, maxDelayMs) {
  return minDelayMs + Math.floor(Math.random() * (maxDelayMs - minDelayMs + 1));
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function sendWelcome(sock, jid, options) {
  const { videoPath, text, minDelayMs, maxDelayMs } = options;

  await wait(randomDelay(minDelayMs, maxDelayMs));

  try {
    await sock.sendMessage(jid, {
      video: { url: videoPath },
      caption: text,
    });
    console.log(`[welcome] mensagem enviada para ${jid}`);
  } catch (err) {
    console.error(`[welcome] falha ao enviar para ${jid}:`, err.message);
  }
}

module.exports = { sendWelcome };
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test test/sendWelcome.test.js`
Expected: PASS, 3 tests passing.

- [ ] **Step 5: Commit**

```bash
git add src/sendWelcome.js test/sendWelcome.test.js
git commit -m "feat: add delayed welcome DM sender with error isolation"
```

---

### Task 5: `src/index.js` — entry point (Baileys connection + wiring)

**Files:**
- Create: `src/index.js`

**Interfaces:**
- Consumes: `loadConfig()` from `src/config.js` (Task 2), `getWelcomeTargets(event, targetGroupId)` from `src/welcomeHandler.js` (Task 3), `sendWelcome(sock, jid, options)` from `src/sendWelcome.js` (Task 4).
- Produces: running process; no exports consumed elsewhere. Not unit-testable per spec (requires a real WhatsApp connection) — verified with a syntax check and manual QR-scan test.

- [ ] **Step 1: Implement `src/index.js`**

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

const AUTH_DIR = './auth';

async function verifyTargetGroup(sock, targetGroupId) {
  const groups = await sock.groupFetchAllParticipating();
  if (!groups[targetGroupId]) {
    console.warn(
      `[bot] AVISO: TARGET_GROUP_ID (${targetGroupId}) não corresponde a nenhum grupo em que este número participa.`
    );
  }
}

async function start() {
  const config = loadConfig();
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const { version } = await fetchLatestBaileysVersion();

  const sock = makeWASocket({
    version,
    auth: state,
    logger: pino({ level: 'silent' }),
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr) {
      qrcodeTerminal.generate(qr, { small: true });
      console.log('[bot] Escaneie o QR Code acima com o WhatsApp.');
    }

    if (connection === 'close') {
      const statusCode =
        lastDisconnect?.error instanceof Boom
          ? lastDisconnect.error.output?.statusCode
          : undefined;
      const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

      if (shouldReconnect) {
        console.log('[bot] Conexão caiu, reconectando...');
        start().catch((err) => console.error('[bot] Erro ao reconectar:', err));
      } else {
        console.error(
          '[bot] Sessão desconectada (logout). Apague ./auth e escaneie o QR novamente.'
        );
      }
    } else if (connection === 'open') {
      console.log('[bot] Conectado ao WhatsApp com sucesso.');
      verifyTargetGroup(sock, config.targetGroupId).catch((err) => {
        console.error('[bot] Erro ao verificar grupo-alvo:', err.message);
      });
    }
  });

  sock.ev.on('group-participants.update', (event) => {
    const targets = getWelcomeTargets(event, config.targetGroupId);
    for (const jid of targets) {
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

start().catch((err) => {
  console.error('[bot] Erro fatal ao iniciar:', err);
  process.exit(1);
});

module.exports = { start };
```

- [ ] **Step 2: Syntax-check the file**

Run: `node --check src/index.js`
Expected: no output, exit code 0.

- [ ] **Step 3: Manual smoke test**

This step needs a real `.env` and a real video file, so it's done by the user, not automated:
1. Copy `.env.example` to `.env` and fill in a placeholder `TARGET_GROUP_ID` (any value — it just needs to exist) plus `WELCOME_TEXT` and `WELCOME_VIDEO_PATH` pointing at any small `.mp4` dropped into `media/`.
2. Run `npm start`.
3. Confirm a QR code prints in the terminal and scanning it with WhatsApp (Linked Devices) reaches `[bot] Conectado ao WhatsApp com sucesso.`.
4. Stop with Ctrl+C, run `npm start` again, and confirm it reconnects **without** showing a new QR code (session persisted in `./auth/`).

- [ ] **Step 4: Commit**

```bash
git add src/index.js
git commit -m "feat: wire Baileys connection, reconnection, and welcome pipeline"
```

---

### Task 6: `scripts/list-groups.js` — group ID discovery utility

**Files:**
- Create: `scripts/list-groups.js`

**Interfaces:**
- Consumes: same Baileys auth session in `./auth/` as `src/index.js` (reuses it — no separate login needed if already scanned).
- Produces: running standalone script; prints group names + IDs to stdout, then exits. Not unit-testable (requires a real connection) — verified with a syntax check and manual run.

- [ ] **Step 1: Implement `scripts/list-groups.js`**

```js
const { default: makeWASocket, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const pino = require('pino');
const qrcodeTerminal = require('qrcode-terminal');

const AUTH_DIR = './auth';

async function listGroups() {
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
  const sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }) });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, qr } = update;

    if (qr) {
      qrcodeTerminal.generate(qr, { small: true });
      console.log('Escaneie o QR Code acima com o WhatsApp.');
    }

    if (connection === 'open') {
      const groups = await sock.groupFetchAllParticipating();
      console.log('\nGrupos/comunidades encontrados:\n');
      for (const [id, group] of Object.entries(groups)) {
        console.log(`${group.subject}  ->  ${id}`);
      }
      process.exit(0);
    }
  });
}

listGroups().catch((err) => {
  console.error('Erro:', err);
  process.exit(1);
});
```

- [ ] **Step 2: Syntax-check the file**

Run: `node --check scripts/list-groups.js`
Expected: no output, exit code 0.

- [ ] **Step 3: Manual smoke test**

Run `npm run list-groups` after already having a valid `./auth/` session (from Task 5's smoke test) and confirm it prints a list of group names and IDs, including the real community's main group — this ID is the real `TARGET_GROUP_ID` to put in `.env`.

- [ ] **Step 4: Commit**

```bash
git add scripts/list-groups.js
git commit -m "feat: add script to discover WhatsApp group IDs"
```

---

### Task 7: Update root README with run/deploy instructions

**Files:**
- Modify: `README.md`

**Interfaces:**
- None — documentation only.

- [ ] **Step 1: Replace the "Status" line and "Próximos passos" section**

In `README.md`, change line 3 from:

```
Status: **spec aprovada, aguardando plano de implementação.**
```

to:

```
Status: **implementado, testado localmente. Falta descobrir o TARGET_GROUP_ID real e fazer o deploy.**
```

Replace the `## Próximos passos` section (lines 27-39) with:

```markdown
## Como rodar localmente

1. `npm install`
2. Copie `.env.example` para `.env` e preencha `WELCOME_TEXT` e
   `WELCOME_VIDEO_PATH` (coloque o vídeo em `media/`). Deixe
   `TARGET_GROUP_ID` com um valor qualquer por enquanto.
3. `npm start` — escaneie o QR Code impresso no terminal com o WhatsApp
   (Aparelhos conectados). A sessão fica salva em `./auth/`.
4. Com o bot conectado, rode `npm run list-groups` num outro terminal para
   listar todos os grupos/comunidades do número logado e achar o ID do
   grupo principal da comunidade certa.
5. Atualize `TARGET_GROUP_ID` no `.env` com o ID encontrado e reinicie
   (`npm start`).
6. Peça para alguém entrar no grupo principal da comunidade e confirme que
   a DM com vídeo + texto chega.

## Testes automatizados

`npm test` roda os testes unitários de `src/config.js`,
`src/welcomeHandler.js` e `src/sendWelcome.js`. A conexão real com o
WhatsApp (QR Code, envio efetivo) só é validável manualmente — ver seção
acima.

## Deploy no VPS

1. Instale Node.js no VPS (mesma versão major usada localmente).
2. Envie os arquivos do projeto (exceto `node_modules/`, `auth/`, `.env` —
   já cobertos pelo `.gitignore`).
3. Rode `npm install --production` no VPS.
4. Crie o `.env` no VPS com o `TARGET_GROUP_ID` já descoberto.
5. Rode `npm start` uma vez via SSH interativo para escanear o QR Code.
6. Depois de conectado, mate o processo e suba com pm2:
   `pm2 start src/index.js --name bot-wpp-labuu` e `pm2 save`.
```

- [ ] **Step 2: Review the rendered file**

Run: `node -e "console.log(require('fs').readFileSync('README.md', 'utf8'))"` and read through it to confirm there are no leftover references to "aguardando plano" or stale next-steps.

- [ ] **Step 3: Commit**

```bash
git add README.md
git commit -m "docs: update README with run, test, and deploy instructions"
```
