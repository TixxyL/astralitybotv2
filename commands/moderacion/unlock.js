const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('unlock')
    .setDescription('Desbloquea un canal para que @everyone pueda volver a escribir')
    .addChannelOption((option) => option.setName('canal').setDescription('Canal a desbloquear (por defecto, este)').addChannelTypes(ChannelType.GuildText))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageChannels))) return;
    const channel = interaction.options.getChannel('canal') || interaction.channel;
    await interaction.deferReply();
    await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: null });
    const notice = ui.message(ui.card(colors.success).text('### 🔓 Canal desbloqueado\nYa pueden escribir de nuevo. ¡Gracias por la paciencia!'));
    if (channel.id !== interaction.channelId) {
      await channel.send(notice).catch(() => {});
      await ui.respond(interaction, ui.success('Canal desbloqueado', `${channel} quedó desbloqueado.`));
    } else {
      await ui.respond(interaction, notice);
    }
    await logModAction({ guild: interaction.guild, action: 'unlock', moderator: interaction.user, extra: `Canal: ${channel}` });
  },
};
