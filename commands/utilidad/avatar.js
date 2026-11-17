const { SlashCommandBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription('Muestra el avatar de un usuario')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a consultar (por defecto, tú)')),
  async execute(interaction) {
    const user = interaction.options.getUser('usuario') || interaction.user;
    const member = await interaction.guild.members.fetch(user.id).catch(() => null);
    const global = user.displayAvatarURL({ size: 1024 });
    const server = member?.avatar ? member.displayAvatarURL({ size: 1024 }) : null;
    const items = [{ url: global, description: 'Avatar de perfil' }];
    if (server && server !== global) items.push({ url: server, description: 'Avatar del servidor' });
    const built = ui.card(colors.primary)
      .text(`### 🖼️ Avatar de ${member?.displayName || user.username}`)
      .gallery(items)
      .buttons(new ButtonBuilder().setStyle(ButtonStyle.Link).setLabel('Abrir en tamaño completo').setURL(server || global));
    await interaction.reply(ui.message(built));
  },
};
