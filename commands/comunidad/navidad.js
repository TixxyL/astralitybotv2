const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, AttachmentBuilder } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const advent = require('../../src/features/advent');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('navidad')
    .setDescription('Calendario de adviento Navidad Astral')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName('canal').setDescription('Canal donde se publica cada día (y rol a mencionar)')
      .addChannelOption((option) => option.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addRoleOption((option) => option.setName('rol').setDescription('Rol a mencionar (por ejemplo, Avisos de Navidad)')))
    .addSubcommand((sub) => sub.setName('probar').setDescription('Vista previa de la publicación de un día (solo tú la ves)')
      .addIntegerOption((option) => option.setName('dia').setDescription('Día 1-24').setRequired(true).setMinValue(1).setMaxValue(24)))
    .addSubcommand((sub) => sub.setName('estado').setDescription('Configuración y día actual'))
    .addSubcommand((sub) => sub.setName('quitar').setDescription('Deja de publicar el calendario')),

  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageGuild))) return;
    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    if (sub === 'canal') {
      const channel = interaction.options.getChannel('canal');
      const role = interaction.options.getRole('rol');
      advent.saveSettings(guildId, { channelId: channel.id, roleId: role?.id || null });
      const day = advent.currentDay();
      let extra = 'Se publicará cada día a medianoche (hora de CDMX) del 1 al 24 de diciembre.';
      if (day) {
        const sent = await advent.postDay(interaction.guild, day).catch(() => null);
        if (sent) extra = `Ya publiqué el día ${day}. Los siguientes salen solos a medianoche.`;
      }
      return interaction.reply(ui.success('Navidad Astral configurada', `Canal: ${channel}${role ? ` · Rol: ${role}` : ''}\n${extra}`, { ephemeral: true }));
    }

    if (sub === 'probar') {
      const day = interaction.options.getInteger('dia');
      const preview = ui.card(colors.neutral).text('-# Vista previa (solo tú la ves). Así saldrá en el canal:');
      const image = advent.dayImage(day);
      const files = image ? [new AttachmentBuilder(image.file, { name: image.name })] : undefined;
      return interaction.reply(ui.message([preview, advent.buildDayCard(day, { image })], { ephemeral: true, files }));
    }

    if (sub === 'estado') {
      const cfg = advent.getSettings(guildId);
      const day = advent.currentDay();
      return interaction.reply(ui.info('Navidad Astral', ui.fields([
        ['Canal', cfg?.channelId ? `<#${cfg.channelId}>` : 'Sin configurar'],
        ['Rol', cfg?.roleId ? `<@&${cfg.roleId}>` : 'Ninguno'],
        ['Día actual', day ? `${day} de 24` : 'Fuera del calendario (1-24 de diciembre)'],
      ]), { ephemeral: true }));
    }

    if (sub === 'quitar') {
      advent.saveSettings(guildId, null);
      return interaction.reply(ui.success('Listo', 'El calendario ya no se publicará en Discord.', { ephemeral: true }));
    }
    return null;
  },
};
