// Ayudas para construir mensajes con el formato nuevo de Discord
// (Components V2): tarjetas con color de acento, secciones con miniatura,
// separadores, galerias y botones dentro del mismo bloque.
const {
  ActionRowBuilder,
  ContainerBuilder,
  FileBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  ThumbnailBuilder,
} = require('discord.js');
const config = require('../../config');
const { colors, toneColors, toneIcons, icons } = require('./theme');

const MAX_TEXT = 4000;

function truncate(value, max) {
  const text = String(value ?? '');
  return text.length > max ? `${text.slice(0, Math.max(0, max - 1))}…` : text;
}

function textDisplay(content) {
  return new TextDisplayBuilder().setContent(truncate(content || '​', MAX_TEXT));
}

function ts(date, style = 'R') {
  const ms = date instanceof Date ? date.getTime() : typeof date === 'number' ? date : new Date(date).getTime();
  return `<t:${Math.floor(ms / 1000)}:${style}>`;
}

function bar(ratio, size = 10) {
  const safe = Number.isFinite(ratio) ? Math.min(1, Math.max(0, ratio)) : 0;
  const filled = Math.round(safe * size);
  return `${'▰'.repeat(filled)}${'▱'.repeat(size - filled)}`;
}

function fields(entries) {
  return entries
    .filter((entry) => entry && entry[1] !== undefined && entry[1] !== null && entry[1] !== '')
    .map(([label, value]) => `**${label}:** ${value}`)
    .join('\n');
}

class Card {
  constructor(accent = colors.primary) {
    this.container = new ContainerBuilder().setAccentColor(accent);
  }

  title(title, subtitle) {
    return this.text(`### ${title}${subtitle ? `\n-# ${subtitle}` : ''}`);
  }

  text(content) {
    if (content) this.container.addTextDisplayComponents(textDisplay(content));
    return this;
  }

  // Bloque de texto con una miniatura (avatar, icono) o un boton a la derecha.
  section(content, { thumbnail, button } = {}) {
    if (!thumbnail && !button) return this.text(content);
    const section = new SectionBuilder().addTextDisplayComponents(textDisplay(content));
    if (button) section.setButtonAccessory(button);
    else section.setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbnail));
    this.container.addSectionComponents(section);
    return this;
  }

  separator({ large = false, divider = true } = {}) {
    this.container.addSeparatorComponents(
      new SeparatorBuilder().setDivider(divider).setSpacing(large ? SeparatorSpacingSize.Large : SeparatorSpacingSize.Small),
    );
    return this;
  }

  gallery(items) {
    const valid = (items || []).filter((item) => item && (item.url || typeof item === 'string')).slice(0, 10);
    if (!valid.length) return this;
    const gallery = new MediaGalleryBuilder();
    for (const item of valid) {
      const media = new MediaGalleryItemBuilder().setURL(typeof item === 'string' ? item : item.url);
      if (item.description) media.setDescription(truncate(item.description, 1000));
      if (item.spoiler) media.setSpoiler(true);
      gallery.addItems(media);
    }
    this.container.addMediaGalleryComponents(gallery);
    return this;
  }

  file(attachmentName) {
    this.container.addFileComponents(new FileBuilder().setURL(`attachment://${attachmentName}`));
    return this;
  }

  buttons(...components) {
    const list = components.flat().filter(Boolean);
    if (list.length) this.container.addActionRowComponents(new ActionRowBuilder().addComponents(list));
    return this;
  }

  row(actionRow) {
    if (actionRow) this.container.addActionRowComponents(actionRow);
    return this;
  }

  footer(content) {
    return this.text(`-# ${content}`);
  }

  brandFooter(extra) {
    return this.footer(`${icons.brand} ${config.brand.name}${extra ? ` · ${extra}` : ''}`);
  }

  build() {
    return this.container;
  }
}

function card(accent) {
  return new Card(accent);
}

// Arma el payload completo de un mensaje V2.
function message(cards, { ephemeral = false, files, allowedMentions } = {}) {
  const list = (Array.isArray(cards) ? cards : [cards]).map((item) => (item instanceof Card ? item.build() : item));
  const payload = {
    components: list,
    flags: MessageFlags.IsComponentsV2 | (ephemeral ? MessageFlags.Ephemeral : 0),
  };
  if (files?.length) payload.files = files;
  payload.allowedMentions = allowedMentions || { parse: [] };
  return payload;
}

// Aviso rapido: exito, error, advertencia o informacion.
function notice(tone, title, description, options = {}) {
  const built = card(toneColors[tone] || colors.primary).text(
    `**${toneIcons[tone] || icons.info} ${title}**${description ? `\n${description}` : ''}`,
  );
  if (options.footer) built.footer(options.footer);
  return message(built, options);
}

const success = (title, description, options) => notice('success', title, description, options);
const error = (title, description, options) => notice('error', title, description, options);
const warning = (title, description, options) => notice('warning', title, description, options);
const info = (title, description, options) => notice('info', title, description, options);

// Responde sin importar si la interaccion ya fue respondida o diferida.
async function respond(interaction, payload) {
  if (interaction.deferred && !interaction.replied) {
    const { flags, ...rest } = payload;
    // En una respuesta diferida no se puede cambiar Ephemeral; solo se envia IsComponentsV2.
    return interaction.editReply({ ...rest, flags: flags & MessageFlags.IsComponentsV2 });
  }
  if (interaction.replied) return interaction.followUp(payload);
  return interaction.reply(payload);
}

module.exports = {
  Card,
  card,
  message,
  notice,
  success,
  error,
  warning,
  info,
  respond,
  truncate,
  ts,
  bar,
  fields,
  textDisplay,
};
