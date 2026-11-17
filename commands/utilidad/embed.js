const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Publica un anuncio con el diseño de Astrality')
    .addStringOption((option) => option.setName('titulo').setDescription('Título').setRequired(true).setMaxLength(200))
    .addStringOption((option) => option.setName('descripcion').setDescription('Texto (usa \\n para saltos de línea)').setRequired(true).setMaxLength(3500))
    .addStringOption((option) => option.setName('color').setDescription('Color HEX (ej: #C3A6FF)').setMaxLength(7))
    .addStringOption((option) => option.setName('imagen').setDescription('URL de una imagen').setMaxLength(500))
    .addStringOption((option) => option.setName('footer').setDescription('Texto pequeño al final').setMaxLength(200))
    .addChannelOption((option) => option.setName('canal').setDescription('Canal donde publicarlo (por defecto, este)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addRoleOption((option) => option.setName('mencion').setDescription('Rol a mencionar (opcional)'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageMessages))) return;
    const color = interaction.options.getString('color');
    const accent = color && /^#?[0-9a-f]{6}$/i.test(color) ? parseInt(color.replace('#', ''), 16) : colors.primary;
    const image = interaction.options.getString('imagen');
    if (image && !/^https?:\/\/\S+$/i.test(image)) return interaction.reply(ui.error('Imagen inválida', 'Usa un enlace que empiece con https://', { ephemeral: true }));
    const role = interaction.options.getRole('mencion');
    const channel = interaction.options.getChannel('canal') || interaction.channel;
    const description = interaction.options.getString('descripcion').replace(/\\n/g, '\n');

    const built = ui.card(accent);
    if (role) built.text(`-# ${role.id === interaction.guild.id ? '@everyone' : role}`);
    built.text(`### ${interaction.options.getString('titulo')}\n${description}`);
    if (image) built.gallery([image]);
    const footer = interaction.options.getString('footer');
    if (footer) built.footer(footer);

    await interaction.deferReply({ flags: MessageFlags.Ephemeral });
    const allowedMentions = role ? (role.id === interaction.guild.id ? { parse: ['everyone'] } : { roles: [role.id] }) : { parse: [] };
    const sent = await channel.send(ui.message(built, { allowedMentions })).catch((error) => error);
    if (sent instanceof Error) return ui.respond(interaction, ui.error('No se pudo publicar', 'Revisa el enlace de la imagen y que pueda escribir en ese canal.'));
    return ui.respond(interaction, ui.success('Anuncio publicado', `[Ver mensaje](${sent.url})`));
  },
};
