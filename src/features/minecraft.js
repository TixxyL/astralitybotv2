// Estado del servidor de Minecraft en vivo: un mensaje fijo que se edita
// solo cada minuto (jugadores, version, MOTD, IP) y el contador de
// jugadores para el estado del bot. Usa la API publica de mcstatus.io.
const { ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../../config');
const db = require('../../utils/database');
const ui = require('../ui/components');
const { colors, icons } = require('../ui/theme');

const CACHE_MS = 45000;
const cache = new Map();
let lastPlayers = null;

function serverFor(guildId) {
  const settings = guildId ? db.getGuildSettings(guildId, config.defaultGuildSettings) : config.defaultGuildSettings;
  return {
    host: settings.minecraft?.host || config.serverIp,
    port: Number(settings.minecraft?.port || config.serverPort) || 25565,
  };
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { 'User-Agent': 'AstralityBot/3 (Discord)' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function getStatus(host, port) {
  const key = `${host}:${port}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.data;

  let data;
  try {
    const result = await fetchJson(`https://api.mcstatus.io/v2/status/java/${encodeURIComponent(key)}`);
    data = {
      online: Boolean(result.online),
      host,
      port,
      players: {
        online: result.players?.online ?? 0,
        max: result.players?.max ?? 0,
        list: (result.players?.list || []).map((player) => player.name_clean).filter(Boolean),
      },
      version: result.version?.name_clean || null,
      motd: result.motd?.clean?.trim() || null,
      icon: `https://api.mcstatus.io/v2/icon/${encodeURIComponent(key)}`,
    };
  } catch (error) {
    data = { online: false, host, port, players: { online: 0, max: 0, list: [] }, error: error.message };
  }

  if (config.minecraft.bedrockPort && data.online) {
    try {
      const bedrock = await fetchJson(`https://api.mcstatus.io/v2/status/bedrock/${encodeURIComponent(`${host}:${config.minecraft.bedrockPort}`)}`);
      data.bedrockOnline = Boolean(bedrock.online);
    } catch {
      data.bedrockOnline = false;
    }
  }

  cache.set(key, { at: Date.now(), data });
  return data;
}

// Record de jugadores del dia (se guarda para sobrevivir reinicios).
function updatePeak(guildId, players) {
  const today = new Date().toISOString().slice(0, 10);
  const key = `mc_peak:${guildId}`;
  let peak = { day: today, players: 0 };
  try {
    peak = JSON.parse(db.getMeta(key) || 'null') || peak;
  } catch {
    // valor corrupto: se reinicia
  }
  if (peak.day !== today) peak = { day: today, players: 0 };
  if (players > peak.players) {
    peak.players = players;
    db.setMeta(key, JSON.stringify(peak));
  }
  return peak.players;
}

function linkButtons() {
  const buttons = [];
  if (config.brand.store) buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Tienda').setEmoji('🛒').setURL(config.brand.store));
  if (config.brand.website) buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Sitio web').setEmoji('🌐').setURL(config.brand.website));
  return buttons;
}

function buildStatusCard(guild, status, { live = false } = {}) {
  const address = config.brand.address;
  const accent = status.online ? colors.success : colors.danger;
  const built = ui.card(accent);

  if (!status.online) {
    built.section(
      `### ${icons.offline} ${config.brand.name} · Fuera de línea\nNo pudimos conectar con el servidor. Puede estar reiniciando; vuelve a intentarlo en unos minutos.`,
      { thumbnail: guild.iconURL({ size: 128, extension: 'png' }) || undefined },
    );
  } else {
    const { online, max, list } = status.players;
    const ratio = max ? online / max : 0;
    const peak = live ? updatePeak(guild.id, online) : null;
    built.section(
      `### ${icons.online} ${config.brand.name} · En línea\n` +
      `**${online}** / ${max} jugadores conectados\n${ui.bar(ratio, 12)}` +
      (peak !== null ? `\n-# Récord de hoy: ${peak} jugadores` : ''),
      { thumbnail: status.icon },
    );
    if (status.motd) built.text(`> ${status.motd.split('\n').map((line) => line.trim()).filter(Boolean).join('\n> ')}`);
    if (list.length) {
      const names = list.slice(0, 20).map((name) => `\`${name}\``).join(' · ');
      built.text(`**Conectados ahora:** ${names}${online > list.length ? ' y más' : ''}`);
    }
  }

  built.separator().text(
    `**${icons.brand} Conéctate**\n\`\`\`${address}\`\`\`` +
    ui.fields([
      ['Versión', config.serverVersion],
      ['Bedrock', config.minecraft.bedrockPort ? `puerto ${config.minecraft.bedrockPort}${status.bedrockOnline === false ? ' (sin respuesta)' : ''}` : null],
    ]),
  );
  const buttons = linkButtons();
  if (buttons.length) built.buttons(buttons);
  built.brandFooter(live ? `Se actualiza solo · ${ui.ts(Date.now())}` : `Consultado ${ui.ts(Date.now())}`);
  return built;
}

// ---------- Mensaje en vivo ----------
async function publishLive(channel) {
  const { host, port } = serverFor(channel.guild.id);
  const status = await getStatus(host, port);
  const sent = await channel.send(ui.message(buildStatusCard(channel.guild, status, { live: true })));
  const settings = db.getGuildSettings(channel.guild.id, config.defaultGuildSettings);
  const previous = settings.mcStatus;
  settings.mcStatus = { channelId: channel.id, messageId: sent.id };
  db.saveGuildSettings(channel.guild.id, settings);
  // El mensaje anterior se borra para que solo haya uno vivo.
  if (previous?.messageId && previous.messageId !== sent.id) {
    const oldChannel = await channel.guild.channels.fetch(previous.channelId).catch(() => null);
    await oldChannel?.messages?.delete(previous.messageId).catch(() => {});
  }
  return sent;
}

function stopLive(guildId) {
  const settings = db.getGuildSettings(guildId, config.defaultGuildSettings);
  const had = Boolean(settings.mcStatus);
  delete settings.mcStatus;
  db.saveGuildSettings(guildId, settings);
  return had;
}

async function updateLiveMessages(client) {
  for (const guild of client.guilds.cache.values()) {
    const settings = db.getGuildSettings(guild.id, config.defaultGuildSettings);
    const live = settings.mcStatus;
    const { host, port } = serverFor(guild.id);
    const status = await getStatus(host, port);
    if (status.online) lastPlayers = status.players.online;
    else lastPlayers = null;
    if (!live?.channelId || !live?.messageId) continue;

    const channel = await guild.channels.fetch(live.channelId).catch(() => null);
    if (!channel?.isTextBased()) {
      stopLive(guild.id);
      continue;
    }
    try {
      await channel.messages.edit(live.messageId, ui.message(buildStatusCard(guild, status, { live: true })));
    } catch (error) {
      if (error.code === 10008) stopLive(guild.id); // el mensaje fue borrado
      else console.error('[MINECRAFT] No se pudo actualizar el estado:', error.message);
    }
  }
}

function playersOnline() {
  return lastPlayers;
}

module.exports = { getStatus, serverFor, buildStatusCard, publishLive, stopLive, updateLiveMessages, playersOnline };
