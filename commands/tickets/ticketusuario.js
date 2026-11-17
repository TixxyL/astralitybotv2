const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { getTicket } = require('../../utils/database');
const { isTicketStaff } = require('../../utils/permissions');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ticketusuario')
    .setDescription('Agrega o quita a alguien del ticket actual')
    .addStringOption((option) => option.setName('accion').setDescription('¿Qué quieres hacer?').setRequired(true)
      .addChoices({ name: 'Agregar al ticket', value: 'add' }, { name: 'Quitar del ticket', value: 'remove' }))
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  async execute(interaction) {
    if (!isTicketStaff(interaction)) return interaction.reply(ui.error('Solo staff', 'Solo el staff puede usar este comando.', { ephemeral: true }));
    const ticket = getTicket(interaction.channelId);
    if (!ticket || ticket.status !== 'open') return interaction.reply(ui.error('No es un ticket abierto', 'Usa este comando dentro de un ticket abierto.', { ephemeral: true }));
    const user = interaction.options.getUser('usuario');
    const action = interaction.options.getString('accion');
    if (action === 'remove' && user.id === ticket.ownerId) {
      return interaction.reply(ui.error('No se puede', 'No puedes quitar a quien abrió el ticket; ciérralo en su lugar.', { ephemeral: true }));
    }
    if (action === 'add') {
      await interaction.channel.permissionOverwrites.edit(user.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true });
      await interaction.reply(ui.message(ui.card(colors.success).text(`➕ ${user} fue agregado al ticket por ${interaction.user}.`), { allowedMentions: { users: [user.id] } }));
    } else {
      await interaction.channel.permissionOverwrites.delete(user.id).catch(() => {});
      await interaction.reply(ui.message(ui.card(colors.warning).text(`➖ ${user} fue quitado del ticket por ${interaction.user}.`)));
    }
  },
};
