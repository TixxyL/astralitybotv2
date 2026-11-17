const { Events } = require('discord.js');
const { handleInviteCreate } = require('../../utils/invites');

module.exports = {
  name: Events.InviteCreate,
  execute: (invite) => handleInviteCreate(invite),
};
