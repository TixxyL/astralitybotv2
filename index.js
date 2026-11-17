// Punto de entrada de Astrality Bot.
// La logica vive en src/: eventos, interacciones (botones, menus, formularios)
// y funciones (tickets, Minecraft, bienvenidas, sugerencias, sorteos, roles).
require('dotenv').config();
const path = require('path');
const { Client, GatewayIntentBits, Partials } = require('discord.js');
const config = require('./config');
const { loadCommands, loadEvents } = require('./src/core/loader');
const scheduler = require('./src/core/scheduler');
const { closeDatabase } = require('./utils/database');
const { startCloudflareTunnel } = require('./utils/cloudflare');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildInvites,
  ],
  partials: [Partials.Message, Partials.Channel, Partials.GuildMember],
});

client.commands = loadCommands(path.join(__dirname, 'commands'));
loadEvents(client, path.join(__dirname, 'src', 'events'));

client.on('error', (error) => console.error('[DISCORD] Error del cliente:', error));

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`🛑 Cerrando bot por ${signal}...`);
  scheduler.stopAll();
  await client.destroy().catch(() => {});
  closeDatabase();
  process.exit(0);
}

process.once('SIGINT', () => shutdown('SIGINT'));
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (error) => console.error('[PROCESO] Promesa rechazada sin manejar:', error));
process.on('uncaughtException', (error) => {
  console.error('[PROCESO] Excepción no controlada:', error);
  shutdown('uncaughtException');
});

client.login(config.token).catch((error) => {
  console.error('No se pudo conectar a Discord:', error?.message || error);
});

if (process.env.WEB_ENABLED === 'true') {
  require('./web/server');
  startCloudflareTunnel();
}

module.exports = client;
