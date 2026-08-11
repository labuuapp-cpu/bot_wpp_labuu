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
