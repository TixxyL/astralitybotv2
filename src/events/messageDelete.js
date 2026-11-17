const { Events } = require('discord.js');
const { logMessageDelete } = require('../../utils/logger');

module.exports = {
  name: Events.MessageDelete,
  execute: (message) => logMessageDelete(message),
};
