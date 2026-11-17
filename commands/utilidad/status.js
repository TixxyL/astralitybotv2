const { SlashCommandBuilder, version: djsVersion } = require('discord.js');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

function uptime(ms) {
  const total = Math.floor(ms / 1000);
  const days = Math.floor(total / 86400);
  const hours = Math.floor((total % 86400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return [days && `${days} d`, hours && `${hours} h`, `${minutes} min`].filter(Boolean).join(' ');
}

module.exports = {
  data: new SlashCommandBuilder().setName('status').setDescription('Muestra el estado y la latencia del bot'),
  async execute(interaction, client) {
    const started = Date.now();
    await interaction.deferReply();
    const roundTrip = Date.now() - started;
    const memory = process.memoryUsage().rss / 1024 / 1024;
    const built = ui.card(colors.success)
      .section(`### 📡 Estado del bot\n🟢 **En línea** desde hace ${uptime(client.uptime)}`, {
        thumbnail: client.user.displayAvatarURL({ size: 128, extension: 'png' }),
      })
      .separator()
      .text(ui.fields([
        ['Respuesta', `${roundTrip} ms`],
        ['Gateway', `${Math.max(0, client.ws.ping)} ms`],
        ['Memoria', `${memory.toFixed(0)} MB`],
        ['Comandos', String(client.commands.size)],
        ['Versión', `Node ${process.versions.node} · discord.js ${djsVersion}`],
      ]));
    await ui.respond(interaction, ui.message(built));
  },
};
