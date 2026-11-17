// Paneles de roles por botones: cada rol es una fila con su boton; al
// pulsarlo se da o se quita el rol. Se administran con /roles.
const { ButtonBuilder, ButtonStyle, MessageFlags, PermissionFlagsBits } = require('discord.js');
const db = require('../../utils/database');
const ui = require('../ui/components');
const { colors, icons } = require('../ui/theme');

const MAX_ROLES = 10;
// Roles que nunca se entregan con un boton, por seguridad.
const DANGEROUS = [
  PermissionFlagsBits.Administrator, PermissionFlagsBits.ManageGuild, PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.ManageChannels, PermissionFlagsBits.BanMembers, PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.ManageMessages, PermissionFlagsBits.MentionEveryone,
  PermissionFlagsBits.ManageWebhooks,
];

function validateRole(guild, role) {
  if (!role || role.id === guild.id) return 'No puedes usar el rol @everyone.';
  if (role.managed) return 'Ese rol lo administra una integración o un bot.';
  if (!role.editable) return 'Ese rol está por encima del mío; súbeme en la lista de roles o elige otro.';
  if (DANGEROUS.some((permission) => role.permissions.has(permission))) return 'Ese rol tiene permisos de moderación o administración; no se puede entregar con un botón.';
  return null;
}

function buildPanelMessage(guild, panel) {
  const built = ui.card(colors.primary).text(`### ${panel.title}${panel.description ? `\n${panel.description}` : ''}`);
  if (panel.roles.length) built.separator();
  for (const entry of panel.roles) {
    const role = guild.roles.cache.get(entry.roleId);
    const name = entry.label || role?.name || 'Rol';
    const button = new ButtonBuilder()
      .setCustomId(`roles:toggle:${panel.id}:${entry.roleId}`)
      .setLabel('Obtener / quitar')
      .setStyle(ButtonStyle.Secondary);
    if (entry.emoji) button.setEmoji(entry.emoji);
    built.section(`**${entry.emoji ? `${entry.emoji} ` : ''}${name}**${entry.description ? `\n-# ${entry.description}` : ''}`, { button });
  }
  if (!panel.roles.length) built.text('-# Este panel todavía no tiene roles. Agrégalos con `/roles agregar`.');
  built.footer('Pulsa un botón para recibir el rol; púlsalo otra vez para quitártelo.');
  return ui.message(built);
}

async function refreshPanel(guild, panel) {
  const channel = await guild.channels.fetch(panel.channelId).catch(() => null);
  if (!channel?.isTextBased()) return null;
  const payload = buildPanelMessage(guild, panel);
  if (panel.messageId) {
    const edited = await channel.messages.edit(panel.messageId, payload).catch(() => null);
    if (edited) return edited;
  }
  const sent = await channel.send(payload);
  db.updateRolePanel(panel.id, { messageId: sent.id });
  return sent;
}

async function toggle(interaction, panelId, roleId) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const panel = db.getRolePanel(interaction.guild.id, Number(panelId));
  if (!panel || !panel.roles.some((entry) => entry.roleId === roleId)) {
    return ui.respond(interaction, ui.error('Rol no disponible', 'Este rol ya no está en el panel.'));
  }
  const role = interaction.guild.roles.cache.get(roleId);
  const problem = validateRole(interaction.guild, role);
  if (problem) return ui.respond(interaction, ui.error('No puedo darte ese rol', problem));

  const member = interaction.member;
  if (member.roles.cache.has(role.id)) {
    await member.roles.remove(role, 'Panel de roles');
    return ui.respond(interaction, ui.info('Rol quitado', `Ya no tienes el rol ${role}.`));
  }
  await member.roles.add(role, 'Panel de roles');
  return ui.respond(interaction, ui.success('Rol asignado', `Ahora tienes el rol ${role}. ${icons.brand}`));
}

async function handleComponent(interaction, args) {
  const [action, panelId, roleId] = args;
  if (action === 'toggle') return toggle(interaction, panelId, roleId);
  return null;
}

module.exports = { MAX_ROLES, validateRole, buildPanelMessage, refreshPanel, handleComponent };
