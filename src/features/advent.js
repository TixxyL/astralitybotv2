// Navidad Astral (calendario de adviento). Del 1 al 24 de diciembre publica
// a medianoche (hora de CDMX, GMT-6) la tarjeta del dia con el regalo en
// spoiler. El survival (discord_stats.sk) manda cuantos jugadores ya lo
// abrieron y el mensaje del dia se actualiza con ese numero.
const fs = require('fs');
const path = require('path');
const { AttachmentBuilder } = require('discord.js');
const config = require('../../config');
const db = require('../../utils/database');
const ui = require('../ui/components');
const { colors } = require('../ui/theme');

const YEAR = 2026;
const OFFSET_HOURS = -6; // America/Mexico_City ya no tiene horario de verano
const GIFTS = [
  'Corona navideña (pieza 1 del set)',
  '1 millón',
  'Mascota: Muñeco de nieve',
  'Boost de XP de habilidades (x2 por 2 h)',
  'Llave Galaxy',
  'Peto navideño (pieza 2)',
  'Mascota: Elfo',
  '2 millones',
  'Pico navideño',
  'Llave Solar',
  'Mascota: Hombre de jengibre',
  'Invocador del boss: llega Santa Oscuro',
  'Grebas navideñas (pieza 3)',
  'Cupón de 15% en la tienda por 48 h',
  'Mascota: Husky',
  '3 millones',
  'Hacha navideña',
  'Boost de trabajos (x2 por 2 h)',
  'Llave Astral',
  'Botas navideñas (pieza 4, set completo)',
  'Tag exclusivo ❄ Navidad 2026',
  'Segundo invocador del boss',
  'Mascota: Rednose',
  'El gran regalo: Alas navideñas + mascota Reno Navideño',
];
const COMPLETE_GIFT = 'mascota Santa Claus dorado';
// Imagen de cada dia (dia01.png ... dia24.png). Si falta, se publica sin imagen.
const IMG_DIR = path.join(__dirname, '..', '..', 'assets', 'navidad_tarjetas');

function dayImage(day) {
  const name = `dia${String(day).padStart(2, '0')}.png`;
  const file = path.join(IMG_DIR, name);
  return fs.existsSync(file) ? { file, name: `navidad_${name}` } : null;
}

let client = null;
let editTimer = null;

function attach(discordClient) {
  client = discordClient;
}

function localParts(now = Date.now()) {
  const d = new Date(now + OFFSET_HOURS * 3600000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

// 1..24 durante el calendario, 0 fuera de el
function currentDay(now = Date.now()) {
  const { year, month, day } = localParts(now);
  if (year !== YEAR || month !== 12 || day > 24) return 0;
  return day;
}

function nextMidnight(now = Date.now()) {
  const { year, month, day } = localParts(now);
  return Date.UTC(year, month - 1, day + 1) - OFFSET_HOURS * 3600000;
}

function getCount(day) {
  const value = Number(db.getMeta(`adv_total_${day}`));
  return Number.isFinite(value) && value > 0 ? value : 0;
}

function buildDayCard(day, { now = Date.now(), image = dayImage(day) } = {}) {
  const gift = GIFTS[day - 1] || 'Regalo sorpresa';
  const count = getCount(day);
  const built = ui.card(day === 24 ? colors.warning : colors.danger)
    .text(`## 🎄 Navidad Astral · Día ${day}\n**Regalo de hoy:** ||${gift}||`);
  // la imagen tambien va en spoiler: se ve al darle clic
  if (image) built.gallery([{ url: `attachment://${image.name}`, description: `Regalo del día ${day}`, spoiler: true }]);
  built
    .text(`Ábrelo en el survival con \`/adviento\` antes de medianoche (hora de CDMX). Si no lo abres hoy, se pierde.${day === 24
      ? `\n⭐ Si abriste los **24** regalos, también te llevas la **${COMPLETE_GIFT}**.` : ''}`)
    .separator();
  const parts = [count ? `🎁 ${count.toLocaleString('es-MX')} ${count === 1 ? 'jugador ya lo abrió' : 'jugadores ya lo abrieron'}` : '🎁 Sé de los primeros en abrirlo'];
  if (day < 24) parts.push(`Siguiente regalo ${ui.ts(nextMidnight(now))}`);
  else parts.push('Último regalo del calendario');
  built.footer(parts.join(' · '));
  return built;
}

// attach=false al editar: la imagen ya esta en el mensaje y no se vuelve a subir.
function messageFor(day, roleId, { attach = true } = {}) {
  const image = dayImage(day);
  const card = buildDayCard(day, { image });
  const files = attach && image ? [new AttachmentBuilder(image.file, { name: image.name })] : undefined;
  if (!roleId) return ui.message(card, { files });
  return ui.message([ui.textDisplay(`<@&${roleId}>`), card], { files, allowedMentions: { roles: [roleId] } });
}

function metaKey(guildId, day) {
  return `adv_msg_${guildId}_${YEAR}_${day}`;
}

function getSettings(guildId) {
  return db.getGuildSettings(guildId, config.defaultGuildSettings).adviento || null;
}

function saveSettings(guildId, value) {
  const settings = db.getGuildSettings(guildId, config.defaultGuildSettings);
  if (value) settings.adviento = value;
  else delete settings.adviento;
  db.saveGuildSettings(guildId, settings);
}

async function postDay(guild, day) {
  const cfg = getSettings(guild.id);
  if (!cfg?.channelId) return null;
  if (db.getMeta(metaKey(guild.id, day))) return null;
  const channel = await guild.channels.fetch(cfg.channelId).catch(() => null);
  if (!channel?.isTextBased()) return null;
  const sent = await channel.send(messageFor(day, cfg.roleId));
  db.setMeta(metaKey(guild.id, day), JSON.stringify({ channelId: channel.id, messageId: sent.id }));
  return sent;
}

async function tick() {
  if (!client) return;
  const day = currentDay();
  if (!day) return;
  for (const guild of client.guilds.cache.values()) {
    await postDay(guild, day).catch((error) => console.error('[NAVIDAD] No se pudo publicar:', error.message));
  }
}

async function refreshToday() {
  if (!client) return;
  const day = currentDay();
  if (!day) return;
  for (const guild of client.guilds.cache.values()) {
    const saved = db.getMeta(metaKey(guild.id, day));
    if (!saved) continue;
    let ref;
    try { ref = JSON.parse(saved); } catch { continue; }
    const channel = await guild.channels.fetch(ref.channelId).catch(() => null);
    if (!channel?.isTextBased()) continue;
    const cfg = getSettings(guild.id);
    try {
      await channel.messages.edit(ref.messageId, messageFor(day, cfg?.roleId, { attach: false }));
    } catch {
      // si Discord no acepta la imagen ya subida, se reemplaza por una nueva
      await channel.messages.edit(ref.messageId, { ...messageFor(day, cfg?.roleId), attachments: [] }).catch(() => {});
    }
  }
}

// Lo llama la recepcion de datos del survival.
function updateCount(day, total) {
  const d = Number(day);
  const t = Number(total);
  if (!Number.isInteger(d) || d < 1 || d > 24 || !Number.isFinite(t) || t < 0) return;
  if (getCount(d) === t) return;
  db.setMeta(`adv_total_${d}`, Math.floor(t));
  if (editTimer) return;
  editTimer = setTimeout(() => {
    editTimer = null;
    refreshToday().catch((error) => console.error('[NAVIDAD]', error.message));
  }, 5000);
}

module.exports = {
  GIFTS,
  dayImage,
  attach,
  currentDay,
  nextMidnight,
  buildDayCard,
  messageFor,
  getSettings,
  saveSettings,
  postDay,
  tick,
  updateCount,
};
