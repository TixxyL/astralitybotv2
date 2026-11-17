const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { getOpenTickets } = require('../../utils/database');
const tickets = require('../../src/features/tickets');
const ui = require('../../src/ui/components');
const { colors, icons } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tickets')
    .setDescription('Lista los tickets abiertos del servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageChannels))) return;
    const open = getOpenTickets(interaction.guild.id).filter((ticket) => interaction.guild.channels.cache.has(ticket.channelId));
    const list = open.length
      ? open.slice(0, 25).map((ticket) => `${tickets.ticketNumber(ticket.id)} · <#${ticket.channelId}> · <@${ticket.ownerId}> · ${tickets.typeLabel(ticket)}\n` +
        `-# Abierto ${ui.ts(ticket.createdAt)} · ${ticket.claimedBy ? `atiende <@${ticket.claimedBy}>` : 'sin reclamar'} · última actividad ${ui.ts(ticket.lastActivityAt || ticket.createdAt)}`).join('\n')
      : 'No hay tickets abiertos. 🎉';
    const built = ui.card(colors.primary).text(`### ${icons.ticket} Tickets abiertos (${open.length})`).separator().text(ui.truncate(list, 3600));
    if (open.length > 25) built.footer('Mostrando los 25 más antiguos.');
    await interaction.reply(ui.message(built, { ephemeral: true }));
  },
};
