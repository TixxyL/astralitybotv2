const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Muestra información de un usuario')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a consultar (por defecto, tú)')),
  async execute(interaction) {
    const user = await (interaction.options.getUser('usuario') || interaction.user).fetch(true).catch(() => interaction.options.getUser('usuario') || interaction.user);
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    const roles = member ? member.roles.cache.filter((role) => role.id !== interaction.guild.id).sort((a, b) => b.position - a.position) : null;
    const built = ui.card(member?.displayColor || colors.primary)
      .section(`### 👤 ${member?.displayName || user.globalName || user.username}\n${ui.fields([
        ['Usuario', `${user.username}${user.bot ? ' 🤖' : ''}`],
        ['ID', `\`${user.id}\``],
        ['Cuenta creada', `${ui.ts(user.createdTimestamp, 'D')} (${ui.ts(user.createdTimestamp)})`],
        ['Se unió', member ? `${ui.ts(member.joinedTimestamp, 'D')} (${ui.ts(member.joinedTimestamp)})` : 'No está en el servidor'],
        ['Boost', member?.premiumSince ? `desde ${ui.ts(member.premiumSince, 'D')} 💎` : null],
      ])}`, { thumbnail: user.displayAvatarURL({ size: 256, extension: 'png' }) });
    if (roles) {
      built.separator().text(`**Roles (${roles.size})**\n${roles.size ? ui.truncate(roles.map((role) => `${role}`).join(' '), 1500) : '*Sin roles*'}`);
    }
    const banner = user.bannerURL({ size: 1024 });
    if (banner) built.gallery([{ url: banner, description: 'Banner' }]);
    await interaction.reply(ui.message(built));
  },
};
