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
