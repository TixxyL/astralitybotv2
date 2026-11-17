// Moderacion automatica: palabras prohibidas (con detector anti-evasion),
// enlaces no permitidos y anti-spam. Misma logica que el bot anterior, con
// los registros en el formato nuevo.
const { PermissionFlagsBits } = require('discord.js');
const config = require('../../config');
const db = require('../../utils/database');
const ui = require('../ui/components');
const { colors } = require('../ui/theme');

const spamTracker = new Map();
const settingsCache = new Map();

function getSettings(guildId) {
  if (!settingsCache.has(guildId)) settingsCache.set(guildId, db.getAutomodSettings(guildId, config.automod));
  return settingsCache.get(guildId);
}

function saveSettings(guildId, settings) {
  db.saveAutomodSettings(guildId, settings);
  settingsCache.set(guildId, settings);
}

function normalizeText(value) {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[480@]/g, (character) => ({ 4: 'a', '@': 'a', 8: 'b', 0: 'o' })[character] || character);
}

function containsBlockedWord(content, blockedWords, blockedPatterns) {
  const normalized = normalizeText(content);
  if (blockedPatterns.some((pattern) => pattern.test(normalized))) return 'regex';
  return blockedWords.find((word) => {
    const normalizedWord = normalizeText(word).replace(/[^a-z0-9]/g, '');
    if (!normalizedWord) return false;
    const letters = [...normalizedWord].map((character) => `${character}+`).join('[^a-z0-9]*');
    return new RegExp(`(?:^|[^a-z0-9])${letters}(?:$|[^a-z0-9])`, 'i').test(normalized);
  });
}

function getLinkDomain(content) {
  const match = content.match(/(?:https?:\/\/|www\.|discord\.gg\/|discord\.com\/invite\/)[^\s]+/i);
  if (!match) return null;
  try {
    const url = new URL(match[0].startsWith('http') ? match[0] : `https://${match[0]}`);
    return url.hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    return 'enlace';
  }
}

async function onMessage(message) {
  if (!message.guild || message.author.bot) return;
  if (message.member?.permissions.has(PermissionFlagsBits.ManageMessages)) return;
  const automod = getSettings(message.guild.id);
  if (!automod.enabled) return;

  const blockedWord = containsBlockedWord(message.content || '', config.automod.blockedWords, config.automod.blockedPatterns);
  const linkDomain = getLinkDomain(message.content || '');
  const hasLink = automod.blockLinks && linkDomain
    && !automod.allowedDomains.some((domain) => linkDomain === domain || linkDomain.endsWith(`.${domain}`));
  const now = Date.now();
  const recent = (spamTracker.get(message.author.id) || []).filter((time) => now - time < config.automod.intervalMs);
  recent.push(now);
  spamTracker.set(message.author.id, recent);

  if (!blockedWord && !hasLink && recent.length < config.automod.maxMessages) return;

  const strikes = db.addAutomodStrike(message.guild.id, message.author.id);
  await message.delete().catch(() => {});
  const reason = hasLink ? `Enlace no permitido (${linkDomain})` : blockedWord ? 'Contenido obsceno' : 'Anti-spam';
  const timeoutMinutes = strikes === 1 ? 0 : Math.min(automod.timeoutMinutes * (strikes >= 3 ? 3 : 1), 1440);
  if (timeoutMinutes > 0 && message.member?.moderatable) {
    await message.member.timeout(timeoutMinutes * 60 * 1000, reason).catch(() => {});
  }
  spamTracker.delete(message.author.id);

  const settings = db.getGuildSettings(message.guild.id, config.defaultGuildSettings);
  const logChannel = message.guild.channels.cache.get(settings.logChannelId);
  if (!logChannel) return;
  const log = ui.card(colors.warning)
    .section(
      `### 🛡️ AutoModeración\nSe eliminó un mensaje de ${message.author} en ${message.channel}.\n` +
      ui.fields([
        ['Motivo', reason],
        ['Infracción', `#${strikes}`],
        ['Acción', timeoutMinutes ? `Timeout de ${timeoutMinutes} minutos` : 'Advertencia'],
      ]),
      { thumbnail: message.author.displayAvatarURL({ size: 64, extension: 'png' }) },
    )
    .text(`**Contenido:**\n${ui.truncate(message.content || '[sin texto]', 1000)}`)
    .brandFooter(ui.ts(Date.now(), 'f'));
  await logChannel.send(ui.message(log)).catch(() => {});
}

function sweep() {
  const cutoff = Date.now() - config.automod.intervalMs;
  for (const [userId, times] of spamTracker) {
    const active = times.filter((time) => time > cutoff);
    if (active.length) spamTracker.set(userId, active);
    else spamTracker.delete(userId);
  }
}

module.exports = { onMessage, sweep, getSettings, saveSettings };
