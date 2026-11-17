const { Events } = require('discord.js');
const ui = require('../ui/components');
const { route } = require('../core/router');

async function fail(interaction, error) {
  console.error(`[INTERACCIÓN ${interaction.commandName || interaction.customId}]`, error);
  if (!interaction.isRepliable()) return;
  const payload = ui.error('Algo salió mal', 'Hubo un error al procesar esto. Si sigue pasando, avisa al staff.', { ephemeral: true });
  await ui.respond(interaction, payload).catch(() => {});
}

module.exports = {
  name: Events.InteractionCreate,
  async execute(interaction, client) {
    try {
      if (interaction.isChatInputCommand()) {
        const command = client.commands.get(interaction.commandName);
        if (!command) return;
        if (!interaction.inGuild() && !command.allowDM) {
          await interaction.reply(ui.error('Solo en el servidor', 'Este comando solo funciona dentro del servidor.', { ephemeral: true }));
          return;
        }
        await command.execute(interaction, client);
        return;
      }
      if (interaction.isAutocomplete()) {
        const command = client.commands.get(interaction.commandName);
        if (command?.autocomplete) await command.autocomplete(interaction, client);
        return;
      }
      if (interaction.isButton() || interaction.isAnySelectMenu() || interaction.isModalSubmit()) {
        await route(interaction, client);
      }
    } catch (error) {
      if (interaction.isAutocomplete()) return;
      await fail(interaction, error);
    }
  },
};
