const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const suggestions = require('../../src/features/suggestions');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('sugerencia')
    .setDescription('Responde una sugerencia (staff)')
    .addIntegerOption((option) => option.setName('id').setDescription('Número de la sugerencia').setRequired(true).setMinValue(1))
    .addStringOption((option) => option.setName('estado').setDescription('Nuevo estado').setRequired(true).addChoices(
      { name: '✅ Aprobada', value: 'approved' },
      { name: '❌ Rechazada', value: 'denied' },
      { name: '🚀 Implementada', value: 'implemented' },
      { name: '🕓 En revisión (reabrir votos)', value: 'pending' },
    ))
    .addStringOption((option) => option.setName('razon').setDescription('Comentario para la comunidad').setMaxLength(500))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageMessages))) return;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const id = interaction.options.getInteger('id');
    const status = interaction.options.getString('estado');
    const reason = interaction.options.getString('razon');
    const result = await suggestions.setStatus(interaction.guild, id, status, interaction.user, reason);
    if (!result.ok) return ui.respond(interaction, ui.error('No encontrada', result.message));
    const meta = suggestions.STATUS[status];
    return ui.respond(interaction, ui.success('Sugerencia actualizada', `La sugerencia #${id} ahora está **${meta.emoji} ${meta.label}**. Se avisó a su autor.`));
  },
};
