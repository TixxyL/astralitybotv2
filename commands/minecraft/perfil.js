const { SlashCommandBuilder } = require('discord.js');
const db = require('../../utils/database');
const mcstats = require('../../src/features/mcstats');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('perfil')
    .setDescription('Estadísticas de un jugador del survival')
    .addStringOption((option) => option.setName('nick').setDescription('Nick de Minecraft').setRequired(true).setMaxLength(20).setAutocomplete(true)),

  async autocomplete(interaction) {
    const focused = interaction.options.getFocused();
    const names = db.searchMcPlayers(focused, 25);
    await interaction.respond(names.map((name) => ({ name, value: name })));
  },

  async execute(interaction) {
    const nick = interaction.options.getString('nick').trim();
    const player = db.getMcPlayerByName(nick);
    if (!player) {
      return interaction.reply(ui.info(
        'Sin datos',
        `No tengo estadísticas de **${ui.truncate(nick.replace(/[`*_~|>]/g, ''), 20)}**. Aparecen cuando el jugador entra al survival.`,
        { ephemeral: true },
      ));
    }
    return interaction.reply(ui.message(mcstats.buildProfileCard(player)));
  },
};
