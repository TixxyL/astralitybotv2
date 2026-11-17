// Registros del servidor: mensajes borrados/editados, acciones de
// moderacion y entradas/salidas. Se publican como tarjetas en el canal de logs.
const fs = require('fs');
const path = require('path');
const { AttachmentBuilder } = require('discord.js');
const config = require('../config');
const { getGuildSettings, addModerationLog } = require('./database');
const ui = require('../src/ui/components');
const { colors } = require('../src/ui/theme');

const ATTACHMENTS_DIR = path.join(__dirname, '..', 'data', 'deleted-attachments');
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;

function getLogChannel(guild) {
  if (!guild) return null;
  const settings = getGuildSettings(guild.id, config.defaultGuildSettings);
  return guild.channels.cache.get(settings.logChannelId) || null;
}

async function downloadFile(url, filePath) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const buffer = Buffer.from(await response.arrayBuffer());
  fs.writeFileSync(filePath, buffer);
  return buffer.length;
}

function avatarOf(user) {
  return user?.displayAvatarURL?.({ size: 64, extension: 'png' });
}

async function send(guild, payload, label) {
  const channel = getLogChannel(guild);
  if (!channel) return;
  await channel.send(payload).catch((error) => console.error(`[LOG] ${label}:`, error.message));
}

async function logMessageDelete(message) {
  if (!message.guild || !message.author || message.author.bot) return;
  if (!getLogChannel(message.guild)) return;

  const files = [];
  const gallery = [];
  const otherFiles = [];
  fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true });
  for (const attachment of message.attachments.values()) {
    if (attachment.contentType?.startsWith('image/')) {
      try {
        const extension = (attachment.name.split('.').pop() || 'png').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'png';
        const fileName = `${message.id}_${attachment.id}.${extension}`;
        const filePath = path.join(ATTACHMENTS_DIR, fileName);
        const size = await downloadFile(attachment.url, filePath);
        if (size <= MAX_UPLOAD_BYTES && files.length < 4) {
          files.push(new AttachmentBuilder(filePath, { name: fileName }));
          gallery.push({ url: `attachment://${fileName}`, description: attachment.name });
        } else {
          otherFiles.push(`${attachment.name} (guardado como \`${fileName}\`)`);
        }
      } catch (error) {
        console.error('[LOG] No se pudo guardar una imagen borrada:', error.message);
        otherFiles.push(attachment.name);
      }
    } else {
      otherFiles.push(`[${attachment.name}](${attachment.url})`);
    }
  }

  const built = ui.card(colors.danger)
    .section(
      `### 🗑️ Mensaje eliminado\n${message.author} (\`${message.author.id}\`) en ${message.channel}`,
      { thumbnail: avatarOf(message.author) },
    )
    .text(`**Contenido:**\n${message.content ? ui.truncate(message.content, 1800) : '*Sin texto*'}`);
  if (gallery.length) built.gallery(gallery);
  if (otherFiles.length) built.text(`**Adjuntos:**\n${otherFiles.join('\n')}`);
  built.footer(`ID del mensaje: ${message.id} · ${ui.ts(Date.now(), 'f')}`);
  await send(message.guild, ui.message(built, { files }), 'messageDelete');
}

async function logMessageEdit(oldMessage, newMessage) {
  if (!oldMessage.guild || !oldMessage.author || oldMessage.author.bot) return;
  if (oldMessage.content === newMessage.content) return;
  if (!getLogChannel(oldMessage.guild)) return;
  const built = ui.card(colors.warning)
    .section(
      `### ✏️ Mensaje editado\n${oldMessage.author} (\`${oldMessage.author.id}\`) en ${oldMessage.channel} · [ir al mensaje](${newMessage.url})`,
      { thumbnail: avatarOf(oldMessage.author) },
    )
    .text(`**Antes:**\n${oldMessage.content ? ui.truncate(oldMessage.content, 1000) : '*Sin contenido (no estaba en caché)*'}`)
    .text(`**Después:**\n${newMessage.content ? ui.truncate(newMessage.content, 1000) : '*Sin contenido*'}`)
    .footer(`ID del mensaje: ${oldMessage.id} · ${ui.ts(Date.now(), 'f')}`);
  await send(oldMessage.guild, ui.message(built), 'messageUpdate');
}

const ACTION_LABELS = {
  ban: { emoji: '🔨', label: 'Baneo', color: colors.danger },
  unban: { emoji: '🔓', label: 'Desbaneo', color: colors.success },
  kick: { emoji: '👢', label: 'Expulsión', color: colors.danger },
  timeout: { emoji: '🔇', label: 'Timeout', color: colors.warning },
  untimeout: { emoji: '🔊', label: 'Timeout removido', color: colors.success },
  warn: { emoji: '⚠️', label: 'Advertencia', color: colors.warning },
  clearwarns: { emoji: '🧾', label: 'Advertencias limpiadas', color: colors.success },
  clear: { emoji: '🧹', label: 'Limpieza de mensajes', color: colors.primary },
  lock: { emoji: '🔒', label: 'Canal bloqueado', color: colors.warning },
  unlock: { emoji: '🔓', label: 'Canal desbloqueado', color: colors.success },
  slowmode: { emoji: '🐢', label: 'Modo lento', color: colors.warning },
  shutdown: { emoji: '🛑', label: 'Apagado del bot', color: colors.danger },
};

async function logModAction({ guild, action, moderator, target, reason, extra }) {
  addModerationLog({ guildId: guild.id, action, moderatorId: moderator.id, targetId: target?.id, reason, extra });
  if (!getLogChannel(guild)) return;
  const meta = ACTION_LABELS[action] || { emoji: '🛡️', label: action, color: colors.primary };
  const built = ui.card(meta.color).section(
    `### ${meta.emoji} ${meta.label}\n${ui.fields([
      ['Moderador', `<@${moderator.id}>`],
      ['Usuario', target ? `<@${target.id}> (\`${target.id}\`)` : null],
      ['Razón', reason],
      ['Detalles', extra],
    ])}`,
    { thumbnail: target ? avatarOf(target) : avatarOf(moderator) },
  ).footer(ui.ts(Date.now(), 'f'));
  await send(guild, ui.message(built), 'modAction');
}

async function logMemberJoin(member, client, invite) {
  if (!getLogChannel(member.guild)) return;
  const accountAgeDays = Math.floor((Date.now() - member.user.createdTimestamp) / 86400000);
  const built = ui.card(colors.success).section(
    `### 📥 Miembro nuevo\n${member} (\`${member.id}\`)\n${ui.fields([
      ['Cuenta creada', `${ui.ts(member.user.createdTimestamp)} (hace ${accountAgeDays} días)`],
      ['Miembros totales', String(member.guild.memberCount)],
      ['Invitado por', invite?.inviterId ? `<@${invite.inviterId}> · ${invite.total} invitación(es)` : null],
    ])}${accountAgeDays < 3 ? '\n⚠️ **Cuenta reciente:** tiene menos de 3 días.' : ''}`,
    { thumbnail: avatarOf(member.user) },
  ).footer(ui.ts(Date.now(), 'f'));
  await send(member.guild, ui.message(built), 'memberJoin');
}

async function logMemberLeave(member) {
  if (!getLogChannel(member.guild)) return;
  const built = ui.card(colors.danger).section(
    `### 📤 Miembro salió\n${member.user.username} (\`${member.id}\`)\n**Miembros totales:** ${member.guild.memberCount}`,
    { thumbnail: avatarOf(member.user) },
  ).footer(ui.ts(Date.now(), 'f'));
  await send(member.guild, ui.message(built), 'memberLeave');
}

module.exports = { logMessageDelete, logMessageEdit, logModAction, logMemberJoin, logMemberLeave };
