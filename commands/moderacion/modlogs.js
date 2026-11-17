const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const ui = require('../../src/ui/components');
const { buildHistory } = require('./history');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('modlogs')
    .setDescription('Muestra el historial de moderación de un usuario')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a consultar').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ModerateMembers))) return;
    const user = interaction.options.getUser('usuario');
    await interaction.reply(ui.message(buildHistory(interaction.guild, user), { ephemeral: true }));
  },
};
