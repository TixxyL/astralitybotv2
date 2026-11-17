const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { getTicketRatingStats } = require('../../utils/database');
const ui = require('../../src/ui/components');
const { colors, icons } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticketratings')
    .setDescription('Muestra las calificaciones del staff en tickets')
    .addUserOption((option) => option.setName('staff').setDescription('Staff específico (opcional)'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageChannels))) return;
    const staff = interaction.options.getUser('staff');
    const stats = getTicketRatingStats(interaction.guild.id, staff?.id);
    const medals = ['🥇', '🥈', '🥉'];
    const list = stats.length
      ? stats.map((entry, index) => `${medals[index] || '▫️'} <@${entry.staffId}> · **${entry.average}/5** ${icons.star}\n-# ${ui.bar(entry.average / 5, 10)} · ${entry.total} valoración(es) · ${entry.fiveStars} de 5 estrellas`).join('\n')
      : 'Todavía no hay calificaciones registradas.';
    await interaction.reply(ui.message(ui.card(colors.warning).text(`### ${icons.star} Calificaciones de tickets`).separator().text(ui.truncate(list, 3600))));
  },
};
