const { SlashCommandBuilder } = require('discord.js');
const config = require('../../config');
const ui = require('../../src/ui/components');
const { colors, icons } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder().setName('ip').setDescription('Muestra cómo conectarte al servidor de Minecraft'),
  async execute(interaction) {
    const built = ui.card(colors.primary)
      .section(`### ${icons.brand} Conéctate a ${config.brand.name}\n¡Te esperamos dentro, ${interaction.user}!`, {
        thumbnail: interaction.guild.iconURL({ size: 128, extension: 'png' }) || undefined,
      })
      .separator()
      .text(`**Dirección**\n\`\`\`${config.brand.address}\`\`\`` + ui.fields([
        ['Puerto', config.publicPort ? `\`${config.publicPort}\`` : null],
        ['Puerto Bedrock', config.minecraft.bedrockPort ? `\`${config.minecraft.bedrockPort}\`` : null],
        ['Versión', config.serverVersion],
      ]))
      .footer('Usa /mcstatus para ver cuántos jugadores hay conectados');
    await interaction.reply(ui.message(built));
  },
};
