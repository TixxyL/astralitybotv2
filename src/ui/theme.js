// Paleta y simbolos de Astrality. Todo el bot toma sus colores de aqui para
// que los mensajes se vean como una sola marca (lila/rosa, igual que el
// servidor de Minecraft).
const colors = {
  primary: 0xc3a6ff, // lila Astrality
  pink: 0xff8be6,
  success: 0x7cf0a8,
  danger: 0xff6b81,
  warning: 0xffd37a,
  info: 0x8fb3ff,
  neutral: 0x4b4560,
};

const icons = {
  brand: '✦',
  success: '✅',
  error: '❌',
  warning: '⚠️',
  info: '💠',
  ticket: '🎫',
  lock: '🔒',
  unlock: '🔓',
  trash: '🗑️',
  claim: '🙋',
  star: '⭐',
  online: '🟢',
  offline: '🔴',
  party: '🎉',
  idea: '💡',
  up: '👍',
  down: '👎',
};

const toneColors = {
  success: colors.success,
  error: colors.danger,
  warning: colors.warning,
  info: colors.primary,
};

const toneIcons = {
  success: icons.success,
  error: icons.error,
  warning: icons.warning,
  info: icons.info,
};

module.exports = { colors, icons, toneColors, toneIcons };
