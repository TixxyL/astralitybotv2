const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { getWarnings } = require('../../utils/database');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('warnings')
    .setDescription('Muestra las advertencias de un usuario')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a consultar').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ModerateMembers))) return;
    const user = interaction.options.getUser('usuario');
    const warns = getWarnings(interaction.guild.id, user.id);
    const list = warns.length
      ? warns.slice(-15).reverse().map((warn) => `**#${warn.id}** · ${ui.ts(warn.timestamp)} · por <@${warn.moderatorId}>\n> ${ui.truncate(warn.reason, 200)}`).join('\n')
      : 'Este usuario no tiene advertencias. ✨';
    const built = ui.card(warns.length ? colors.warning : colors.success)
      .section(`### ⚠️ Advertencias de ${user.username}\n**Total:** ${warns.length}`, { thumbnail: user.displayAvatarURL({ size: 128, extension: 'png' }) })
      .separator()
      .text(ui.truncate(list, 3500));
    if (warns.length > 15) built.footer('Mostrando las 15 más recientes.');
    await interaction.reply(ui.message(built, { ephemeral: true }));
  },
};
