const { Events } = require('discord.js');
const { logMemberLeave } = require('../../utils/logger');

module.exports = {
  name: Events.GuildMemberRemove,
  execute: (member) => logMemberLeave(member),
};
