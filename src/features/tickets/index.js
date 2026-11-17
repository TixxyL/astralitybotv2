// Sistema de tickets: panel con un boton por tipo, formulario propio por
// tipo, categorias separadas, reclamar, cerrar con motivo, transcripcion
// HTML, reabrir/eliminar, calificacion y cierre automatico por inactividad.
const {
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  LabelBuilder,
  MessageFlags,
  ModalBuilder,
  PermissionFlagsBits,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const config = require('../../../config');
const db = require('../../../utils/database');
const { isStaffMember, isAdmin } = require('../../../utils/permissions');
const ui = require('../../ui/components');
const { colors, icons } = require('../../ui/theme');
const { buildTranscript } = require('./transcript');

const TYPES = config.tickets.types;
const LEGACY_TYPES = {
  'soporte-general': 'general',
  'soporte-tecnico': 'tecnico',
  facturacion: 'tienda',
  'reportar-usuario': 'reporte',
};

function getType(id) {
  return TYPES.find((type) => type.id === id) || null;
}

function typeLabel(ticket) {
  const type = getType(ticket?.type);
  if (type) return `${type.emoji} ${type.label}`;
  return ticket?.reason ? `🎫 ${ticket.reason}` : '🎫 Soporte';
}

function settingsFor(guildId) {
  return db.getGuildSettings(guildId, config.defaultGuildSettings);
}

function ticketNumber(id) {
  return `#${String(id || 0).padStart(4, '0')}`;
}

function formatDuration(ms) {
  const minutes = Math.max(1, Math.round(ms / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  return [days && `${days} d`, hours && `${hours} h`, (!days && mins) && `${mins} min`].filter(Boolean).join(' ') || '1 min';
}

function memberIsStaff(interaction) {
  return isAdmin(interaction.user.id) || isStaffMember(interaction.member);
}

// ---------- Panel ----------
function typeButton(type) {
  return new ButtonBuilder()
    .setCustomId(`ticket:open:${type.id}`)
    .setLabel('Abrir')
    .setEmoji(type.emoji)
    .setStyle(ButtonStyle.Secondary);
}

function buildPanel(guild) {
  const panel = ui.card(colors.primary)
    .section(
      `### ${icons.ticket} Centro de soporte · ${guild.name}\n` +
      '¿Necesitas ayuda? Elige el tipo de ticket, responde un formulario corto y se creará un canal privado con el staff.',
      { thumbnail: guild.iconURL({ size: 256, extension: 'png' }) || undefined },
    )
    .separator();
  for (const type of TYPES) {
    panel.section(`**${type.emoji} ${type.label}**\n-# ${type.description}`, { button: typeButton(type) });
  }
  return panel
    .separator()
    .footer('Solo puedes tener un ticket abierto a la vez · No abras tickets de broma 💜');
}

function typePicker(ephemeral = true) {
  const picker = ui.card(colors.primary).text(`**${icons.ticket} ¿Qué tipo de ticket necesitas?**\nElige una opción y completa el formulario.`);
  for (const type of TYPES) picker.section(`**${type.emoji} ${type.label}**\n-# ${type.description}`, { button: typeButton(type) });
  return ui.message(picker, { ephemeral });
}

// ---------- Abrir ----------
async function findOpenTicket(guild, userId) {
  const ticket = db.getOpenTicketByOwner(guild.id, userId);
  if (!ticket) return null;
  const channel = guild.channels.cache.get(ticket.channelId) || await guild.channels.fetch(ticket.channelId).catch(() => null);
  if (!channel) {
    db.markTicketDeleted(ticket.channelId);
    return null;
  }
  return channel;
}

async function openForm(interaction, typeId) {
  const type = getType(typeId);
  if (!type) return interaction.reply(ui.error('Tipo no disponible', 'Ese tipo de ticket ya no existe. Usa el panel actualizado.', { ephemeral: true }));

  const existing = await findOpenTicket(interaction.guild, interaction.user.id);
  if (existing) {
    return interaction.reply(ui.warning('Ya tienes un ticket abierto', `Continúa en ${existing}. Cuando se cierre podrás abrir otro.`, { ephemeral: true }));
  }

  const modal = new ModalBuilder()
    .setCustomId(`ticket:form:${type.id}`)
    .setTitle(ui.truncate(`${type.emoji} ${type.label}`, 45));
  for (const question of type.questions.slice(0, 5)) {
    const input = new TextInputBuilder()
      .setCustomId(question.id)
      .setStyle(question.style === 'paragraph' ? TextInputStyle.Paragraph : TextInputStyle.Short)
      .setRequired(Boolean(question.required))
      .setMaxLength(question.max || (question.style === 'paragraph' ? 1000 : 100));
    if (question.placeholder) input.setPlaceholder(question.placeholder);
    const label = new LabelBuilder().setLabel(ui.truncate(question.label, 45)).setTextInputComponent(input);
    if (question.description) label.setDescription(ui.truncate(question.description, 100));
    modal.addLabelComponents(label);
  }
  return interaction.showModal(modal);
}

function channelName(ticketId, user) {
  const base = (user.username || 'usuario').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'usuario';
  return `ticket-${String(ticketId).padStart(4, '0')}-${base}`.slice(0, 90);
}

async function getCategory(guild, name, staffRoleIds) {
  const existing = guild.channels.cache.find((channel) => channel.type === ChannelType.GuildCategory && channel.name.toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  return guild.channels.create({
    name,
    type: ChannelType.GuildCategory,
    permissionOverwrites: [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: guild.client.user.id, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ManageChannels, PermissionFlagsBits.SendMessages] },
      ...staffRoleIds.map((roleId) => ({ id: roleId, allow: [PermissionFlagsBits.ViewChannel] })),
    ],
  });
}

function welcomeMessage(guild, user, type, ticketId, answers, settings) {
  const answerText = answers.length
    ? answers.map((answer) => `**${answer.label}**\n${ui.truncate(answer.value, 1000)}`).join('\n\n')
    : '-# Sin datos del formulario.';
  const welcome = ui.card(colors.primary)
    .text(`-# 🔔 ${settings.ticketPing || 'Staff'} · nuevo ticket`)
    .section(
      `### ${type.emoji} Ticket ${ticketNumber(ticketId)} · ${type.label}\n` +
      `¡Hola ${user}! Gracias por escribirnos, un miembro del staff te atenderá pronto.\n` +
      '-# Mientras esperas puedes agregar capturas o más detalles.',
      { thumbnail: user.displayAvatarURL({ size: 128, extension: 'png' }) },
    )
    .separator()
    .text(answerText)
    .separator()
    .buttons(
      new ButtonBuilder().setCustomId('ticket:claim').setLabel('Reclamar').setEmoji(icons.claim).setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('ticket:close').setLabel('Cerrar ticket').setEmoji(icons.lock).setStyle(ButtonStyle.Danger),
    )
    .brandFooter(`Abierto ${ui.ts(Date.now())}`);
  return ui.message(welcome, { allowedMentions: { parse: ['users', 'roles'] } });
}

async function submitForm(interaction, typeId) {
  const type = getType(typeId);
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  if (!type) return ui.respond(interaction, ui.error('Tipo no disponible', 'Ese tipo de ticket ya no existe.'));

  const guild = interaction.guild;
  const user = interaction.user;
  const existing = await findOpenTicket(guild, user.id);
  if (existing) return ui.respond(interaction, ui.warning('Ya tienes un ticket abierto', `Continúa en ${existing}.`));

  const answers = type.questions
    .map((question) => ({ id: question.id, label: question.label, value: (interaction.fields.getTextInputValue(question.id) || '').trim() }))
    .filter((answer) => answer.value);

  const settings = settingsFor(guild.id);
  const staffRoleIds = (settings.ticketStaffRoleIds || []).filter((roleId) => guild.roles.cache.has(roleId));
  const ticketId = db.createTicket({
    guildId: guild.id,
    channelId: `pendiente-${user.id}-${Date.now()}`,
    ownerId: user.id,
    reason: type.label,
    type: type.id,
    answers,
  });
  if (!ticketId) return ui.respond(interaction, ui.error('No se pudo crear el ticket', 'Inténtalo de nuevo en unos segundos.'));

  try {
    const category = await getCategory(guild, type.category || settings.ticketCategoryName || 'TICKETS', staffRoleIds);
    const channel = await guild.channels.create({
      name: channelName(ticketId, user),
      type: ChannelType.GuildText,
      parent: category.id,
      topic: `ticket-owner:${user.id};status:open;type:${type.id};id:${ticketId}`,
      permissionOverwrites: [
        { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
        {
          id: guild.client.user.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageChannels,
            PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks],
        },
        ...staffRoleIds.map((roleId) => ({
          id: roleId,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.AttachFiles],
        })),
        {
          id: user.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory,
            PermissionFlagsBits.AttachFiles, PermissionFlagsBits.EmbedLinks],
        },
      ],
    });
    db.attachTicketChannel(ticketId, channel.id);
    await channel.send(welcomeMessage(guild, user, type, ticketId, answers, settings));

    const done = ui.card(colors.success)
      .text(`**${icons.success} Ticket ${ticketNumber(ticketId)} creado**\nTe esperamos en ${channel}.`)
      .buttons(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Ir al ticket').setURL(channel.url));
    return ui.respond(interaction, ui.message(done));
  } catch (error) {
    console.error('[TICKETS] No se pudo crear el canal:', error);
    db.deleteTicketRecord(ticketId);
    return ui.respond(interaction, ui.error('No se pudo crear el ticket', 'Me faltan permisos para crear canales. Avisa a un administrador.'));
  }
}

// ---------- Reclamar ----------
async function claim(interaction) {
  if (!memberIsStaff(interaction)) {
    return interaction.reply(ui.error('Solo staff', 'Solo el staff puede reclamar tickets.', { ephemeral: true }));
  }
  const ticket = db.getTicket(interaction.channelId);
  if (!ticket || ticket.status !== 'open') {
    return interaction.reply(ui.error('Ticket no disponible', 'Este ticket ya no está abierto.', { ephemeral: true }));
  }
  if (ticket.claimedBy === interaction.user.id) {
    return interaction.reply(ui.info('Ya es tuyo', 'Ya reclamaste este ticket.', { ephemeral: true }));
  }
  db.claimTicket(interaction.channelId, interaction.user.id);
  db.setFirstStaff(interaction.channelId, interaction.user.id);
  const previous = ticket.claimedBy ? ` (antes lo tenía <@${ticket.claimedBy}>)` : '';
  await interaction.reply(ui.message(
    ui.card(colors.info).text(`${icons.claim} ${interaction.user} se encargará de este ticket${previous}.`),
  ));
}

// ---------- Cerrar ----------
async function askCloseReason(interaction) {
  const ticket = db.getTicket(interaction.channelId);
  const isOwner = ticket?.ownerId === interaction.user.id;
  if (!memberIsStaff(interaction) && !isOwner) {
    return interaction.reply(ui.error('Sin permiso', 'Solo el staff o quien abrió el ticket pueden cerrarlo.', { ephemeral: true }));
  }
  if (ticket && ticket.status !== 'open') {
    return interaction.reply(ui.info('Ya está cerrado', 'Este ticket ya fue cerrado.', { ephemeral: true }));
  }
  const modal = new ModalBuilder()
    .setCustomId('ticket:closeForm')
    .setTitle('Cerrar ticket')
    .addLabelComponents(
      new LabelBuilder()
        .setLabel('Motivo del cierre')
        .setDescription('Opcional. Se guarda en la transcripción y se le envía al usuario.')
        .setTextInputComponent(new TextInputBuilder().setCustomId('reason').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(300)),
    );
  return interaction.showModal(modal);
}

function closedCardButtons() {
  return [
    new ButtonBuilder().setCustomId('ticket:reopen').setLabel('Reabrir').setEmoji(icons.unlock).setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('ticket:delete').setLabel('Eliminar canal').setEmoji(icons.trash).setStyle(ButtonStyle.Danger),
  ];
}

function ratingButtons(channelId) {
  return [1, 2, 3, 4, 5].map((rating) => new ButtonBuilder()
    .setCustomId(`ticket:rate:${channelId}:${rating}`)
    .setLabel(`${rating}`)
    .setEmoji(icons.star)
    .setStyle(rating >= 4 ? ButtonStyle.Success : rating === 3 ? ButtonStyle.Primary : ButtonStyle.Secondary));
}

// Cierra un ticket (desde el formulario o por inactividad).
async function performClose(channel, closer, reason, { auto = false } = {}) {
  const guild = channel.guild;
  let ticket = db.getTicket(channel.id);
  if (!ticket) {
    // Ticket antiguo sin registro: se reconstruye desde el tema del canal.
    const ownerId = channel.topic?.match(/ticket-owner:(\d+)/)?.[1];
    if (!ownerId) return { ok: false, message: 'Este canal no es un ticket.' };
    db.createTicket({ guildId: guild.id, channelId: channel.id, ownerId, reason: 'Soporte' });
    ticket = db.getTicket(channel.id);
  }
  if (ticket.status !== 'open') return { ok: false, message: 'Este ticket ya estaba cerrado.' };

  const label = typeLabel(ticket);
  const { fileName, filePath, messageCount } = await buildTranscript(channel, { ticket, typeLabel: label, closedBy: closer, reason });
  db.closeTicket(channel.id, closer.id, reason || null);
  await channel.permissionOverwrites.edit(ticket.ownerId, { ViewChannel: false, SendMessages: false }).catch(() => {});

  const settings = settingsFor(guild.id);
  const owner = await guild.client.users.fetch(ticket.ownerId).catch(() => null);
  const attended = ticket.claimedBy || ticket.firstStaffId;
  const summary = ui.fields([
    ['Tipo', label],
    ['Usuario', `<@${ticket.ownerId}>`],
    ['Atendió', attended ? `<@${attended}>` : 'Nadie'],
    ['Cerrado por', auto ? 'Cierre automático (inactividad)' : `${closer}`],
    ['Motivo', reason || 'Sin motivo'],
    ['Duración', formatDuration(Date.now() - new Date(ticket.createdAt).getTime())],
    ['Mensajes', String(messageCount)],
  ]);

  // Canal de transcripciones (o el de logs).
  const transcriptChannelId = settings.transcriptChannelId || settings.logChannelId;
  const transcriptChannel = transcriptChannelId ? await guild.channels.fetch(transcriptChannelId).catch(() => null) : null;
  if (transcriptChannel?.isTextBased()) {
    const logCard = ui.card(colors.pink)
      .section(`### ${icons.lock} Ticket ${ticketNumber(ticket.id)} cerrado\n${summary}`, {
        thumbnail: owner?.displayAvatarURL({ size: 128, extension: 'png' }),
      })
      .file(fileName)
      .brandFooter(ui.ts(Date.now(), 'f'));
    await transcriptChannel.send(ui.message(logCard, { files: [{ attachment: filePath, name: fileName }] }))
      .catch((error) => console.error('[TICKETS] No se pudo publicar la transcripción:', error.message));
  }

  // Mensaje privado al usuario con la transcripcion y la encuesta.
  if (owner) {
    const dm = ui.card(colors.primary)
      .text(`### ${icons.ticket} Tu ticket ${ticketNumber(ticket.id)} en ${guild.name} fue cerrado\n${ui.fields([
        ['Tipo', label],
        ['Motivo', reason || 'Sin motivo'],
      ])}`)
      .file(fileName)
      .separator()
      .text(`**${icons.star} ¿Cómo te atendimos?**\nCalifica la atención de 1 a 5 estrellas. Solo puedes responder una vez.`)
      .buttons(ratingButtons(channel.id))
      .brandFooter();
    await owner.send(ui.message(dm, { files: [{ attachment: filePath, name: fileName }] })).catch(() => {});
  }

  const closed = ui.card(colors.neutral)
    .text(`### ${icons.lock} Ticket cerrado\n${auto ? 'Se cerró automáticamente por inactividad.' : `Cerrado por ${closer}.`}\n**Motivo:** ${reason || 'Sin motivo'}\n-# La transcripción se guardó y se envió al usuario.`)
    .buttons(closedCardButtons());
  await channel.send(ui.message(closed)).catch(() => {});
  return { ok: true };
}

async function submitClose(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const reason = (interaction.fields.getTextInputValue('reason') || '').trim() || null;
  const result = await performClose(interaction.channel, interaction.user, reason);
  if (!result.ok) return ui.respond(interaction, ui.error('No se pudo cerrar', result.message));
  return ui.respond(interaction, ui.success('Ticket cerrado', 'La transcripción se envió al canal de registros.'));
}

async function reopen(interaction) {
  if (!memberIsStaff(interaction)) return interaction.reply(ui.error('Solo staff', 'Solo el staff puede reabrir tickets.', { ephemeral: true }));
  const ticket = db.getTicket(interaction.channelId);
  if (!ticket || ticket.status !== 'closed') return interaction.reply(ui.error('No se puede reabrir', 'Este ticket no está cerrado.', { ephemeral: true }));
  db.reopenTicket(interaction.channelId);
  await interaction.channel.permissionOverwrites.edit(ticket.ownerId, {
    ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true,
  }).catch(() => {});
  await interaction.update(ui.message(ui.card(colors.success).text(`${icons.unlock} Ticket reabierto por ${interaction.user}. <@${ticket.ownerId}> ya puede escribir de nuevo.`), {
    allowedMentions: { users: [ticket.ownerId] },
  }));
}

async function remove(interaction) {
  if (!memberIsStaff(interaction)) return interaction.reply(ui.error('Solo staff', 'Solo el staff puede eliminar tickets.', { ephemeral: true }));
  const ticket = db.getTicket(interaction.channelId);
  if (ticket?.status === 'open') {
    return interaction.reply(ui.warning('Primero ciérralo', 'Cierra el ticket antes de eliminarlo para guardar la transcripción.', { ephemeral: true }));
  }
  await interaction.update(ui.message(ui.card(colors.danger).text(`${icons.trash} Eliminando el canal en 5 segundos... (por ${interaction.user})`)));
  db.markTicketDeleted(interaction.channelId);
  setTimeout(() => interaction.channel.delete(`Ticket eliminado por ${interaction.user.tag}`).catch(() => {}), 5000);
}

// ---------- Calificacion ----------
async function askRating(interaction, channelId, ratingValue) {
  const ticket = db.getTicket(channelId);
  const rating = Number(ratingValue);
  if (!ticket || ticket.ownerId !== interaction.user.id || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return interaction.reply(ui.error('Encuesta no disponible', 'Esta encuesta no está disponible para ti.', { ephemeral: true }));
  }
  const modal = new ModalBuilder()
    .setCustomId(`ticket:rateForm:${channelId}:${rating}`)
    .setTitle(`Tu calificación: ${'⭐'.repeat(rating)}`)
    .addLabelComponents(
      new LabelBuilder()
        .setLabel('¿Qué te pareció la atención?')
        .setDescription('Opcional, pero nos ayuda a mejorar.')
        .setTextInputComponent(new TextInputBuilder().setCustomId('comment').setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(1000)),
    );
  return interaction.showModal(modal);
}

async function submitRating(interaction, channelId, ratingValue, commentField = 'comment') {
  const ticket = db.getTicket(channelId);
  const rating = Number(ratingValue);
  let comment = '';
  try {
    comment = (interaction.fields.getTextInputValue(commentField) || '').trim();
  } catch {
    comment = '';
  }
  if (!ticket || ticket.ownerId !== interaction.user.id || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return interaction.reply(ui.error('Encuesta no disponible', 'Esta encuesta no está disponible para ti.', { ephemeral: true }));
  }
  const saved = db.addTicketRating({
    ticketId: ticket.id, guildId: ticket.guildId, channelId: ticket.channelId, ownerId: ticket.ownerId,
    staffId: ticket.claimedBy || ticket.firstStaffId, rating, comment,
  });
  const thanks = ui.card(colors.success).text(saved
    ? `**${icons.success} ¡Gracias por tu calificación!**\nCalificaste la atención con ${'⭐'.repeat(rating)} (${rating}/5).`
    : `**${icons.info} Ya respondiste esta encuesta.** ¡Gracias!`);
  if (interaction.isFromMessage?.()) await interaction.update(ui.message(thanks));
  else await interaction.reply(ui.message(thanks, { ephemeral: true }));
  if (!saved) return;

  const guild = await interaction.client.guilds.fetch(ticket.guildId).catch(() => null);
  if (!guild) return;
  const settings = settingsFor(guild.id);
  const target = await guild.channels.fetch(settings.transcriptChannelId || settings.logChannelId).catch(() => null);
  if (!target?.isTextBased()) return;
  const staffId = ticket.claimedBy || ticket.firstStaffId;
  const report = ui.card(rating >= 4 ? colors.success : rating === 3 ? colors.warning : colors.danger)
    .text(`### ${icons.star} Calificación del ticket ${ticketNumber(ticket.id)}\n${ui.fields([
      ['Usuario', `<@${ticket.ownerId}>`],
      ['Staff evaluado', staffId ? `<@${staffId}>` : 'No identificado'],
      ['Calificación', `${'⭐'.repeat(rating)} (${rating}/5)`],
      ['Comentario', comment || 'Sin comentario'],
    ])}`)
    .brandFooter(ui.ts(Date.now(), 'f'));
  await target.send(ui.message(report)).catch(() => {});
}

// ---------- Actividad y cierre automatico ----------
function onMessage(message) {
  if (!message.guild || message.author.bot) return;
  const looksLikeTicket = message.channel.name?.startsWith('ticket-') || message.channel.topic?.includes('ticket-owner:');
  if (!looksLikeTicket) return;
  const ticket = db.getTicket(message.channel.id);
  if (!ticket || ticket.status !== 'open') return;
  const staff = message.author.id !== ticket.ownerId && isStaffMember(message.member);
  if (staff) db.setFirstStaff(message.channel.id, message.author.id);
  db.touchTicketActivity(message.channel.id, staff ? 'staff' : 'owner');
}

async function checkInactivity(client) {
  const { enabled, warnHours, closeHours } = config.tickets.autoClose;
  if (!enabled) return;
  const now = Date.now();
  for (const ticket of db.getAllOpenTickets()) {
    // Solo se cierra si el staff respondio y se espera al usuario.
    if (ticket.lastActivityBy !== 'staff') continue;
    const guild = client.guilds.cache.get(ticket.guildId);
    const channel = guild?.channels.cache.get(ticket.channelId);
    if (!channel) continue;
    const idleMs = now - new Date(ticket.lastActivityAt || ticket.createdAt).getTime();

    if (!ticket.inactivityWarnedAt && idleMs >= warnHours * 3600000) {
      const closeAt = new Date(ticket.lastActivityAt || ticket.createdAt).getTime() + closeHours * 3600000;
      await channel.send(ui.message(
        ui.card(colors.warning).text(`### ⏰ ¿Sigues ahí, <@${ticket.ownerId}>?\nEl staff te respondió y estamos esperando tu respuesta. Si no escribes nada, este ticket se cerrará ${ui.ts(closeAt)}.`),
        { allowedMentions: { users: [ticket.ownerId] } },
      )).catch(() => {});
      db.markTicketInactivityWarned(ticket.channelId);
      continue;
    }

    if (ticket.inactivityWarnedAt && idleMs >= closeHours * 3600000) {
      await performClose(channel, client.user, `Sin respuesta del usuario en ${closeHours} horas`, { auto: true })
        .catch((error) => console.error('[TICKETS] Cierre automático fallido:', error.message));
    }
  }
}

// ---------- Router de botones / formularios ----------
async function handleComponent(interaction, args) {
  const [action, ...rest] = args;
  switch (action) {
    case 'open': return openForm(interaction, rest[0]);
    case 'form': return submitForm(interaction, rest[0]);
    case 'claim': return claim(interaction);
    case 'close': return askCloseReason(interaction);
    case 'closeForm': return submitClose(interaction);
    case 'reopen': return reopen(interaction);
    case 'delete': return remove(interaction);
    case 'rate': return askRating(interaction, rest[0], rest[1]);
    case 'rateForm': return submitRating(interaction, rest[0], rest[1]);
    default: return null;
  }
}

// IDs de los botones del bot anterior: los paneles y tickets viejos siguen funcionando.
async function handleLegacy(interaction) {
  const id = interaction.customId;
  if (id === 'crear_ticket') return interaction.reply(typePicker(true));
  if (id === 'ticket_motivo') return openForm(interaction, LEGACY_TYPES[interaction.values?.[0]] || 'general');
  if (id === 'reclamar_ticket') return claim(interaction);
  if (id === 'cerrar_ticket') return askCloseReason(interaction);
  if (id === 'eliminar_ticket') return remove(interaction);
  if (id.startsWith('ticket_rating_modal:')) {
    const [, channelId, rating] = id.split(':');
    return submitRating(interaction, channelId, rating, 'ticket_rating_comment');
  }
  if (id.startsWith('ticket_rating:')) {
    const [, channelId, rating] = id.split(':');
    return askRating(interaction, channelId, rating);
  }
  return null;
}

const LEGACY_IDS = ['crear_ticket', 'ticket_motivo', 'reclamar_ticket', 'cerrar_ticket', 'eliminar_ticket', 'ticket_rating:', 'ticket_rating_modal:'];

module.exports = {
  TYPES,
  getType,
  buildPanel,
  typePicker,
  findOpenTicket,
  performClose,
  onMessage,
  checkInactivity,
  handleComponent,
  handleLegacy,
  LEGACY_IDS,
  ticketNumber,
  typeLabel,
};
