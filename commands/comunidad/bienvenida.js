const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const welcome = require('../../src/features/welcome');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

const CUSTOM_EMOJI = /^<a?:\w{2,32}:\d{17,20}>$/;
// Solo emojis (con variantes, tonos de piel y uniones), sin texto extra.
const UNICODE_EMOJI = /^(?=.*(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|⃣))[\p{Extended_Pictographic}\p{Emoji_Component}‍️]{1,16}$/u;

module.exports = {
  data: new SlashCommandBuilder()
    .setName('bienvenida')
    .setDescription('Configura el mensaje de bienvenida')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName('canal').setDescription('Canal donde se dan las bienvenidas (las activa)')
      .addChannelOption((option) => option.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((sub) => sub.setName('titulo').setDescription('Título de la bienvenida. Usa {server}, {username} y {count}')
      .addStringOption((option) => option.setName('texto').setDescription('Título').setRequired(true).setMaxLength(150)))
    .addSubcommand((sub) => sub.setName('mensaje').setDescription('Texto bajo el título. Usa {user}, {username}, {server} y {count}')
      .addStringOption((option) => option.setName('texto').setDescription('Mensaje (usa \\n para saltos de línea)').setRequired(true).setMaxLength(600)))
    .addSubcommand((sub) => sub.setName('imagen').setDescription('Muestra u oculta la tarjeta con imagen al final')
      .addBooleanOption((option) => option.setName('mostrar').setDescription('¿Mostrar la imagen?').setRequired(true)))
    .addSubcommandGroup((group) => group.setName('canales').setDescription('Lista de canales relevantes')
      .addSubcommand((sub) => sub.setName('agregar').setDescription('Agrega o cambia un canal de la lista')
        .addChannelOption((option) => option.setName('canal').setDescription('Canal').setRequired(true)
          .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum, ChannelType.GuildVoice))
        .addStringOption((option) => option.setName('descripcion').setDescription('Texto junto al canal').setMaxLength(150)))
      .addSubcommand((sub) => sub.setName('quitar').setDescription('Quita un canal de la lista')
        .addChannelOption((option) => option.setName('canal').setDescription('Canal').setRequired(true)))
      .addSubcommand((sub) => sub.setName('auto').setDescription('Vuelve a detectar los canales solos por su nombre')))
    .addSubcommandGroup((group) => group.setName('botones').setDescription('Botones de enlace (Wiki, Tienda, Web...)')
      .addSubcommand((sub) => sub.setName('agregar').setDescription('Agrega o cambia un botón de enlace')
        .addStringOption((option) => option.setName('texto').setDescription('Texto del botón (ej: Wiki)').setRequired(true).setMaxLength(80))
        .addStringOption((option) => option.setName('enlace').setDescription('Enlace que abre (https://...)').setRequired(true).setMaxLength(512))
        .addStringOption((option) => option.setName('emoji').setDescription('Emoji opcional (ej: 📘)').setMaxLength(64)))
      .addSubcommand((sub) => sub.setName('quitar').setDescription('Quita un botón por su texto')
        .addStringOption((option) => option.setName('texto').setDescription('Texto del botón').setRequired(true).setMaxLength(80))))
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
    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    const guildId = guild.id;
    const fail = (title, text) => interaction.reply(ui.error(title, text, { ephemeral: true }));

    if (!group && sub === 'probar') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const payload = await welcome.buildWelcome(interaction.member, welcome.getWelcomeSettings(guildId));
      return ui.respond(interaction, payload);
    }

    const current = welcome.getWelcomeSettings(guildId);
    let changed = null;

    if (group === 'canales') {
      // La primera vez se parte de los canales detectados para no perderlos.
      const list = Array.isArray(current.channels) ? [...current.channels] : welcome.detectChannels(guild);
      if (sub === 'auto') {
        changed = welcome.saveWelcomeSettings(guildId, { channels: null });
      } else {
        const channel = interaction.options.getChannel('canal');
        const index = list.findIndex((item) => item.id === channel.id);
        if (sub === 'agregar') {
          const description = interaction.options.getString('descripcion') ?? (index >= 0 ? list[index].description : welcome.suggestedDescription(channel));
          if (index >= 0) list[index] = { id: channel.id, description };
          else if (list.length >= welcome.MAX_CHANNELS) return fail('Lista llena', `Caben ${welcome.MAX_CHANNELS} canales. Quita uno primero.`);
          else list.push({ id: channel.id, description });
        }
        if (sub === 'quitar') {
          if (index < 0) return fail('No está en la lista', `${channel} no aparece en la bienvenida.`);
          list.splice(index, 1);
        }
        changed = welcome.saveWelcomeSettings(guildId, { channels: list });
      }
    }

    if (group === 'botones') {
      const label = interaction.options.getString('texto').trim();
      const buttons = [...current.buttons];
      const index = buttons.findIndex((item) => item.label.toLowerCase() === label.toLowerCase());
      if (sub === 'agregar') {
        const url = interaction.options.getString('enlace').trim();
        const emoji = interaction.options.getString('emoji')?.trim() || null;
        if (!/^https?:\/\/\S+$/i.test(url)) return fail('Enlace inválido', 'Usa un enlace que empiece con https://');
        if (emoji && !CUSTOM_EMOJI.test(emoji) && !UNICODE_EMOJI.test(emoji)) return fail('Emoji inválido', 'Usa un emoji normal (📘) o uno del servidor.');
        const button = { label, url, emoji };
        if (index >= 0) buttons[index] = button;
        else if (buttons.length >= welcome.MAX_BUTTONS) return fail('Demasiados botones', `Caben ${welcome.MAX_BUTTONS} botones. Quita uno primero.`);
        else buttons.push(button);
      }
      if (sub === 'quitar') {
        if (index < 0) return fail('No existe ese botón', `No hay ningún botón llamado **${label}**.`);
        buttons.splice(index, 1);
      }
      changed = welcome.saveWelcomeSettings(guildId, { buttons });
    }

    if (!group) {
      if (sub === 'canal') changed = welcome.saveWelcomeSettings(guildId, { channelId: interaction.options.getChannel('canal').id, enabled: true });
      if (sub === 'titulo') changed = welcome.saveWelcomeSettings(guildId, { title: interaction.options.getString('texto') });
      if (sub === 'mensaje') changed = welcome.saveWelcomeSettings(guildId, { message: interaction.options.getString('texto').replace(/\\n/g, '\n') });
      if (sub === 'imagen') changed = welcome.saveWelcomeSettings(guildId, { showImage: interaction.options.getBoolean('mostrar') });
      if (sub === 'estado') changed = welcome.saveWelcomeSettings(guildId, { enabled: interaction.options.getBoolean('activas') });
      if (sub === 'reglas') changed = welcome.saveWelcomeSettings(guildId, { rulesChannelId: interaction.options.getChannel('canal')?.id || null });
      if (sub === 'rol') {
        const role = interaction.options.getRole('rol');
        if (role && (!role.editable || role.managed)) {
          return fail('No puedo dar ese rol', 'Debe estar por debajo de mi rol y no ser de una integración.');
        }
        changed = welcome.saveWelcomeSettings(guildId, { roleId: role?.id || null });
      }
    }

    const view = changed ? welcome.getWelcomeSettings(guildId) : current;
    const channels = welcome.resolveChannels(guild, view);
    const card = ui.card(colors.pink)
      .text(`### 👋 Bienvenidas${changed ? ' · guardado' : ''}\n${ui.fields([
        ['Estado', view.enabled ? '🟢 Activas' : '🔴 Desactivadas'],
        ['Canal', view.channelId ? `<#${view.channelId}>` : 'Sin canal'],
        ['Rol automático', view.roleId ? `<@&${view.roleId}>` : 'Ninguno'],
        ['Imagen', view.showImage !== false ? 'Se muestra' : 'Oculta'],
        ['Botón de reglas', view.rulesChannelId ? `<#${view.rulesChannelId}>` : 'Ninguno'],
      ])}`)
      .separator()
      .text(`**Título:** ${ui.truncate(view.title, 150)}\n**Mensaje:**\n> ${ui.truncate(view.message, 600).replace(/\n/g, '\n> ')}`)
      .text(`**Canales relevantes** ${Array.isArray(view.channels) ? '(lista propia)' : '(detectados por nombre)'}\n${channels.length
        ? channels.map((item) => `› <#${item.id}> ${item.description || ''}`.trim()).join('\n')
        : 'Ninguno. Agrega con `/bienvenida canales agregar`.'}`)
      .text(`**Botones de enlace**\n${view.buttons.length
        ? view.buttons.map((item) => `${item.emoji ? `${item.emoji} ` : ''}[${item.label}](${item.url})`).join('\n')
        : 'Ninguno. Agrega con `/bienvenida botones agregar`.'}`)
      .footer('Prueba cómo se ve con /bienvenida probar');
    return interaction.reply(ui.message(card, { ephemeral: true }));
  },
};
