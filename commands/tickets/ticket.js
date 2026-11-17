const { SlashCommandBuilder } = require('discord.js');
const tickets = require('../../src/features/tickets');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder().setName('ticket').setDescription('Abre un ticket de soporte privado'),
  async execute(interaction) {
    const existing = await tickets.findOpenTicket(interaction.guild, interaction.user.id);
    if (existing) return interaction.reply(ui.warning('Ya tienes un ticket abierto', `Continúa en ${existing}.`, { ephemeral: true }));
    return interaction.reply(tickets.typePicker(true));
  },
};
