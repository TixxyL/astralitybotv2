const { PermissionFlagsBits } = require('discord.js');
const config = require('../config');
const { getGuildSettings } = require('./database');

function isAdmin(userId) {
  return config.adminIds.includes(userId);
}

// Un usuario puede usar un comando si tiene el permiso de Discord pedido,
// si es Administrator, o si esta en la whitelist de config.adminIds.
function hasPermission(interaction, permission) {
  if (isAdmin(interaction.user.id)) return true;
  if (!interaction.member || !interaction.member.permissions) return false;
  return interaction.member.permissions.has(PermissionFlagsBits.Administrator) || interaction.member.permissions.has(permission);
}

// Staff de tickets: admins del bot, Administrator/ManageChannels o roles de staff configurados.
function isStaffMember(member) {
  if (!member) return false;
  if (isAdmin(member.id)) return true;
  const permissions = member.permissions;
  if (permissions?.has?.(PermissionFlagsBits.Administrator) || permissions?.has?.(PermissionFlagsBits.ManageChannels)) return true;
  const settings = getGuildSettings(member.guild.id, config.defaultGuildSettings);
  return settings.ticketStaffRoleIds?.some((roleId) => member.roles?.cache?.has(roleId)) || false;
}

function isTicketStaff(interaction) {
  if (isAdmin(interaction.user.id)) return true;
  return isStaffMember(interaction.member);
}

// Responde con un aviso de error y devuelve false si el usuario no tiene
// permiso; devuelve true si puede continuar.
async function requirePermission(interaction, permission, label) {
  if (hasPermission(interaction, permission)) return true;
  const ui = require('../src/ui/components');
  await ui.respond(interaction, ui.error('Permisos insuficientes', `No tienes permiso para usar \`/${label || interaction.commandName}\`.`, { ephemeral: true }));
  return false;
}

module.exports = { isAdmin, hasPermission, isStaffMember, isTicketStaff, requirePermission };
