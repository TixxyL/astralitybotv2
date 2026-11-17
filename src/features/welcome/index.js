// Bienvenidas: mencion al nuevo miembro, tarjeta con su avatar, titulo,
// mensaje, lista de canales relevantes, imagen de bienvenida opcional y
// botones de enlace. Rol automatico opcional. Se configura con /bienvenida.
const { AttachmentBuilder, ButtonBuilder, ButtonStyle, ChannelType, PermissionFlagsBits, escapeMarkdown } = require('discord.js');
const config = require('../../../config');
const db = require('../../../utils/database');
const ui = require('../../ui/components');
const { colors } = require('../../ui/theme');
const { renderWelcomeCard } = require('./card');

// Texto que traia la version anterior; si sigue guardado se cambia por el nuevo.
const OLD_DEFAULT_MESSAGE = '¡Hola {user}! Bienvenid@ a **{server}**. Eres el miembro **#{count}** 💜';
const DEFAULT_TITLE = '¡Bienvenid@ a {server}!';
const DEFAULT_MESSAGE = 'Esperamos que disfrutes de nuestro servidor y que sobre todo tengas un ambiente seguro y relajado dentro.';
const MAX_CHANNELS = 10;
const MAX_BUTTONS = 5;

// Mientras no se arme la lista con /bienvenida canales, se buscan solos por nombre.
const SUGGESTED_CHANNELS = [
  { keyword: 'informacion', description: 'Aquí podrás orientarte sobre información y reglas del servidor.' },
  { keyword: 'actualizaciones', description: 'Entérate de las nuevas implementaciones del servidor.' },
  { keyword: 'tienda', description: 'Adquiere beneficios exclusivos en el servidor 👀' },
  { keyword: 'tickets', description: 'Si tienes algún problema puedes contactar al soporte con un ticket.' },
  { keyword: 'general', description: '¡Habla con la gente!' },
];

function normalize(text) {
  return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function getWelcomeSettings(guildId) {
  const settings = db.getGuildSettings(guildId, config.defaultGuildSettings);
  const welcome = {
    enabled: false,
    channelId: null,
    title: DEFAULT_TITLE,
    message: DEFAULT_MESSAGE,
    roleId: null,
    rulesChannelId: null,
    channels: null,
    buttons: [],
    showImage: true,
    ...(settings.welcome || {}),
  };
  if (!welcome.message || welcome.message === OLD_DEFAULT_MESSAGE) welcome.message = DEFAULT_MESSAGE;
  if (!welcome.title) welcome.title = DEFAULT_TITLE;
  if (!Array.isArray(welcome.buttons)) welcome.buttons = [];
  return welcome;
}

function saveWelcomeSettings(guildId, patch) {
  const settings = db.getGuildSettings(guildId, config.defaultGuildSettings);
  settings.welcome = { ...getWelcomeSettings(guildId), ...patch };
  db.saveGuildSettings(guildId, settings);
  return settings.welcome;
}

function fillTemplate(template, member) {
  return String(template || '')
    .replaceAll('{user}', `${member}`)
    .replaceAll('{username}', member.user.username)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{count}', member.guild.memberCount.toLocaleString('es-MX'));
}

function suggestedDescription(channel) {
  const name = normalize(channel?.name);
  return SUGGESTED_CHANNELS.find((item) => name.includes(item.keyword))?.description || '';
}

// Busca por nombre los canales tipicos (informacion, actualizaciones, tienda,
// tickets, general), prefiriendo los que puede ver todo el mundo.
function detectChannels(guild) {
  const everyone = guild.roles.everyone;
  const parentPos = (channel) => channel.parent?.rawPosition ?? -1;
  const candidates = [...guild.channels.cache.values()]
    .filter((channel) => [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type) && !/^ticket-/.test(channel.name))
    .sort((a, b) => parentPos(a) - parentPos(b) || (a.rawPosition ?? 0) - (b.rawPosition ?? 0));

  const used = new Set();
  const result = [];
  for (const { keyword, description } of SUGGESTED_CHANNELS) {
    const matches = candidates.filter((channel) => !used.has(channel.id) && normalize(channel.name).includes(keyword));
    const visible = matches.find((channel) => channel.permissionsFor?.(everyone)?.has(PermissionFlagsBits.ViewChannel));
    const channel = visible || matches[0];
    if (channel) {
      used.add(channel.id);
      result.push({ id: channel.id, description });
    }
  }
  return result;
}

function resolveChannels(guild, welcome) {
  if (!Array.isArray(welcome.channels)) return detectChannels(guild);
  return welcome.channels.filter((item) => guild.channels.cache.has(item.id)).slice(0, MAX_CHANNELS);
}

function linkButtons(guild, welcome) {
  const buttons = welcome.buttons.slice(0, MAX_BUTTONS).map((item) => {
    const button = new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel(item.label).setURL(item.url);
    if (item.emoji) button.setEmoji(item.emoji);
    return button;
  });
  const urls = new Set(welcome.buttons.map((item) => item.url));
  if (welcome.rulesChannelId && buttons.length < MAX_BUTTONS) {
    buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Leer las reglas').setEmoji('📜')
      .setURL(`https://discord.com/channels/${guild.id}/${welcome.rulesChannelId}`));
  }
  if (config.brand.store && !urls.has(config.brand.store) && buttons.length < MAX_BUTTONS) {
    buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Tienda').setEmoji('🛒').setURL(config.brand.store));
  }
  return buttons;
}

async function buildWelcome(member, welcome) {
  const name = member.displayName || member.user.globalName || member.user.username;
  const count = member.guild.memberCount.toLocaleString('es-MX');
  const quote = fillTemplate(welcome.message, member).split('\n').map((line) => `> ${line}`).join('\n');

  const built = ui.card(colors.pink).section(
    `👤 **${escapeMarkdown(name)}** ┃ 👥 **${count} miembros**\n` +
    `### ${fillTemplate(welcome.title, member)}\n${quote}`,
    { thumbnail: member.user.displayAvatarURL({ size: 256, extension: 'png' }) },
  );

  const channels = resolveChannels(member.guild, welcome);
  if (channels.length) {
    built.separator();
    built.text(`**✦ Canales relevantes ✦**\n${channels
      .map((item) => `**›** <#${item.id}>${item.description ? ` ${item.description}` : ''}`)
      .join('\n')}`);
  }

  const files = [];
  if (welcome.showImage !== false) {
    const image = await renderWelcomeCard({
      username: name,
      avatarUrl: member.user.displayAvatarURL({ size: 256, extension: 'png', forceStatic: true }),
      memberCount: member.guild.memberCount,
      serverName: member.guild.name,
      address: config.brand.address,
      seed: member.id,
    }).catch((error) => {
      console.error('[BIENVENIDA] No se pudo dibujar la tarjeta:', error.message);
      return null;
    });
    if (image) {
      const fileName = 'bienvenida.png';
      built.gallery([{ url: `attachment://${fileName}`, description: `Bienvenida de ${member.user.username}` }]);
      files.push(new AttachmentBuilder(image, { name: fileName }));
    }
  }

  built.footer(`**${escapeMarkdown(member.guild.name)}** · IP: ${config.brand.address}`);
  const buttons = linkButtons(member.guild, welcome);
  if (buttons.length) built.buttons(buttons);

  return ui.message([ui.textDisplay(`${member}`), built], {
    files,
    allowedMentions: { users: [member.id] },
  });
}

async function onMemberJoin(member) {
  const welcome = getWelcomeSettings(member.guild.id);
  if (welcome.roleId) {
    const role = member.guild.roles.cache.get(welcome.roleId);
    if (role && role.editable) await member.roles.add(role, 'Rol automático de bienvenida').catch(() => {});
  }
  if (!welcome.enabled || !welcome.channelId || member.user.bot) return;
  const channel = member.guild.channels.cache.get(welcome.channelId);
  if (!channel?.isTextBased()) return;
  await channel.send(await buildWelcome(member, welcome))
    .catch((error) => console.error('[BIENVENIDA] No se pudo enviar:', error.message));
}

module.exports = {
  getWelcomeSettings,
  saveWelcomeSettings,
  buildWelcome,
  onMemberJoin,
  detectChannels,
  resolveChannels,
  suggestedDescription,
  DEFAULT_TITLE,
  DEFAULT_MESSAGE,
  MAX_CHANNELS,
  MAX_BUTTONS,
};
