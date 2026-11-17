// Registra los comandos slash automaticamente al iniciar, solo si cambiaron.
// Asi no hace falta correr deploy-commands.js a mano en el hosting.
const crypto = require('crypto');
const config = require('../../config');
const { getMeta, setMeta } = require('../../utils/database');

function commandPayload(commands) {
  return [...commands.values()]
    .map((command) => command.data.toJSON())
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function syncCommands(client) {
  if (process.env.AUTO_DEPLOY_COMMANDS === 'false') return;
  const body = commandPayload(client.commands);
  const scope = config.guildId ? `guild:${config.guildId}` : 'global';
  const hash = crypto.createHash('sha256').update(JSON.stringify({ scope, body })).digest('hex');
  if (getMeta('commands_hash') === hash) return;

  if (config.guildId) {
    const guild = await client.guilds.fetch(config.guildId);
    await guild.commands.set(body);
  } else {
    await client.application.commands.set(body);
  }
  setMeta('commands_hash', hash);
  console.log(`[COMANDOS] ${body.length} comandos registrados (${scope}).`);
}

module.exports = { syncCommands, commandPayload };
