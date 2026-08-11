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
        // BOM UTF-8 no início do arquivo para que o Excel no Windows reconheça
        // a codificação e exiba corretamente os acentos do português.
        fs.writeFileSync(responsesFile, '\u{FEFF}' + CSV_HEADER + row);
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
