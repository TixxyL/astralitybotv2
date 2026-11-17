const { Events } = require('discord.js');
const tickets = require('../features/tickets');
const automod = require('../features/automod');

module.exports = {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.guild || message.author.bot) return;
    tickets.onMessage(message);
    await automod.onMessage(message);
  },
};
