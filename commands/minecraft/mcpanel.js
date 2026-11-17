const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const minecraft = require('../../src/features/minecraft');
const config = require('../../config');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('mcpanel')
    .setDescription('Estado del servidor de Minecraft en vivo (se actualiza solo)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName('publicar').setDescription('Publica el estado en vivo en un canal')
      .addChannelOption((option) => option.setName('canal').setDescription('Canal (por defecto, este)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand((sub) => sub.setName('detener').setDescription('Deja de actualizar el estado en vivo')),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageGuild))) return;
    const sub = interaction.options.getSubcommand();
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    if (sub === 'detener') {
      const had = minecraft.stopLive(interaction.guild.id);
      return ui.respond(interaction, had
        ? ui.success('Estado detenido', 'El mensaje ya no se actualizará. Puedes borrarlo si quieres.')
        : ui.info('Nada que detener', 'No había un estado en vivo publicado.'));
    }
    const channel = interaction.options.getChannel('canal') || interaction.channel;
    const sent = await minecraft.publishLive(channel).catch((error) => error);
    if (sent instanceof Error) return ui.respond(interaction, ui.error('No se pudo publicar', `Revisa que pueda escribir en ${channel}.`));
    const seconds = Math.round(config.minecraft.updateIntervalMs / 1000);
    return ui.respond(interaction, ui.success('Estado en vivo publicado', `[Ver mensaje](${sent.url}) · se actualiza cada ${seconds} segundos.\n-# Si publicas otro, el anterior se borra.`));
  },
};
