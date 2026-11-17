const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');
const { modCard, sanctionDm } = require('../../src/ui/moderation');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulsa a un usuario del servidor')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a expulsar').setRequired(true))
    .addStringOption((option) => option.setName('razon').setDescription('Razón de la expulsión').setMaxLength(400))
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.KickMembers))) return;
    const user = interaction.options.getUser('usuario');
    const reason = interaction.options.getString('razon') || 'Sin razón especificada';
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member) return interaction.reply(ui.error('Usuario no encontrado', 'Ese usuario no está en el servidor.', { ephemeral: true }));
    if (!member.kickable) return interaction.reply(ui.error('No se pudo expulsar', 'Su rol es igual o superior al mío.', { ephemeral: true }));

    await interaction.deferReply();
    await member.send(sanctionDm({ emoji: '👢', title: `Fuiste expulsado de ${interaction.guild.name}`, guild: interaction.guild, fields: [['Razón', reason]] })).catch(() => {});
    await member.kick(`${reason} · por ${interaction.user.tag}`);
    await ui.respond(interaction, modCard({ emoji: '👢', title: 'Usuario expulsado', target: user, moderator: interaction.user, color: colors.danger, fields: [['Razón', reason]] }));
    await logModAction({ guild: interaction.guild, action: 'kick', moderator: interaction.user, target: user, reason });
  },
};
