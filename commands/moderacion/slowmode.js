const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('slowmode')
    .setDescription('Configura el modo lento del canal actual')
    .addIntegerOption((option) => option.setName('segundos').setDescription('0 para desactivar, máximo 21600').setMinValue(0).setMaxValue(21600).setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageChannels))) return;
    const seconds = interaction.options.getInteger('segundos');
    await interaction.channel.setRateLimitPerUser(seconds, `Configurado por ${interaction.user.tag}`);
    await interaction.reply(seconds
      ? ui.success('Modo lento activado', `Cada persona puede escribir una vez cada **${seconds} segundos**.`)
      : ui.success('Modo lento desactivado', 'Este canal ya no tiene intervalo entre mensajes.'));
    await logModAction({ guild: interaction.guild, action: 'slowmode', moderator: interaction.user, extra: `Canal: ${interaction.channel}; segundos: ${seconds}` });
  },
};
