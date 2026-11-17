// Sugerencias con votos: /sugerir abre un formulario, la sugerencia se
// publica en el canal configurado con botones de votar y un hilo para
// comentar. El staff cambia el estado con /sugerencia.
const { ButtonBuilder, ButtonStyle, LabelBuilder, MessageFlags, ModalBuilder, TextInputBuilder, TextInputStyle } = require('discord.js');
const config = require('../../config');
const db = require('../../utils/database');
const ui = require('../ui/components');
const { colors, icons } = require('../ui/theme');

const STATUS = {
  pending: { label: 'En revisión', emoji: '🕓', color: colors.primary, open: true },
  approved: { label: 'Aprobada', emoji: '✅', color: colors.success, open: false },
  denied: { label: 'Rechazada', emoji: '❌', color: colors.danger, open: false },
  implemented: { label: 'Implementada', emoji: '🚀', color: colors.pink, open: false },
};

function suggestionsChannelId(guildId) {
  return db.getGuildSettings(guildId, config.defaultGuildSettings).suggestionsChannelId || null;
}

function buildSuggestionMessage(suggestion, author) {
  const status = STATUS[suggestion.status] || STATUS.pending;
  const votes = db.getSuggestionVotes(suggestion.id);
  const total = votes.up + votes.down;
  const ratio = total ? votes.up / total : 0;

  const built = ui.card(status.color)
    .section(
      `### ${icons.idea} Sugerencia #${suggestion.id}\n**${suggestion.title}**\n${suggestion.content}`,
      { thumbnail: author?.displayAvatarURL({ size: 128, extension: 'png' }) || undefined },
    )
    .separator()
    .text(
      `${icons.up} **${votes.up}** · ${icons.down} **${votes.down}**\n${ui.bar(ratio, 12)} ${total ? `${Math.round(ratio * 100)}% a favor` : 'Sin votos todavía'}\n` +
      `**Estado:** ${status.emoji} ${status.label}`,
    );
  if (suggestion.staffId && suggestion.status !== 'pending') {
    built.text(`> **Respuesta de <@${suggestion.staffId}>:** ${suggestion.staffReason || 'Sin comentarios.'}`);
  }
  built.buttons(
    new ButtonBuilder().setCustomId(`sug:vote:${suggestion.id}:up`).setEmoji(icons.up).setLabel(String(votes.up))
      .setStyle(ButtonStyle.Success).setDisabled(!status.open),
    new ButtonBuilder().setCustomId(`sug:vote:${suggestion.id}:down`).setEmoji(icons.down).setLabel(String(votes.down))
      .setStyle(ButtonStyle.Danger).setDisabled(!status.open),
  );
  built.footer(`Sugerida por <@${suggestion.authorId}> · ${ui.ts(suggestion.createdAt)}`);
  return ui.message(built);
}

function suggestionModal() {
  return new ModalBuilder()
    .setCustomId('sug:form')
    .setTitle('💡 Nueva sugerencia')
    .addLabelComponents(
      new LabelBuilder().setLabel('Título').setDescription('Resume tu idea en pocas palabras.')
        .setTextInputComponent(new TextInputBuilder().setCustomId('title').setStyle(TextInputStyle.Short).setRequired(true).setMinLength(4).setMaxLength(80)),
      new LabelBuilder().setLabel('Describe tu sugerencia').setDescription('¿Qué propones y por qué mejoraría el servidor?')
        .setTextInputComponent(new TextInputBuilder().setCustomId('content').setStyle(TextInputStyle.Paragraph).setRequired(true).setMinLength(10).setMaxLength(1500)),
    );
}

async function submit(interaction) {
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const channelId = suggestionsChannelId(interaction.guild.id);
  const channel = channelId ? await interaction.guild.channels.fetch(channelId).catch(() => null) : null;
  if (!channel?.isTextBased()) {
    return ui.respond(interaction, ui.error('Sugerencias desactivadas', 'Un administrador debe elegir el canal con `/config accion:Canal de sugerencias`.'));
  }
  const title = interaction.fields.getTextInputValue('title').trim();
  const content = interaction.fields.getTextInputValue('content').trim();
  const id = db.createSuggestion({ guildId: interaction.guild.id, channelId: channel.id, authorId: interaction.user.id, title, content });
  const suggestion = db.getSuggestion(interaction.guild.id, id);
  let sent;
  try {
    sent = await channel.send(buildSuggestionMessage(suggestion, interaction.user));
  } catch (error) {
    db.deleteSuggestion(id);
    console.error('[SUGERENCIAS] No se pudo publicar:', error.message);
    return ui.respond(interaction, ui.error('No se pudo publicar', `No tengo permiso para escribir en ${channel}.`));
  }
  const thread = await sent.startThread({ name: `💬 Sugerencia #${id}`.slice(0, 100), autoArchiveDuration: 10080 }).catch(() => null);
  db.updateSuggestionMessage(id, { messageId: sent.id, threadId: thread?.id });

  const done = ui.card(colors.success)
    .text(`**${icons.success} ¡Sugerencia #${id} publicada!**\nGracias por ayudarnos a mejorar. La comunidad ya puede votarla.`)
    .buttons(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Ver sugerencia').setURL(sent.url));
  return ui.respond(interaction, ui.message(done));
}

async function vote(interaction, id, direction) {
  const suggestion = db.getSuggestion(interaction.guild.id, Number(id));
  if (!suggestion) return interaction.reply(ui.error('No encontrada', 'Esta sugerencia ya no existe.', { ephemeral: true }));
  if (!(STATUS[suggestion.status] || STATUS.pending).open) {
    return interaction.reply(ui.info('Votación cerrada', 'El staff ya respondió esta sugerencia.', { ephemeral: true }));
  }
  const result = db.toggleSuggestionVote(suggestion.id, interaction.user.id, direction === 'up' ? 1 : -1);
  const author = await interaction.client.users.fetch(suggestion.authorId).catch(() => null);
  await interaction.update(buildSuggestionMessage(suggestion, author));
  const text = result === 0 ? 'Quitaste tu voto.' : result === 1 ? `Votaste a favor ${icons.up}` : `Votaste en contra ${icons.down}`;
  await interaction.followUp(ui.info('Voto registrado', text, { ephemeral: true })).catch(() => {});
}

// Cambia el estado (lo usa /sugerencia) y actualiza el mensaje original.
async function setStatus(guild, id, status, staffUser, reason) {
  const suggestion = db.getSuggestion(guild.id, id);
  if (!suggestion) return { ok: false, message: `No existe la sugerencia #${id}.` };
  db.setSuggestionStatus(id, { status, staffId: staffUser.id, reason });
  const updated = db.getSuggestion(guild.id, id);
  const author = await guild.client.users.fetch(updated.authorId).catch(() => null);
  const channel = await guild.channels.fetch(updated.channelId).catch(() => null);
  if (channel?.isTextBased() && updated.messageId) {
    await channel.messages.edit(updated.messageId, buildSuggestionMessage(updated, author)).catch(() => {});
  }
  const meta = STATUS[status];
  if (author) {
    const dm = ui.card(meta.color).text(
      `### ${meta.emoji} Tu sugerencia #${id} fue marcada como ${meta.label.toLowerCase()}\n**${updated.title}**\n` +
      (reason ? `> ${reason}\n` : '') + `-# ${guild.name}`,
    );
    await author.send(ui.message(dm)).catch(() => {});
  }
  if (updated.threadId && !meta.open) {
    const thread = await guild.channels.fetch(updated.threadId).catch(() => null);
    await thread?.send(ui.message(ui.card(meta.color).text(`${meta.emoji} **${meta.label}** por ${staffUser}${reason ? `\n> ${reason}` : ''}`))).catch(() => {});
  }
  return { ok: true, suggestion: updated };
}

async function handleComponent(interaction, args) {
  const [action, id, direction] = args;
  if (action === 'form') return submit(interaction);
  if (action === 'vote') return vote(interaction, id, direction);
  return null;
}

module.exports = { STATUS, suggestionModal, buildSuggestionMessage, setStatus, handleComponent };
