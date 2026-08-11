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
