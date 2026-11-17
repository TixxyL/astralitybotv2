const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');
const { modCard, sanctionDm } = require('../../src/ui/moderation');
const { colors } = require('../../src/ui/theme');

const MAX_TIMEOUT_MINUTES = 40320; // 28 dias, el maximo de Discord

function formatMinutes(minutes) {
  if (minutes < 60) return `${minutes} min`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
  return `${Math.floor(minutes / 1440)} d${Math.floor((minutes % 1440) / 60) ? ` ${Math.floor((minutes % 1440) / 60)} h` : ''}`;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Silencia temporalmente a un usuario')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a silenciar').setRequired(true))
    .addIntegerOption((option) => option.setName('minutos').setDescription('Duración en minutos (máx. 40320 = 28 días)').setMinValue(1).setMaxValue(MAX_TIMEOUT_MINUTES).setRequired(true))
    .addStringOption((option) => option.setName('razon').setDescription('Razón del timeout').setMaxLength(400))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ModerateMembers))) return;
    const user = interaction.options.getUser('usuario');
    const minutes = interaction.options.getInteger('minutos');
    const reason = interaction.options.getString('razon') || 'Sin razón especificada';
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    if (!member) return interaction.reply(ui.error('Usuario no encontrado', 'Ese usuario no está en el servidor.', { ephemeral: true }));
    if (!member.moderatable) return interaction.reply(ui.error('No se pudo aplicar', 'Su rol es igual o superior al mío.', { ephemeral: true }));

    await interaction.deferReply();
    await member.timeout(minutes * 60000, `${reason} · por ${interaction.user.tag}`);
    const until = Date.now() + minutes * 60000;
    await member.send(sanctionDm({
      emoji: '🔇', title: `Te silenciaron en ${interaction.guild.name}`, guild: interaction.guild, color: colors.warning,
      fields: [['Duración', formatMinutes(minutes)], ['Termina', ui.ts(until)], ['Razón', reason]],
    })).catch(() => {});
    await ui.respond(interaction, modCard({
      emoji: '🔇', title: 'Timeout aplicado', target: user, moderator: interaction.user, color: colors.warning,
      fields: [['Duración', `${formatMinutes(minutes)} (termina ${ui.ts(until)})`], ['Razón', reason]],
    }));
    await logModAction({ guild: interaction.guild, action: 'timeout', moderator: interaction.user, target: user, reason, extra: `Duración: ${formatMinutes(minutes)}` });
  },
};
