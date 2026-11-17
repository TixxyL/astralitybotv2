const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { isAdmin } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('apagar')
    .setDescription('Apaga el bot (solo admins)')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction, client) {
    const hasAccess = isAdmin(interaction.user.id) || interaction.member?.permissions.has(PermissionFlagsBits.Administrator);
    await logModAction({ guild: interaction.guild, action: 'shutdown', moderator: interaction.user, extra: hasAccess ? 'Autorizado' : 'Intento sin permisos' });
    if (!hasAccess) return interaction.reply(ui.error('Permisos insuficientes', 'No puedes apagar el bot. Este intento quedó registrado.', { ephemeral: true }));
    await interaction.reply(ui.warning('Apagando el bot', 'Se apagará en unos segundos. En el hosting tendrás que encenderlo de nuevo.'));
    setTimeout(() => process.kill(process.pid, 'SIGTERM'), 1500);
  },
};
