const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');
const { modCard } = require('../../src/ui/moderation');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('untimeout')
    .setDescription('Quita el timeout a un usuario')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a liberar').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ModerateMembers))) return;
    const user = interaction.options.getUser('usuario');
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member) return interaction.reply(ui.error('Usuario no encontrado', 'Ese usuario no está en el servidor.', { ephemeral: true }));
    if (!member.isCommunicationDisabled()) return interaction.reply(ui.info('Sin timeout', 'Ese usuario no tiene un timeout activo.', { ephemeral: true }));
    if (!member.moderatable) return interaction.reply(ui.error('No se pudo quitar', 'Su rol es igual o superior al mío.', { ephemeral: true }));

    await interaction.deferReply();
    await member.timeout(null, `Timeout retirado por ${interaction.user.tag}`);
    await ui.respond(interaction, modCard({ emoji: '🔊', title: 'Timeout retirado', target: user, moderator: interaction.user, color: colors.success }));
    await logModAction({ guild: interaction.guild, action: 'untimeout', moderator: interaction.user, target: user });
  },
};
