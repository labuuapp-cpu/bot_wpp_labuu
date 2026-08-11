function getWelcomeTargets(event, targetGroupId) {
  if (!event || event.id !== targetGroupId) return [];
  if (event.action !== 'add') return [];
  return event.participants || [];
}

module.exports = { getWelcomeTargets };
