const { Events } = require('discord.js');
const { handleInviteDelete } = require('../../utils/invites');

module.exports = {
  name: Events.InviteDelete,
  execute: (invite) => handleInviteDelete(invite),
};
