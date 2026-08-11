const fs = require('node:fs');
const path = require('node:path');

// Ponto e vírgula como delimitador (não vírgula): é o separador padrão que o
// Excel em configuração de idioma português/Brasil espera para reconhecer as
// colunas automaticamente ao abrir o arquivo.
const CSV_DELIMITER = ';';
const CSV_HEADER = ['jid', 'perfil', 'resposta_1', 'resposta_2', 'resposta_3', 'data_hora'].join(
  CSV_DELIMITER
) + '\n';

function csvEscape(value) {
  const str = String(value ?? '');
  if (new RegExp(`["${CSV_DELIMITER}\n]`).test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

// Horário de Brasília não observa mais horário de verão desde 2019, então um
// deslocamento fixo de -3h é seguro (sem precisar de tabela de fuso/DST).
const BRAZIL_UTC_OFFSET_MS = -3 * 60 * 60 * 1000;

// Formata a data/hora (armazenada em ISO 8601/UTC) como dd/mm/aaaa hh:mm:ss no
// horário de Brasília, pra ficar legível ao abrir a planilha - o formato ISO
// original fica só no estado interno da conversa, nunca é o que aparece no
// CSV. Usa um deslocamento fixo em vez do fuso horário do sistema operacional
// porque o bot pode rodar num VPS configurado em UTC, não no fuso do usuário.
function formatDataHora(isoString) {
  const data = new Date(isoString);
  if (Number.isNaN(data.getTime())) return isoString;
  const local = new Date(data.getTime() + BRAZIL_UTC_OFFSET_MS);
  const pad = (n) => String(n).padStart(2, '0');
  return (
    `${pad(local.getUTCDate())}/${pad(local.getUTCMonth() + 1)}/${local.getUTCFullYear()} ` +
    `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}:${pad(local.getUTCSeconds())}`
  );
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
          csvEscape(formatDataHora(record.data_hora)),
        ].join(CSV_DELIMITER) + '\n';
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
