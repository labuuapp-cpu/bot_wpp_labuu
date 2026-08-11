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
