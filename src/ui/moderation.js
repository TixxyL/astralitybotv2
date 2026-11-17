// Tarjetas comunes para los comandos de moderacion.
const ui = require('./components');
const { colors } = require('./theme');

function modCard({ emoji, title, target, moderator, fields = [], color = colors.primary }) {
  const body = ui.fields([
    ['Usuario', target ? `${target} (\`${target.id}\`)` : null],
    ...fields,
    ['Moderador', moderator ? `${moderator}` : null],
  ]);
  const built = ui.card(color).section(`### ${emoji} ${title}\n${body}`, {
    thumbnail: target?.displayAvatarURL?.({ size: 128, extension: 'png' }),
  });
  return ui.message(built.brandFooter(ui.ts(Date.now(), 'f')));
}

// Aviso privado al usuario sancionado.
function sanctionDm({ emoji, title, guild, fields = [], color = colors.danger }) {
  const built = ui.card(color).section(`### ${emoji} ${title}\n${ui.fields(fields)}`, {
    thumbnail: guild.iconURL({ size: 128, extension: 'png' }) || undefined,
  }).footer(`${guild.name} · Si crees que es un error, abre un ticket de apelación.`);
  return ui.message(built);
}

module.exports = { modCard, sanctionDm };
