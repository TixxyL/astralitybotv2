// Bienvenidas: tarjeta de imagen + mensaje en el canal configurado y rol
// automatico opcional. Se configura con /bienvenida.
const { AttachmentBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../../../config');
const db = require('../../../utils/database');
const ui = require('../../ui/components');
const { colors } = require('../../ui/theme');
const { renderWelcomeCard } = require('./card');

const DEFAULT_MESSAGE = '¡Hola {user}! Bienvenid@ a **{server}**. Eres el miembro **#{count}** 💜';

function getWelcomeSettings(guildId) {
  const settings = db.getGuildSettings(guildId, config.defaultGuildSettings);
  return { enabled: false, channelId: null, message: DEFAULT_MESSAGE, roleId: null, rulesChannelId: null, ...(settings.welcome || {}) };
}

function saveWelcomeSettings(guildId, patch) {
  const settings = db.getGuildSettings(guildId, config.defaultGuildSettings);
  settings.welcome = { ...getWelcomeSettings(guildId), ...patch };
  db.saveGuildSettings(guildId, settings);
  return settings.welcome;
}

function fillTemplate(template, member) {
  return String(template || DEFAULT_MESSAGE)
    .replaceAll('{user}', `${member}`)
    .replaceAll('{username}', member.user.username)
    .replaceAll('{server}', member.guild.name)
    .replaceAll('{count}', member.guild.memberCount.toLocaleString('es-MX'));
}

async function buildWelcome(member, welcome) {
  const image = await renderWelcomeCard({
    username: member.displayName || member.user.globalName || member.user.username,
    avatarUrl: member.user.displayAvatarURL({ size: 256, extension: 'png', forceStatic: true }),
    memberCount: member.guild.memberCount,
    serverName: member.guild.name,
    address: config.brand.address,
    seed: member.id,
  });
  const fileName = 'bienvenida.png';
  const built = ui.card(colors.pink)
    .text(fillTemplate(welcome.message, member))
    .gallery([{ url: `attachment://${fileName}`, description: `Bienvenida de ${member.user.username}` }]);

  const buttons = [];
  if (welcome.rulesChannelId) {
    buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Leer las reglas').setEmoji('📜')
      .setURL(`https://discord.com/channels/${member.guild.id}/${welcome.rulesChannelId}`));
  }
  if (config.brand.store) buttons.push(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Tienda').setEmoji('🛒').setURL(config.brand.store));
  if (buttons.length) built.buttons(buttons);
  built.footer(`IP: ${config.brand.address} · Java y Bedrock`);

  return ui.message(built, {
    files: [new AttachmentBuilder(image, { name: fileName })],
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

module.exports = { getWelcomeSettings, saveWelcomeSettings, buildWelcome, onMemberJoin, DEFAULT_MESSAGE };
