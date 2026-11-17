const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const tickets = require('../../src/features/tickets');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('paneltickets')
    .setDescription('Publica el panel de tickets')
    .addChannelOption((option) => option.setName('canal').setDescription('Canal donde publicarlo (por defecto, este)').addChannelTypes(ChannelType.GuildText))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.Administrator))) return;
    const channel = interaction.options.getChannel('canal') || interaction.channel;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const sent = await channel.send(ui.message(tickets.buildPanel(interaction.guild)));
    await ui.respond(interaction, ui.success('Panel publicado', `Listo en ${channel}. [Ver panel](${sent.url})\n-# Los paneles antiguos siguen funcionando, pero puedes borrarlos.`));
  },
};
