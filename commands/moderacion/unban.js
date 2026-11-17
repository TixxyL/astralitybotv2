const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Quita el baneo a un usuario')
    .addStringOption((option) => option.setName('usuario_id').setDescription('ID del usuario baneado').setRequired(true))
    .addStringOption((option) => option.setName('razon').setDescription('Razón del desbaneo').setMaxLength(400))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.BanMembers))) return;
    const userId = interaction.options.getString('usuario_id').trim();
    const reason = interaction.options.getString('razon') || 'Sin razón especificada';
    if (!/^\d{15,21}$/.test(userId)) return interaction.reply(ui.error('ID inválido', 'Escribe el ID numérico del usuario.', { ephemeral: true }));
    await interaction.deferReply();
    try {
      const user = await interaction.guild.members.unban(userId, `${reason} · por ${interaction.user.tag}`);
      await ui.respond(interaction, ui.message(ui.card(colors.success).text(`### 🔓 Usuario desbaneado\n${ui.fields([
        ['Usuario', `<@${userId}>${user?.username ? ` (${user.username})` : ''}`],
        ['Razón', reason],
        ['Moderador', `${interaction.user}`],
      ])}`)));
      await logModAction({ guild: interaction.guild, action: 'unban', moderator: interaction.user, target: user || { id: userId }, reason });
    } catch {
      await ui.respond(interaction, ui.error('No se pudo desbanear', 'No existe un baneo para ese ID.'));
    }
  },
};
