// Sorteos con boton de participar, contador en vivo, requisito de rol
// opcional y final automatico (sobrevive a reinicios porque todo se guarda
// en la base de datos).
const crypto = require('crypto');
const { ButtonBuilder, ButtonStyle } = require('discord.js');
const db = require('../../utils/database');
const ui = require('../ui/components');
const { colors, icons } = require('../ui/theme');

const UNITS = { s: 1000, m: 60000, h: 3600000, d: 86400000, w: 604800000 };
const MIN_MS = 60000;
const MAX_MS = 60 * 86400000;
const pendingEdits = new Map();

// "1d 2h 30m" -> milisegundos
function parseDuration(text) {
  const matches = [...String(text || '').toLowerCase().matchAll(/(\d+)\s*(s|m|h|d|w)/g)];
  if (!matches.length) return null;
  const total = matches.reduce((sum, [, amount, unit]) => sum + Number(amount) * UNITS[unit], 0);
  return total >= MIN_MS && total <= MAX_MS ? total : null;
}

function joinButton(giveaway, entries, ended) {
  return new ButtonBuilder()
    .setCustomId(`gw:join:${giveaway.id}`)
    .setEmoji(icons.party)
    .setLabel(ended ? `Terminado · ${entries}` : `Participar · ${entries}`)
    .setStyle(ended ? ButtonStyle.Secondary : ButtonStyle.Success)
    .setDisabled(ended);
}

function buildGiveawayMessage(giveaway) {
  const entries = db.countGiveawayEntries(giveaway.id);
  const ended = giveaway.status !== 'active';
  const cancelled = giveaway.status === 'cancelled';
  const accent = cancelled ? colors.neutral : ended ? colors.primary : colors.pink;
  const built = ui.card(accent).text(
    `### ${icons.party} ${cancelled ? 'SORTEO CANCELADO' : ended ? 'SORTEO TERMINADO' : 'SORTEO'}\n## ${giveaway.prize}` +
    (giveaway.description ? `\n${giveaway.description}` : ''),
  );
  if (giveaway.imageUrl) built.gallery([{ url: giveaway.imageUrl, description: giveaway.prize }]);
  built.separator();

  const lines = [
    [ended ? 'Terminó' : 'Termina', `${ui.ts(giveaway.endsAt)} (${ui.ts(giveaway.endsAt, 'f')})`],
    ['Ganadores', String(giveaway.winnersCount)],
    ['Organiza', `<@${giveaway.hostId}>`],
    ['Requisito', giveaway.requiredRoleId ? `tener el rol <@&${giveaway.requiredRoleId}>` : null],
    ['Participantes', String(entries)],
  ];
  built.text(ui.fields(lines));
  if (ended && !cancelled) {
    built.text(giveaway.winnerIds.length
      ? `**🏆 ${giveaway.winnerIds.length === 1 ? 'Ganador' : 'Ganadores'}:** ${giveaway.winnerIds.map((id) => `<@${id}>`).join(', ')}`
      : '**🏆 Ganadores:** nadie participó 😢');
  }
  built.buttons(joinButton(giveaway, entries, ended));
  built.footer(ended ? `Sorteo #${giveaway.id}` : `Sorteo #${giveaway.id} · pulsa el botón otra vez para salir`);
  return ui.message(built);
}

function pickWinners(entries, count, exclude = []) {
  const pool = entries.filter((id) => !exclude.includes(id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

async function fetchGiveawayChannel(client, giveaway) {
  const guild = client.guilds.cache.get(giveaway.guildId);
  if (!guild) return null;
  return guild.channels.fetch(giveaway.channelId).catch(() => null);
}

async function refreshMessage(client, giveaway) {
  const channel = await fetchGiveawayChannel(client, giveaway);
  if (!channel?.isTextBased() || !giveaway.messageId) return;
  await channel.messages.edit(giveaway.messageId, buildGiveawayMessage(giveaway)).catch(() => {});
}

// Agrupa ediciones para no chocar con el limite de Discord si muchos entran a la vez.
function scheduleRefresh(client, giveawayId) {
  if (pendingEdits.has(giveawayId)) return;
  pendingEdits.set(giveawayId, setTimeout(async () => {
    pendingEdits.delete(giveawayId);
    const giveaway = db.getGiveaway(giveawayId);
    if (giveaway) await refreshMessage(client, giveaway);
  }, 2500));
}

async function createGiveaway(channel, options, files = []) {
  const id = db.createGiveaway({ guildId: channel.guild.id, channelId: channel.id, ...options });
  const giveaway = db.getGiveaway(id);
  try {
    const payload = buildGiveawayMessage(giveaway);
    if (files.length) payload.files = files;
    const sent = await channel.send(payload);
    db.setGiveawayMessage(id, sent.id);
    return { giveaway: { ...giveaway, messageId: sent.id }, message: sent };
  } catch (error) {
    db.deleteGiveaway(id);
    throw error;
  }
}

async function endGiveaway(client, giveaway, { cancelled = false } = {}) {
  if (giveaway.status !== 'active') return giveaway;
  const winners = cancelled ? [] : pickWinners(db.getGiveawayEntries(giveaway.id), giveaway.winnersCount);
  db.finishGiveaway(giveaway.id, { status: cancelled ? 'cancelled' : 'ended', winnerIds: winners });
  const updated = db.getGiveaway(giveaway.id);
  await refreshMessage(client, updated);

  if (!cancelled) {
    const channel = await fetchGiveawayChannel(client, updated);
    if (channel?.isTextBased()) {
      const text = winners.length
        ? `### ${icons.party} ¡Felicidades ${winners.map((id) => `<@${id}>`).join(', ')}!\n${winners.length === 1 ? 'Ganaste' : 'Ganaron'} **${updated.prize}**. Abre un ticket para reclamar tu premio.`
        : `### ${icons.party} Sorteo terminado\nNadie participó en **${updated.prize}**.`;
      await channel.send({
        ...ui.message(ui.card(colors.pink).text(text), { allowedMentions: { users: winners } }),
        reply: updated.messageId ? { messageReference: updated.messageId, failIfNotExists: false } : undefined,
      }).catch(() => {});
    }
  }
  return updated;
}

async function rerollGiveaway(client, giveaway, count) {
  const previous = giveaway.winnerIds;
  const fresh = pickWinners(db.getGiveawayEntries(giveaway.id), count, previous);
  if (!fresh.length) return { ok: false, message: 'No quedan participantes para elegir otro ganador.' };
  db.setGiveawayWinners(giveaway.id, [...previous, ...fresh]);
  const updated = db.getGiveaway(giveaway.id);
  await refreshMessage(client, updated);
  const channel = await fetchGiveawayChannel(client, updated);
  if (channel?.isTextBased()) {
    await channel.send(ui.message(
      ui.card(colors.pink).text(`### 🔁 Nuevo sorteo de ganador\n¡Felicidades ${fresh.map((id) => `<@${id}>`).join(', ')}! Ahora ${fresh.length === 1 ? 'ganas' : 'ganan'} **${updated.prize}**.`),
      { allowedMentions: { users: fresh } },
    )).catch(() => {});
  }
  return { ok: true, winners: fresh };
}

async function processDue(client) {
  for (const giveaway of db.getDueGiveaways()) {
    await endGiveaway(client, giveaway).catch((error) => console.error(`[SORTEOS] No se pudo terminar #${giveaway.id}:`, error.message));
  }
}

async function join(interaction, id) {
  const giveaway = db.getGiveaway(Number(id));
  if (!giveaway || giveaway.status !== 'active') {
    return interaction.reply(ui.info('Sorteo terminado', 'Este sorteo ya no acepta participantes.', { ephemeral: true }));
  }
  if (new Date(giveaway.endsAt).getTime() <= Date.now()) {
    return interaction.reply(ui.info('Sorteo terminado', 'Este sorteo está terminando, ¡suerte!', { ephemeral: true }));
  }
  if (giveaway.requiredRoleId && !interaction.member.roles.cache.has(giveaway.requiredRoleId)) {
    return interaction.reply(ui.warning('No cumples el requisito', `Necesitas el rol <@&${giveaway.requiredRoleId}> para participar.`, { ephemeral: true }));
  }
  const joined = db.toggleGiveawayEntry(giveaway.id, interaction.user.id);
  await interaction.reply(joined
    ? ui.success('¡Estás dentro!', `Participas por **${giveaway.prize}**. Pulsa el botón otra vez si quieres salir.`, { ephemeral: true })
    : ui.info('Saliste del sorteo', `Ya no participas por **${giveaway.prize}**.`, { ephemeral: true }));
  scheduleRefresh(interaction.client, giveaway.id);
}

async function handleComponent(interaction, args) {
  const [action, id] = args;
  if (action === 'join') return join(interaction, id);
  return null;
}

module.exports = {
  parseDuration,
  createGiveaway,
  endGiveaway,
  rerollGiveaway,
  processDue,
  buildGiveawayMessage,
  handleComponent,
};
