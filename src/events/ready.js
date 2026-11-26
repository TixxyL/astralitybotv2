const { ActivityType, Events } = require('discord.js');
const config = require('../../config');
const scheduler = require('../core/scheduler');
const { syncCommands } = require('../core/commandSync');
const { initializeInviteTracking } = require('../../utils/invites');
const { countOpenTickets } = require('../../utils/database');
const minecraft = require('../features/minecraft');
const giveaways = require('../features/giveaways');
const tickets = require('../features/tickets');
const automod = require('../features/automod');
const mcstats = require('../features/mcstats');
const advent = require('../features/advent');

let presenceIndex = 0;

function updatePresence(client) {
  const members = client.guilds.cache.reduce((total, guild) => total + guild.memberCount, 0);
  const players = minecraft.playersOnline();
  const options = [
    players !== null ? `🎮 ${players} jugando en ${config.brand.address}` : `🌌 ${config.brand.address}`,
    `💜 ${members.toLocaleString('es-MX')} miembros en Astrality`,
    `🎫 ${countOpenTickets()} tickets abiertos · /ticket`,
  ];
  const state = options[presenceIndex % options.length];
  presenceIndex += 1;
  client.user.setPresence({ activities: [{ type: ActivityType.Custom, name: 'custom', state }], status: 'online' });
}

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(client) {
    console.log(`✅ Bot listo como ${client.user.tag} (${client.commands.size} comandos)`);
    await initializeInviteTracking(client);
    await syncCommands(client).catch((error) => console.error('[COMANDOS] No se pudieron registrar:', error.message));

    scheduler.every('minecraft', config.minecraft.updateIntervalMs, () => minecraft.updateLiveMessages(client), { runNow: true });
    scheduler.every('presencia', 20000, () => updatePresence(client), { runNow: true });
    scheduler.every('sorteos', 15000, () => giveaways.processDue(client), { runNow: true });
    scheduler.every('tickets-inactivos', 10 * 60000, () => tickets.checkInactivity(client), { runNow: true });
    scheduler.every('automod-limpieza', 60000, () => automod.sweep());
    mcstats.attach(client);
    scheduler.every('tops', 10 * 60000, () => mcstats.updateTopsMessages(), { runNow: true });
    advent.attach(client);
    scheduler.every('navidad', 60000, () => advent.tick(), { runNow: true });
  },
};
