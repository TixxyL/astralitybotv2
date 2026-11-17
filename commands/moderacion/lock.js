const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { logModAction } = require('../../utils/logger');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('lock')
    .setDescription('Bloquea un canal para que @everyone no pueda escribir')
    .addChannelOption((option) => option.setName('canal').setDescription('Canal a bloquear (por defecto, este)').addChannelTypes(ChannelType.GuildText))
    .addStringOption((option) => option.setName('razon').setDescription('Motivo que verán los miembros').setMaxLength(300))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageChannels))) return;
    const channel = interaction.options.getChannel('canal') || interaction.channel;
    const reason = interaction.options.getString('razon');
    await interaction.deferReply();
    await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: false });
    const notice = ui.message(ui.card(colors.warning).text(`### 🔒 Canal bloqueado\nPor ahora nadie puede escribir aquí.${reason ? `\n**Motivo:** ${reason}` : ''}`));
    if (channel.id !== interaction.channelId) {
      await channel.send(notice).catch(() => {});
      await ui.respond(interaction, ui.success('Canal bloqueado', `${channel} quedó bloqueado.`));
    } else {
      await ui.respond(interaction, notice);
    }
    await logModAction({ guild: interaction.guild, action: 'lock', moderator: interaction.user, reason, extra: `Canal: ${channel}` });
  },
};
