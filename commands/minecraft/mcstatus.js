const { SlashCommandBuilder } = require('discord.js');
const minecraft = require('../../src/features/minecraft');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder().setName('mcstatus').setDescription('Muestra el estado del servidor de Minecraft'),
  async execute(interaction) {
    await interaction.deferReply();
    const { host, port } = minecraft.serverFor(interaction.guild.id);
    const status = await minecraft.getStatus(host, port);
    await ui.respond(interaction, ui.message(minecraft.buildStatusCard(interaction.guild, status)));
  },
};
