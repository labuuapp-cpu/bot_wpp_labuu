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
