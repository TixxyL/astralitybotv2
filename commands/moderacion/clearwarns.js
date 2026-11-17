const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const { clearWarnings } = require('../../utils/database');
const { modCard } = require('../../src/ui/moderation');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clearwarns')
    .setDescription('Elimina todas las advertencias de un usuario')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a limpiar').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ModerateMembers))) return;
    const user = interaction.options.getUser('usuario');
    const removed = clearWarnings(interaction.guild.id, user.id);
    await interaction.reply(modCard({
      emoji: '🧾', title: 'Advertencias limpiadas', target: user, moderator: interaction.user, color: colors.success,
      fields: [['Eliminadas', String(removed)]],
    }));
    await logModAction({ guild: interaction.guild, action: 'clearwarns', moderator: interaction.user, target: user, extra: `${removed} advertencia(s) eliminadas` });
  },
};
