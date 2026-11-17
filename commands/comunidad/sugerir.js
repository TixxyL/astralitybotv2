const { SlashCommandBuilder } = require('discord.js');
const config = require('../../config');
const { getGuildSettings } = require('../../utils/database');
const suggestions = require('../../src/features/suggestions');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder().setName('sugerir').setDescription('Envía una sugerencia para el servidor'),
  async execute(interaction) {
    const settings = getGuildSettings(interaction.guild.id, config.defaultGuildSettings);
    if (!settings.suggestionsChannelId) {
      return interaction.reply(ui.error('Sugerencias desactivadas', 'Todavía no hay canal de sugerencias. Avísale a un administrador.', { ephemeral: true }));
    }
    return interaction.showModal(suggestions.suggestionModal());
  },
};
