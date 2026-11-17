const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const welcome = require('../../src/features/welcome');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('bienvenida')
    .setDescription('Configura las bienvenidas con tarjeta de imagen')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName('canal').setDescription('Canal donde se dan las bienvenidas (las activa)')
      .addChannelOption((option) => option.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((sub) => sub.setName('mensaje').setDescription('Texto de bienvenida. Usa {user}, {username}, {server} y {count}')
      .addStringOption((option) => option.setName('texto').setDescription('Mensaje').setRequired(true).setMaxLength(600)))
    .addSubcommand((sub) => sub.setName('rol').setDescription('Rol automático al entrar (vacío para quitarlo)')
      .addRoleOption((option) => option.setName('rol').setDescription('Rol')))
    .addSubcommand((sub) => sub.setName('reglas').setDescription('Canal de reglas para el botón (vacío para quitarlo)')
      .addChannelOption((option) => option.setName('canal').setDescription('Canal de reglas').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((sub) => sub.setName('estado').setDescription('Activa o desactiva las bienvenidas')
      .addBooleanOption((option) => option.setName('activas').setDescription('¿Activas?').setRequired(true)))
    .addSubcommand((sub) => sub.setName('probar').setDescription('Muestra una vista previa contigo como nuevo miembro'))
    .addSubcommand((sub) => sub.setName('ver').setDescription('Muestra la configuración actual')),

  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageGuild))) return;
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'probar') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const payload = await welcome.buildWelcome(interaction.member, welcome.getWelcomeSettings(guildId));
      return ui.respond(interaction, payload);
    }

    let changed = null;
    if (sub === 'canal') changed = welcome.saveWelcomeSettings(guildId, { channelId: interaction.options.getChannel('canal').id, enabled: true });
    if (sub === 'mensaje') changed = welcome.saveWelcomeSettings(guildId, { message: interaction.options.getString('texto') });
    if (sub === 'estado') changed = welcome.saveWelcomeSettings(guildId, { enabled: interaction.options.getBoolean('activas') });
    if (sub === 'reglas') changed = welcome.saveWelcomeSettings(guildId, { rulesChannelId: interaction.options.getChannel('canal')?.id || null });
    if (sub === 'rol') {
      const role = interaction.options.getRole('rol');
      if (role && (!role.editable || role.managed)) {
        return interaction.reply(ui.error('No puedo dar ese rol', 'Debe estar por debajo de mi rol y no ser de una integración.', { ephemeral: true }));
      }
      changed = welcome.saveWelcomeSettings(guildId, { roleId: role?.id || null });
    }

    const current = changed || welcome.getWelcomeSettings(guildId);
    const view = ui.card(colors.pink)
      .text(`### 👋 Bienvenidas ${changed ? '· guardado' : ''}\n${ui.fields([
        ['Estado', current.enabled ? '🟢 Activas' : '🔴 Desactivadas'],
        ['Canal', current.channelId ? `<#${current.channelId}>` : 'Sin canal'],
        ['Rol automático', current.roleId ? `<@&${current.roleId}>` : 'Ninguno'],
        ['Botón de reglas', current.rulesChannelId ? `<#${current.rulesChannelId}>` : 'Ninguno'],
      ])}`)
      .text(`**Mensaje:**\n> ${ui.truncate(current.message, 600).replace(/\n/g, '\n> ')}`)
      .footer('Prueba cómo se ve con /bienvenida probar');
    return interaction.reply(ui.message(view, { ephemeral: true }));
  },
};
