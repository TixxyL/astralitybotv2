const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');
const { modCard, sanctionDm } = require('../../src/ui/moderation');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Banea a un usuario del servidor')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a banear').setRequired(true))
    .addStringOption((option) => option.setName('razon').setDescription('Razón del baneo').setMaxLength(400))
    .addIntegerOption((option) => option.setName('borrar_mensajes').setDescription('Días de mensajes a borrar (0-7)').setMinValue(0).setMaxValue(7))
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.BanMembers))) return;
    const user = interaction.options.getUser('usuario');
    const reason = interaction.options.getString('razon') || 'Sin razón especificada';
    const deleteDays = interaction.options.getInteger('borrar_mensajes') || 0;
    if (user.id === interaction.user.id) return interaction.reply(ui.error('No puedes hacer eso', 'No puedes banearte a ti mismo.', { ephemeral: true }));

    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (member && !member.bannable) {
      return interaction.reply(ui.error('No se pudo banear', 'Su rol es igual o superior al mío.', { ephemeral: true }));
    }
    await interaction.deferReply();
    if (member) {
      await member.send(sanctionDm({ emoji: '🔨', title: `Fuiste baneado de ${interaction.guild.name}`, guild: interaction.guild, fields: [['Razón', reason]] })).catch(() => {});
    }
    await interaction.guild.members.ban(user.id, { reason: `${reason} · por ${interaction.user.tag}`, deleteMessageSeconds: deleteDays * 86400 });
    await ui.respond(interaction, modCard({
      emoji: '🔨', title: 'Usuario baneado', target: user, moderator: interaction.user, color: colors.danger,
      fields: [['Razón', reason], ['Mensajes borrados', deleteDays ? `${deleteDays} día(s)` : null]],
    }));
    await logModAction({ guild: interaction.guild, action: 'ban', moderator: interaction.user, target: user, reason });
  },
};
