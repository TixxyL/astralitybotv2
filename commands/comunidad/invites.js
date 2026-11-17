const { SlashCommandBuilder } = require('discord.js');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder().setName('invites').setDescription('Muestra las recompensas por invitaciones'),
  async execute(interaction) {
    const built = ui.card(colors.pink)
      .section('### 🎁 Recompensas por invitaciones\nInvita personas al servidor y reclama tu recompensa abriendo un ticket.\n-# Revisa cuántas llevas con `/inviteslist`.', {
        thumbnail: interaction.guild.iconURL({ size: 128, extension: 'png' }) || undefined,
      })
      .separator()
      .text('**🥉 20 invitaciones**\nStar 1 mes · 200k de dinero · 3 llaves raras')
      .text('**🥈 30 invitaciones**\nSolar 1 mes · 700k de dinero · 3 llaves maestras')
      .text('**🥇 50 invitaciones**\nGalaxy 1 mes · 2M de dinero · 3 llaves legendarias')
      .brandFooter();
    await interaction.reply(ui.message(built));
  },
};
