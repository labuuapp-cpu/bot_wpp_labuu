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
