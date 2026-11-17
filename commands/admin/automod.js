const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const { resetAutomodStrikes } = require('../../utils/database');
const automod = require('../../src/features/automod');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

function normalizeDomain(value) {
  return value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('automod')
    .setDescription('Administra la moderación automática')
    .addStringOption((option) => option.setName('accion').setDescription('Acción').setRequired(true).addChoices(
      { name: 'Ver configuración', value: 'status' },
      { name: 'Activar', value: 'enable' },
      { name: 'Desactivar', value: 'disable' },
      { name: 'Bloquear enlaces', value: 'links-on' },
      { name: 'Permitir enlaces', value: 'links-off' },
      { name: 'Añadir dominio permitido', value: 'allow-add' },
      { name: 'Quitar dominio permitido', value: 'allow-remove' },
      { name: 'Limpiar infracciones de usuario', value: 'clear-user' },
    ))
    .addStringOption((option) => option.setName('valor').setDescription('Dominio o ID de usuario según la acción'))
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageMessages))) return;
    const action = interaction.options.getString('accion');
    const value = interaction.options.getString('valor');
    const settings = automod.getSettings(interaction.guild.id);

    if (action === 'status') {
      const built = ui.card(settings.enabled ? colors.success : colors.danger)
        .text(`### 🛡️ AutoModeración\n${ui.fields([
          ['Estado', settings.enabled ? '🟢 Activa' : '🔴 Desactivada'],
          ['Enlaces', settings.blockLinks ? '🔒 Bloqueados' : '🔓 Permitidos'],
          ['Timeout base', `${settings.timeoutMinutes} minutos`],
          ['Dominios permitidos', settings.allowedDomains.length ? settings.allowedDomains.map((domain) => `\`${domain}\``).join(', ') : 'Ninguno'],
        ])}`)
        .footer('1.ª infracción: aviso · 2.ª: timeout base · 3.ª en adelante: timeout triple');
      return interaction.reply(ui.message(built, { ephemeral: true }));
    }

    if (action === 'allow-add' || action === 'allow-remove') {
      const domain = value && normalizeDomain(value);
      if (!domain || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(domain)) {
        return interaction.reply(ui.error('Dominio inválido', 'Usa un dominio como `youtube.com`.', { ephemeral: true }));
      }
      settings.allowedDomains = action === 'allow-add'
        ? [...new Set([...settings.allowedDomains, domain])]
        : settings.allowedDomains.filter((item) => item !== domain);
      automod.saveSettings(interaction.guild.id, settings);
      return interaction.reply(ui.success(action === 'allow-add' ? 'Dominio permitido' : 'Dominio quitado', `\`${domain}\``, { ephemeral: true }));
    }

    if (action === 'clear-user') {
      if (!value || !/^\d{15,21}$/.test(value)) return interaction.reply(ui.error('ID inválido', 'Escribe el ID numérico del usuario en `valor`.', { ephemeral: true }));
      resetAutomodStrikes(interaction.guild.id, value);
      return interaction.reply(ui.success('Infracciones limpiadas', `Se reinició el contador de <@${value}>.`, { ephemeral: true }));
    }

    if (action === 'enable' || action === 'disable') settings.enabled = action === 'enable';
    if (action === 'links-on' || action === 'links-off') settings.blockLinks = action === 'links-on';
    automod.saveSettings(interaction.guild.id, settings);
    return interaction.reply(ui.success('AutoMod actualizado', `Estado: ${settings.enabled ? '🟢 activa' : '🔴 desactivada'} · Enlaces: ${settings.blockLinks ? 'bloqueados' : 'permitidos'}`, { ephemeral: true }));
  },
};
