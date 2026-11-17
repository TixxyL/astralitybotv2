const { SlashCommandBuilder } = require('discord.js');
const { getInviteCount, getInvitedMembers } = require('../../utils/database');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

const GOALS = [20, 30, 50];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('inviteslist')
    .setDescription('Muestra las personas invitadas por un usuario')
    .addUserOption((option) => option.setName('usuario').setDescription('Usuario a consultar (por defecto, tú)')),
  async execute(interaction) {
    const user = interaction.options.getUser('usuario') || interaction.user;
    const total = getInviteCount(interaction.guild.id, user.id);
    const invited = getInvitedMembers(interaction.guild.id, user.id, 30);
    const next = GOALS.find((goal) => goal > total);
    const progress = next ? `${ui.bar(total / next, 12)} ${total}/${next} para la siguiente recompensa` : '🏆 ¡Alcanzó la recompensa máxima!';
    const list = invited.length
      ? invited.map((entry, index) => `${index + 1}. <@${entry.memberId}> · ${ui.ts(entry.joinedAt)}`).join('\n')
      : 'Todavía no tiene invitaciones registradas.';
    const built = ui.card(colors.primary)
      .section(`### 📨 Invitaciones de ${user.username}\n**Total:** ${total} invitación${total === 1 ? '' : 'es'}\n${progress}`, {
        thumbnail: user.displayAvatarURL({ size: 128, extension: 'png' }),
      })
      .separator()
      .text(ui.truncate(list, 3000));
    if (total > invited.length) built.footer(`Mostrando las ${invited.length} más recientes.`);
    await interaction.reply(ui.message(built));
  },
};
