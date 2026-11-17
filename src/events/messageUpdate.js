const { Events } = require('discord.js');
const { logMessageEdit } = require('../../utils/logger');

module.exports = {
  name: Events.MessageUpdate,
  execute: (oldMessage, newMessage) => logMessageEdit(oldMessage, newMessage),
};
