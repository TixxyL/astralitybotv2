const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const { addWarning, getWarnings } = require('../../utils/database');
const ui = require('../../src/ui/components');
const { modCard, sanctionDm } = require('../../src/ui/moderation');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Advierte a un usuario y guarda el registro')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a advertir').setRequired(true))
    .addStringOption((option) => option.setName('razon').setDescription('Razón de la advertencia').setRequired(true).setMaxLength(400))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ModerateMembers))) return;
    const user = interaction.options.getUser('usuario');
    const reason = interaction.options.getString('razon');
    if (user.bot) return interaction.reply(ui.error('No se puede', 'No puedes advertir a un bot.', { ephemeral: true }));
    await interaction.deferReply();

    const entry = addWarning(interaction.guild.id, user.id, interaction.user.id, reason);
    const total = getWarnings(interaction.guild.id, user.id).length;
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (member) {
      await member.send(sanctionDm({
        emoji: '⚠️', title: `Recibiste una advertencia en ${interaction.guild.name}`, guild: interaction.guild, color: colors.warning,
        fields: [['Razón', reason], ['Advertencia', `#${entry.id} (llevas ${total})`]],
      })).catch(() => {});
    }
    await ui.respond(interaction, modCard({
      emoji: '⚠️', title: 'Advertencia registrada', target: user, moderator: interaction.user, color: colors.warning,
      fields: [['Razón', reason], ['Total de advertencias', String(total)]],
    }));
    await logModAction({ guild: interaction.guild, action: 'warn', moderator: interaction.user, target: user, reason, extra: `Total de advertencias: ${total}` });
  },
};
