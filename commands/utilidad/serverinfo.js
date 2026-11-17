const { SlashCommandBuilder, ChannelType } = require('discord.js');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder().setName('serverinfo').setDescription('Muestra información del servidor'),
  async execute(interaction) {
    const guild = interaction.guild;
    const channels = guild.channels.cache;
    const owner = await guild.fetchOwner().catch(() => null);
    const built = ui.card(colors.primary)
      .section(`### 🏰 ${guild.name}\n${guild.description || 'La comunidad de Astrality Network.'}`, {
        thumbnail: guild.iconURL({ size: 256, extension: 'png' }) || undefined,
      })
      .separator()
      .text(ui.fields([
        ['Miembros', guild.memberCount.toLocaleString('es-MX')],
        ['Dueño', owner ? `${owner}` : null],
        ['Creado', `${ui.ts(guild.createdTimestamp, 'D')} (${ui.ts(guild.createdTimestamp)})`],
        ['Boosts', `${guild.premiumSubscriptionCount || 0} · nivel ${guild.premiumTier}`],
        ['Canales', `${channels.filter((c) => c.type === ChannelType.GuildText).size} de texto · ${channels.filter((c) => c.type === ChannelType.GuildVoice).size} de voz`],
        ['Roles', String(guild.roles.cache.size)],
        ['Emojis', String(guild.emojis.cache.size)],
      ]));
    const banner = guild.bannerURL({ size: 1024 });
    if (banner) built.gallery([{ url: banner, description: 'Banner del servidor' }]);
    await interaction.reply(ui.message(built));
  },
};
