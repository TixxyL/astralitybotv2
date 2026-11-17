const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('clear')
    .setDescription('Elimina mensajes del canal actual')
    .addIntegerOption((option) => option.setName('cantidad').setDescription('Cantidad de mensajes a eliminar (1-100)').setMinValue(1).setMaxValue(100).setRequired(true))
    .addUserOption((option) => option.setName('usuario').setDescription('Solo borrar mensajes de este usuario'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageMessages))) return;
    const amount = interaction.options.getInteger('cantidad');
    const user = interaction.options.getUser('usuario');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    let deleted;
    if (user) {
      const messages = await interaction.channel.messages.fetch({ limit: 100 });
      deleted = await interaction.channel.bulkDelete(messages.filter((message) => message.author.id === user.id).first(amount), true);
    } else {
      deleted = await interaction.channel.bulkDelete(amount, true);
    }
    await ui.respond(interaction, ui.success('Mensajes eliminados', `Se eliminaron **${deleted.size}** mensaje(s)${user ? ` de ${user}` : ''}.\n-# Discord no permite borrar en masa mensajes de más de 14 días.`));
    await logModAction({
      guild: interaction.guild, action: 'clear', moderator: interaction.user, target: user || null,
      extra: `${deleted.size} mensaje(s) eliminados en ${interaction.channel}`,
    });
  },
};
