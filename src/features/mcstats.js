// Estadisticas del survival en Discord: el servidor de Minecraft (script
// discord_stats.sk) manda cada 5 minutos los tops de ajLeaderboards y los
// datos de los jugadores conectados a POST /api/mc/stats. Aqui se guardan,
// se arma el mensaje de tops que se actualiza solo y la tarjeta de /perfil.
const crypto = require('crypto');
const { escapeMarkdown } = require('discord.js');
const config = require('../../config');
const db = require('../../utils/database');
const ui = require('../ui/components');
const { colors } = require('../ui/theme');

const MAX_PLAYERS = 300;
const TOP_SIZE = 10;
const MEDALS = ['🥇', '🥈', '🥉'];
const BOARDS = [
  { key: 'money', title: '💰 Más ricos' },
  { key: 'kills', title: '⚔️ Más kills' },
  { key: 'time', title: '⏳ Más horas jugadas' },
];

let client = null;
let refreshTimer = null;

function attach(discordClient) {
  client = discordClient;
}

// ---------- Clave para el servidor de Minecraft ----------
function getKey() {
  return process.env.STATS_KEY || db.getMeta('mc_stats_key') || null;
}

function generateKey() {
  const key = crypto.randomBytes(24).toString('base64url');
  db.setMeta('mc_stats_key', key);
  return key;
}

function verifyKey(given) {
  const key = getKey();
  if (!key || typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// ---------- Limpieza de datos ----------
function clean(value, max = 64) {
  return String(value ?? '')
    .replace(/[&§]#[0-9a-f]{6}/gi, '')
    .replace(/[&§]x([&§][0-9a-f]){6}/gi, '')
    .replace(/[&§][0-9a-fk-orx]/gi, '')
    .replace(/<\/?[a-z_#:0-9-]+>/gi, '')
    .replace(/%[a-z0-9_]+%/gi, '')
    .replace(/[\r\n`]/g, ' ')
    .trim()
    .slice(0, max);
}

function toNumber(value) {
  const n = Number(String(value ?? '').replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

// "4w 6d 22h 46m 59s" -> horas
function hoursFromText(text) {
  const units = { w: 168, d: 24, h: 1, m: 1 / 60, s: 1 / 3600 };
  let total = 0;
  let found = false;
  for (const [, amount, unit] of String(text || '').toLowerCase().matchAll(/(\d+)\s*([wdhms])/g)) {
    total += Number(amount) * units[unit];
    found = true;
  }
  return found ? total : null;
}

function formatHours(hours) {
  if (hours === null || hours === undefined) return '—';
  return `${Math.floor(hours).toLocaleString('es-MX')} h`;
}

function formatInt(value) {
  const n = toNumber(value);
  return n === null ? '—' : Math.floor(n).toLocaleString('es-MX');
}

function isValidName(name) {
  return Boolean(name) && !['---', 'loading', 'cargando'].includes(name.toLowerCase()) && /^[.\w]{2,20}$/.test(name);
}

// ---------- Recepcion ----------
function sanitizePlayer(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const uuid = String(raw.uuid || '').toLowerCase();
  const name = String(raw.name || '').trim();
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(uuid) || !isValidName(name)) return null;
  const data = {
    rank: clean(raw.rank, 32) || clean(raw.group, 32),
    money: toNumber(raw.money),
    moneyFmt: clean(raw.money_fmt, 16),
    kills: toNumber(raw.kills),
    deaths: toNumber(raw.deaths),
    hours: hoursFromText(raw.time) ?? toNumber(raw.hours),
    power: toNumber(raw.power),
    firstJoin: clean(raw.first_join, 32),
    pos: {
      money: toNumber(raw.pos_money),
      kills: toNumber(raw.pos_kills),
      time: toNumber(raw.pos_time),
    },
    clan: null,
  };
  const tag = clean(raw.clan_tag, 24);
  if (tag && !['sin clan', 'none', 'ninguno', '-', '---'].includes(tag.toLowerCase())) {
    data.clan = {
      tag,
      role: clean(raw.clan_role, 24),
      level: toNumber(raw.clan_level),
      points: toNumber(raw.clan_points),
      patent: clean(raw.clan_patent, 24),
      members: toNumber(raw.clan_members),
    };
  }
  return { uuid, name, data };
}

function sanitizeTop(list, key) {
  if (!Array.isArray(list)) return null;
  const rows = [];
  for (const entry of list.slice(0, TOP_SIZE)) {
    const name = String(entry?.name || '').trim();
    if (!isValidName(name)) continue;
    const value = clean(entry?.value, 32);
    rows.push({ name, value: key === 'time' ? formatHours(hoursFromText(value)) : value });
  }
  return rows;
}

function ingest(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Cuerpo vacío' };
  const type = ['sync', 'join', 'quit'].includes(body.type) ? body.type : 'sync';
  const players = Array.isArray(body.players) ? body.players.slice(0, MAX_PLAYERS) : [];
  let saved = 0;
  for (const raw of players) {
    const player = sanitizePlayer(raw);
    if (!player) continue;
    db.upsertMcPlayer({ ...player, online: type !== 'quit' });
    saved += 1;
  }
  if (type === 'sync' && Array.isArray(body.online)) {
    db.setMcOnline(body.online.map((id) => String(id).toLowerCase()).slice(0, MAX_PLAYERS));
  }

  let topsUpdated = false;
  if (body.tops && typeof body.tops === 'object') {
    const current = getTops();
    for (const { key } of BOARDS) {
      const rows = sanitizeTop(body.tops[key], key);
      if (rows && rows.length) {
        current.boards[key] = rows;
        topsUpdated = true;
      }
    }
    if (topsUpdated) {
      current.updatedAt = Date.now();
      db.setMeta('mc_tops', JSON.stringify(current));
    }
  }
  if (body.adviento && typeof body.adviento === 'object') {
    require('./advent').updateCount(body.adviento.dia, body.adviento.total);
  }
  db.setMeta('mc_stats_last', Date.now());
  scheduleRefresh();
  return { ok: true, type, saved, topsUpdated };
}

function getTops() {
  try {
    const parsed = JSON.parse(db.getMeta('mc_tops') || 'null');
    if (parsed?.boards) return parsed;
  } catch {
    // datos viejos o corruptos
  }
  return { boards: {}, updatedAt: null };
}

// Top de clanes armado con lo que reportan sus miembros (el dato mas nuevo de cada clan).
function getClanTop(limit = TOP_SIZE) {
  const clans = new Map();
  for (const player of db.listMcPlayers()) {
    const clan = player.data?.clan;
    if (!clan?.tag) continue;
    const previous = clans.get(clan.tag.toLowerCase());
    if (!previous || previous.updatedAt < player.updatedAt) clans.set(clan.tag.toLowerCase(), { ...clan, updatedAt: player.updatedAt });
  }
  return [...clans.values()]
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || (b.level ?? 0) - (a.level ?? 0))
    .slice(0, limit);
}

// ---------- Tarjetas ----------
const md = (text) => escapeMarkdown(String(text ?? ''));

function rankLine(index, name, value) {
  const place = index < 3 ? MEDALS[index] : `\`#${index + 1}\``;
  return `${place} **${md(name)}** · ${md(value)}`;
}

function buildTopsCard({ live = false } = {}) {
  const tops = getTops();
  const built = ui.card(colors.primary).text(`## 🏆 Tops de ${config.brand.name}\n-# Los mejores jugadores del survival`);
  let any = false;
  for (const { key, title } of BOARDS) {
    const rows = tops.boards[key] || [];
    if (!rows.length) continue;
    any = true;
    built.separator().text(`### ${title}\n${rows.map((row, i) => rankLine(i, row.name, row.value)).join('\n')}`);
  }
  const clans = getClanTop();
  if (clans.length) {
    any = true;
    built.separator().text(`### 🛡️ Clanes con más puntos\n${clans.map((clan, i) =>
      rankLine(i, clan.tag, `${formatInt(clan.points)} pts${clan.level !== null ? ` · nivel ${clan.level}` : ''}`)).join('\n')}`);
  }
  if (!any) built.text('Todavía no llegan datos del servidor. Se llenará en cuanto haya jugadores conectados.');
  const last = Number(db.getMeta('mc_stats_last')) || null;
  built.footer(`${live ? 'Se actualiza solo · ' : ''}${last ? `Datos de ${ui.ts(last)}` : 'Sin datos aún'} · Busca a cualquiera con /perfil`);
  return built;
}

function headUrl(name) {
  return `https://mc-heads.net/avatar/${encodeURIComponent(name)}/128`;
}

function buildProfileCard(player) {
  const d = player.data || {};
  const status = player.online ? '🟢 Conectado ahora' : `⚫ Visto por última vez ${ui.ts(player.updatedAt)}`;
  const built = ui.card(player.online ? colors.success : colors.primary).section(
    `## ${md(player.name)}\n${d.rank ? `**${md(d.rank)}**\n` : ''}${status}`,
    { thumbnail: headUrl(player.name) },
  ).separator();

  const pos = (n) => (n ? ` · #${n}` : '');
  built.text(ui.fields([
    ['💰 Dinero', d.moneyFmt ? `${md(d.moneyFmt)}${pos(d.pos?.money)}` : null],
    ['⚔️ Kills', d.kills !== null && d.kills !== undefined ? `${formatInt(d.kills)}${pos(d.pos?.kills)}` : null],
    ['💀 Muertes', d.deaths !== null && d.deaths !== undefined ? formatInt(d.deaths) : null],
    ['⏳ Horas jugadas', d.hours !== null && d.hours !== undefined ? `${formatHours(d.hours)}${pos(d.pos?.time)}` : null],
    ['✨ Nivel de habilidades', d.power !== null && d.power !== undefined ? formatInt(d.power) : null],
    ['📅 Primera vez', d.firstJoin ? md(d.firstJoin) : null],
  ]) || 'Sin estadísticas todavía.');

  if (d.clan) {
    built.separator().text(`### 🛡️ Clan ${md(d.clan.tag)}\n${ui.fields([
      ['Rol', d.clan.role ? md(d.clan.role) : null],
      ['Rango del clan', d.clan.patent ? md(d.clan.patent) : null],
      ['Nivel', d.clan.level ?? null],
      ['Puntos', d.clan.points !== null ? formatInt(d.clan.points) : null],
      ['Miembros', d.clan.members ?? null],
    ])}`);
  }
  built.footer(`Datos de ${ui.ts(player.updatedAt)} · se actualizan cada 5 min mientras juega`);
  return built;
}

// ---------- Mensaje que se actualiza solo ----------
async function publishTops(channel) {
  const settings = db.getGuildSettings(channel.guild.id, config.defaultGuildSettings);
  if (settings.mcTops?.channelId && settings.mcTops?.messageId) {
    const old = await channel.guild.channels.fetch(settings.mcTops.channelId).catch(() => null);
    await old?.messages?.delete(settings.mcTops.messageId).catch(() => {});
  }
  const sent = await channel.send(ui.message(buildTopsCard({ live: true })));
  settings.mcTops = { channelId: channel.id, messageId: sent.id };
  db.saveGuildSettings(channel.guild.id, settings);
  return sent;
}

function stopTops(guildId) {
  const settings = db.getGuildSettings(guildId, config.defaultGuildSettings);
  const had = Boolean(settings.mcTops);
  delete settings.mcTops;
  db.saveGuildSettings(guildId, settings);
  return had;
}

async function updateTopsMessages() {
  if (!client) return;
  for (const guild of client.guilds.cache.values()) {
    const live = db.getGuildSettings(guild.id, config.defaultGuildSettings).mcTops;
    if (!live?.channelId || !live?.messageId) continue;
    const channel = await guild.channels.fetch(live.channelId).catch(() => null);
    if (!channel?.isTextBased()) {
      stopTops(guild.id);
      continue;
    }
    try {
      await channel.messages.edit(live.messageId, ui.message(buildTopsCard({ live: true })));
    } catch (error) {
      if (error.code === 10008) stopTops(guild.id);
      else console.error('[TOPS] No se pudo actualizar:', error.message);
    }
  }
}

// Agrupa varios envios seguidos (por ejemplo, entradas y salidas) en una sola edicion.
function scheduleRefresh() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    updateTopsMessages().catch((error) => console.error('[TOPS]', error.message));
  }, 5000);
}

module.exports = {
  attach,
  getKey,
  generateKey,
  verifyKey,
  ingest,
  getTops,
  getClanTop,
  buildTopsCard,
  buildProfileCard,
  publishTops,
  stopTops,
  updateTopsMessages,
  hoursFromText,
  BOARDS,
};
