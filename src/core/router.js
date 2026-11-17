// Dirige botones, menus y formularios a su funcion segun el customId
// ("ticket:open:general" -> tickets.handleComponent(['open', 'general'])).
const tickets = require('../features/tickets');
const suggestions = require('../features/suggestions');
const giveaways = require('../features/giveaways');
const rolePanels = require('../features/rolePanels');
const help = require('../../commands/utilidad/help');

const routes = {
  ticket: tickets.handleComponent,
  sug: suggestions.handleComponent,
  gw: giveaways.handleComponent,
  roles: rolePanels.handleComponent,
  help: help.handleComponent,
};

async function route(interaction) {
  const id = interaction.customId || '';
  if (tickets.LEGACY_IDS.some((legacy) => (legacy.endsWith(':') ? id.startsWith(legacy) : id === legacy))) {
    return tickets.handleLegacy(interaction);
  }
  const [prefix, ...args] = id.split(':');
  const handler = routes[prefix];
  if (!handler) return null;
  return handler(interaction, args);
}

module.exports = { route };
