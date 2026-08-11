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

const AUTH_DIR = './auth';

// Declarado fora de start() para sobreviver a reconexões (start() é chamado
// recursivamente a cada reconexão, o que recriaria um Set local a cada vez).
const welcomedJids = new Set();

// Mesmo motivo do welcomedJids acima: declarado fora de start() para
// sobreviver a reconexões. Evita reprocessar uma mensagem cujo evento o
// Baileys reentregue (fila offline, retry/placeholder fetch, reconexão),
// o que corromperia silenciosamente o estado/CSV ao processar a mesma
// resposta duas vezes.
const processedMsgIds = new Set();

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
        start().catch((err) => {
          console.error('[bot] Erro ao reconectar:', err);
          process.exit(1);
        });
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

  sock.ev.on('messages.upsert', async (upsert) => {
    const messages = upsert.messages || [];
    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;

      try {
        const jid = msg.key.remoteJid;
        if (!jid || jid.endsWith('@g.us')) continue;

        const msgId = msg.key.id;
        if (!msgId || processedMsgIds.has(msgId)) continue;
        processedMsgIds.add(msgId);

        const texto = (msg.message.conversation || msg.message.extendedTextMessage?.text)?.trim();
        if (!texto) continue;

        const state = loadState(jid);
        if (!state || state.step === 'concluido') continue;

        const { novoEstado, mensagemParaEnviar, registroCompleto } = processAnswer(state, texto);

        // Envia primeiro e só persiste estado/CSV se o envio for confirmado -
        // assim, se o envio falhar, a pessoa permanece na etapa atual e pode
        // tentar novamente, em vez de avançar sem ter recebido a próxima pergunta.
        await sock.sendMessage(jid, { text: mensagemParaEnviar });

        saveState(jid, novoEstado);
        if (registroCompleto) {
          appendResponse(jid, registroCompleto);
        }
      } catch (err) {
        console.error('[bot] Erro ao processar mensagem de qualificação:', err.message);
        continue;
      }
    }
  });
}

start().catch((err) => {
  console.error('[bot] Erro fatal ao iniciar:', err);
  process.exit(1);
});

module.exports = { start };
