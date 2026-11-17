const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { getModerationLogs, getWarnings } = require('../../utils/database');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

const LABELS = {
  ban: '🔨 Baneo', unban: '🔓 Desbaneo', kick: '👢 Expulsión', timeout: '🔇 Timeout', untimeout: '🔊 Timeout retirado',
  warn: '⚠️ Advertencia', clearwarns: '🧾 Advertencias limpiadas', clear: '🧹 Limpieza',
};

// /history y /modlogs muestran lo mismo: el historial completo de sanciones.
function buildHistory(guild, user) {
  const logs = getModerationLogs(guild.id, user.id, 15);
  const warnings = getWarnings(guild.id, user.id);
  const entries = logs.length ? logs : warnings.map((warning) => ({ action: 'warn', moderatorId: warning.moderatorId, reason: warning.reason, timestamp: warning.timestamp }));
  const list = entries.length
    ? entries.map((entry) => `**${LABELS[entry.action] || entry.action}** · ${ui.ts(entry.timestamp)} · por <@${entry.moderatorId}>${entry.reason ? `\n> ${ui.truncate(entry.reason, 200)}` : ''}${entry.extra ? `\n-# ${ui.truncate(entry.extra, 150)}` : ''}`).join('\n')
    : 'Sin sanciones registradas. ✨';
  return ui.card(entries.length ? colors.warning : colors.success)
    .section(`### 🧾 Historial de ${user.username}\n${ui.fields([['Advertencias activas', String(warnings.length)], ['Registros', String(entries.length)]])}`, {
      thumbnail: user.displayAvatarURL({ size: 128, extension: 'png' }),
    })
    .separator()
    .text(ui.truncate(list, 3500))
    .footer('Se muestran los 15 registros más recientes.');
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('history')
    .setDescription('Consulta el historial de sanciones de un usuario')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a consultar').setRequired(true))
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers),
  buildHistory,
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ModerateMembers))) return;
    const user = interaction.options.getUser('usuario');
    await interaction.reply(ui.message(buildHistory(interaction.guild, user), { ephemeral: true }));
  },
};
