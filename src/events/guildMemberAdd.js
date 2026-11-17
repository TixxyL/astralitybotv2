const { Events } = require('discord.js');
const config = require('../../config');
const { getGuildSettings } = require('../../utils/database');
const { processMemberJoin } = require('../../utils/invites');
const { logMemberJoin } = require('../../utils/logger');
const welcome = require('../features/welcome');
const ui = require('../ui/components');
const { colors } = require('../ui/theme');

module.exports = {
  name: Events.GuildMemberAdd,
  async execute(member, client) {
    const invite = await processMemberJoin(member);
    await logMemberJoin(member, client, invite);
    await welcome.onMemberJoin(member);

    // Anuncio de invitaciones (quien invito a quien).
    const settings = getGuildSettings(member.guild.id, config.defaultGuildSettings);
    const channel = member.guild.channels.cache.get(settings.inviteChannelId);
    if (!channel?.isTextBased()) return;
    const inviter = invite?.inviterId ? `<@${invite.inviterId}>` : null;
    const text = inviter
      ? `📥 **${member.user.username}** entró invitado por ${inviter}, que ya lleva **${invite.total} invitación${invite.total === 1 ? '' : 'es'}**.`
      : `📥 **${member.user.username}** entró al servidor. No se pudo identificar la invitación.`;
    await channel.send(ui.message(ui.card(colors.primary).text(text), { allowedMentions: { parse: [] } }))
      .catch((error) => console.error('[INVITES] No se pudo publicar la entrada:', error.message));
  },
};
