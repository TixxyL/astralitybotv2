const { SlashCommandBuilder, StringSelectMenuBuilder, ActionRowBuilder, ApplicationCommandOptionType } = require('discord.js');
const ui = require('../../src/ui/components');
const { colors, icons } = require('../../src/ui/theme');

const CATEGORIES = {
  utilidad: { label: 'Utilidad', emoji: '🧭', description: 'Información, avatar, estado e IA' },
  minecraft: { label: 'Minecraft', emoji: '⛏️', description: 'IP, estado del servidor y vinculación' },
  comunidad: { label: 'Comunidad', emoji: '💜', description: 'Sugerencias, sorteos, roles e invitaciones' },
  tickets: { label: 'Tickets', emoji: '🎫', description: 'Soporte privado con el staff' },
  moderacion: { label: 'Moderación', emoji: '🛡️', description: 'Sanciones, historial y canales' },
  admin: { label: 'Administración', emoji: '⚙️', description: 'Configuración del bot' },
};

function commandLines(command) {
  const json = command.data.toJSON();
  const locked = json.default_member_permissions ? ' 🔒' : '';
  const subs = (json.options || []).filter((option) => option.type === ApplicationCommandOptionType.Subcommand);
  if (!subs.length) return [`\`/${json.name}\`${locked} — ${json.description}`];
  return [`**\`/${json.name}\`**${locked} — ${json.description}`, ...subs.map((sub) => `-# \`/${json.name} ${sub.name}\` · ${sub.description}`)];
}

function menu(userId, selected) {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`help:cat:${userId}`)
      .setPlaceholder('📂 Elige una categoría')
      .addOptions(Object.entries(CATEGORIES).map(([value, meta]) => ({
        label: meta.label, value, emoji: meta.emoji, description: meta.description, default: value === selected,
      }))),
  );
}

function overview(client, userId) {
  const counts = {};
  for (const command of client.commands.values()) counts[command.category] = (counts[command.category] || 0) + 1;
  const list = Object.entries(CATEGORIES)
    .filter(([key]) => counts[key])
    .map(([key, meta]) => `${meta.emoji} **${meta.label}** · ${counts[key]} comandos\n-# ${meta.description}`)
    .join('\n');
  const built = ui.card(colors.primary)
    .section(`### ${icons.brand} Astrality Bot\nTodos los comandos se usan con **/**. Elige una categoría en el menú para ver sus comandos.`, {
      thumbnail: client.user.displayAvatarURL({ size: 128, extension: 'png' }),
    })
    .separator()
    .text(list)
    .row(menu(userId))
    .footer('🔒 = solo staff');
  return ui.message(built);
}

function categoryPage(client, userId, category) {
  const meta = CATEGORIES[category];
  const commands = [...client.commands.values()].filter((command) => command.category === category)
    .sort((a, b) => a.data.name.localeCompare(b.data.name));
  const built = ui.card(colors.primary)
    .text(`### ${meta.emoji} ${meta.label}\n-# ${meta.description}`)
    .separator()
    .text(ui.truncate(commands.flatMap(commandLines).join('\n') || 'Sin comandos.', 3500))
    .row(menu(userId, category))
    .footer('🔒 = solo staff');
  return ui.message(built);
}

module.exports = {
  data: new SlashCommandBuilder().setName('help').setDescription('Muestra todos los comandos del bot'),
  async execute(interaction, client) {
    await interaction.reply(overview(client, interaction.user.id));
  },
  // Menu de categorias: solo quien uso /help cambia el mensaje; los demas lo ven en privado.
  async handleComponent(interaction, args) {
    const [action, ownerId] = args;
    if (action !== 'cat') return null;
    const category = interaction.values?.[0];
    if (!CATEGORIES[category]) return null;
    const page = categoryPage(interaction.client, interaction.user.id, category);
    if (interaction.user.id !== ownerId) return interaction.reply({ ...page, flags: page.flags | 64 });
    return interaction.update(page);
  },
};
