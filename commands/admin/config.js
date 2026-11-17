const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { getGuildSettings, saveGuildSettings } = require('../../utils/database');
const config = require('../../config');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

function getSettings(guildId) {
  const settings = getGuildSettings(guildId, { ...config.defaultGuildSettings, minecraft: { ...config.defaultGuildSettings.minecraft } });
  settings.minecraft = { ...config.defaultGuildSettings.minecraft, ...(settings.minecraft || {}) };
  return settings;
}

function viewCard(guild, settings) {
  const channel = (id) => (id ? `<#${id}>` : 'Sin configurar');
  const staff = settings.ticketStaffRoleIds?.length ? settings.ticketStaffRoleIds.map((id) => `<@&${id}>`).join(', ') : 'Sin configurar';
  return ui.card(colors.primary)
    .section(`### ⚙️ Configuración de ${guild.name}`, { thumbnail: guild.iconURL({ size: 128, extension: 'png' }) || undefined })
    .separator()
    .text(`**📋 Canales**\n${ui.fields([
      ['Logs', channel(settings.logChannelId)],
      ['Transcripciones', channel(settings.transcriptChannelId)],
      ['Invitaciones', channel(settings.inviteChannelId)],
      ['Sugerencias', channel(settings.suggestionsChannelId)],
      ['Bienvenidas', settings.welcome?.channelId ? `${channel(settings.welcome.channelId)} (${settings.welcome.enabled ? 'activas' : 'desactivadas'})` : 'Sin configurar · usa /bienvenida'],
      ['Estado de Minecraft', settings.mcStatus ? channel(settings.mcStatus.channelId) : 'Sin publicar · usa /mcpanel'],
    ])}`)
    .text(`**🎫 Tickets**\n${ui.fields([
      ['Staff', staff],
      ['Mención al abrir', settings.ticketPing || 'Ninguna'],
      ['Categoría por defecto', settings.ticketCategoryName],
    ])}`)
    .text(`**⛏️ Minecraft**\n${ui.fields([['Servidor consultado', `\`${settings.minecraft.host}:${settings.minecraft.port}\``]])}`);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('Configura el bot para este servidor')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption((option) => option.setName('accion').setDescription('Qué quieres ver o cambiar').setRequired(true).addChoices(
      { name: 'Ver configuración', value: 'view' },
      { name: 'Canal de logs', value: 'log-channel' },
      { name: 'Canal de transcripciones', value: 'transcript-channel' },
      { name: 'Canal de invitaciones', value: 'invite-channel' },
      { name: 'Canal de sugerencias', value: 'suggestions-channel' },
      { name: 'Categoría de tickets por defecto', value: 'ticket-category' },
      { name: 'Mención de tickets', value: 'ticket-ping' },
      { name: 'Agregar rol de staff de tickets', value: 'staff-role' },
      { name: 'Quitar rol de staff de tickets', value: 'staff-role-remove' },
      { name: 'Servidor de Minecraft', value: 'mc-host' },
      { name: 'Puerto de Minecraft', value: 'mc-port' },
    ))
    .addChannelOption((option) => option.setName('canal').setDescription('Canal a configurar').addChannelTypes(ChannelType.GuildText))
    .addRoleOption((option) => option.setName('rol').setDescription('Rol de staff de tickets'))
    .addStringOption((option) => option.setName('valor').setDescription('Texto, dirección o puerto').setMaxLength(200)),

  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.Administrator))) return;
    const action = interaction.options.getString('accion');
    const settings = getSettings(interaction.guild.id);
    const channel = interaction.options.getChannel('canal');
    const role = interaction.options.getRole('rol');
    const value = interaction.options.getString('valor')?.trim();
    const fail = (title, text) => interaction.reply(ui.error(title, text, { ephemeral: true }));

    if (action === 'view') return interaction.reply(ui.message(viewCard(interaction.guild, settings), { ephemeral: true }));

    const channelKeys = {
      'log-channel': 'logChannelId',
      'transcript-channel': 'transcriptChannelId',
      'invite-channel': 'inviteChannelId',
      'suggestions-channel': 'suggestionsChannelId',
    };
    if (channelKeys[action]) {
      if (!channel) return fail('Falta el canal', 'Elige un canal de texto en la opción `canal`.');
      settings[channelKeys[action]] = channel.id;
    } else if (action === 'ticket-category') {
      if (!value || value.length > 90) return fail('Nombre inválido', 'Escribe un nombre de categoría de hasta 90 caracteres en `valor`.');
      settings.ticketCategoryName = value;
    } else if (action === 'ticket-ping') {
      if (!value) return fail('Falta la mención', 'Escribe la mención en `valor` (por ejemplo `<@&ID>`).');
      settings.ticketPing = value;
    } else if (action === 'staff-role') {
      if (!role) return fail('Falta el rol', 'Elige el rol en la opción `rol`.');
      settings.ticketStaffRoleIds = [...new Set([...(settings.ticketStaffRoleIds || []), role.id])];
    } else if (action === 'staff-role-remove') {
      if (!role) return fail('Falta el rol', 'Elige el rol en la opción `rol`.');
      settings.ticketStaffRoleIds = (settings.ticketStaffRoleIds || []).filter((id) => id !== role.id);
    } else if (action === 'mc-host') {
      if (!value || !/^[a-z0-9.-]+$/i.test(value)) return fail('Dirección inválida', 'Escribe un dominio o una IP válida en `valor`.');
      settings.minecraft.host = value;
    } else if (action === 'mc-port') {
      const port = Number(value);
      if (!Number.isInteger(port) || port < 1 || port > 65535) return fail('Puerto inválido', 'Usa un puerto entre 1 y 65535.');
      settings.minecraft.port = port;
    }

    saveGuildSettings(interaction.guild.id, settings);
    const card = viewCard(interaction.guild, settings);
    return interaction.reply(ui.message([ui.card(colors.success).text('**✅ Configuración guardada**').build(), card.build()], { ephemeral: true }));
  },
};
