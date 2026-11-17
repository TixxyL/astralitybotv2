const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const db = require('../../utils/database');
const rolePanels = require('../../src/features/rolePanels');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

const CUSTOM_EMOJI = /^<a?:\w{2,32}:\d{15,21}>$/;
const UNICODE_EMOJI = /^(\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*0-9]️?⃣)[\p{Extended_Pictographic}‍️\p{Emoji_Modifier}\p{Regional_Indicator}]*$/u;

function panelOption(option) {
  return option.setName('panel').setDescription('Panel de roles').setRequired(true).setAutocomplete(true);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('roles')
    .setDescription('Paneles de roles con botones')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addSubcommand((sub) => sub.setName('crear').setDescription('Publica un panel de roles nuevo')
      .addStringOption((option) => option.setName('titulo').setDescription('Título del panel').setRequired(true).setMaxLength(100))
      .addStringOption((option) => option.setName('descripcion').setDescription('Texto debajo del título').setMaxLength(500))
      .addChannelOption((option) => option.setName('canal').setDescription('Canal (por defecto, este)').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand((sub) => sub.setName('agregar').setDescription('Agrega un rol a un panel')
      .addIntegerOption((option) => panelOption(option))
      .addRoleOption((option) => option.setName('rol').setDescription('Rol que se entregará').setRequired(true))
      .addStringOption((option) => option.setName('emoji').setDescription('Emoji del botón (opcional)').setMaxLength(64))
      .addStringOption((option) => option.setName('etiqueta').setDescription('Nombre a mostrar (por defecto, el del rol)').setMaxLength(60))
      .addStringOption((option) => option.setName('descripcion').setDescription('Explicación corta del rol').setMaxLength(100)))
    .addSubcommand((sub) => sub.setName('quitar').setDescription('Quita un rol de un panel')
      .addIntegerOption((option) => panelOption(option))
      .addRoleOption((option) => option.setName('rol').setDescription('Rol a quitar').setRequired(true)))
    .addSubcommand((sub) => sub.setName('eliminar').setDescription('Elimina un panel y su mensaje')
      .addIntegerOption((option) => panelOption(option)))
    .addSubcommand((sub) => sub.setName('lista').setDescription('Muestra los paneles de roles')),

  async autocomplete(interaction) {
    const focused = String(interaction.options.getFocused() || '').toLowerCase();
    const choices = db.listRolePanels(interaction.guild.id)
      .filter((panel) => !focused || String(panel.id).startsWith(focused) || panel.title.toLowerCase().includes(focused))
      .map((panel) => ({ name: ui.truncate(`#${panel.id} · ${panel.title} (${panel.roles.length} roles)`, 100), value: panel.id }));
    await interaction.respond(choices.slice(0, 25));
  },

  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageRoles))) return;
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (sub === 'crear') {
      const channel = interaction.options.getChannel('canal') || interaction.channel;
      const id = db.createRolePanel({
        guildId: guild.id, channelId: channel.id, createdBy: interaction.user.id,
        title: interaction.options.getString('titulo'), description: interaction.options.getString('descripcion'),
      });
      const sent = await rolePanels.refreshPanel(guild, db.getRolePanel(guild.id, id)).catch(() => null);
      if (!sent) {
        db.deleteRolePanel(id);
        return ui.respond(interaction, ui.error('No se pudo publicar', `Revisa que pueda escribir en ${channel}.`));
      }
      return ui.respond(interaction, ui.success('Panel creado', `Panel **#${id}** publicado en ${channel}. Ahora agrega roles con \`/roles agregar panel:${id}\`.`));
    }

    if (sub === 'lista') {
      const panels = db.listRolePanels(guild.id);
      const text = panels.length
        ? panels.map((panel) => `**#${panel.id}** · ${panel.title} · <#${panel.channelId}>\n-# ${panel.roles.length ? panel.roles.map((entry) => `<@&${entry.roleId}>`).join(' ') : 'sin roles'}`).join('\n')
        : 'No hay paneles de roles. Crea uno con `/roles crear`.';
      return ui.respond(interaction, ui.message(ui.card(colors.primary).text('### 🎭 Paneles de roles').separator().text(ui.truncate(text, 3600))));
    }

    const panel = db.getRolePanel(guild.id, interaction.options.getInteger('panel'));
    if (!panel) return ui.respond(interaction, ui.error('Panel no encontrado', 'Elige un panel de la lista.'));

    if (sub === 'eliminar') {
      const channel = await guild.channels.fetch(panel.channelId).catch(() => null);
      if (channel?.isTextBased() && panel.messageId) await channel.messages.delete(panel.messageId).catch(() => {});
      db.deleteRolePanel(panel.id);
      return ui.respond(interaction, ui.success('Panel eliminado', `Se eliminó el panel #${panel.id} (${panel.title}).`));
    }

    const role = interaction.options.getRole('rol');
    if (sub === 'quitar') {
      const roles = panel.roles.filter((entry) => entry.roleId !== role.id);
      if (roles.length === panel.roles.length) return ui.respond(interaction, ui.info('No estaba', `${role} no está en ese panel.`));
      db.updateRolePanel(panel.id, { roles });
      await rolePanels.refreshPanel(guild, { ...panel, roles });
      return ui.respond(interaction, ui.success('Rol quitado', `${role} ya no aparece en el panel #${panel.id}.`));
    }

    // agregar
    const problem = rolePanels.validateRole(guild, role);
    if (problem) return ui.respond(interaction, ui.error('No puedo usar ese rol', problem));
    if (panel.roles.some((entry) => entry.roleId === role.id)) return ui.respond(interaction, ui.info('Ya está', `${role} ya está en el panel.`));
    if (panel.roles.length >= rolePanels.MAX_ROLES) return ui.respond(interaction, ui.error('Panel lleno', `Un panel puede tener hasta ${rolePanels.MAX_ROLES} roles. Crea otro panel.`));
    const emoji = interaction.options.getString('emoji')?.trim() || null;
    if (emoji && !CUSTOM_EMOJI.test(emoji) && !UNICODE_EMOJI.test(emoji)) {
      return ui.respond(interaction, ui.error('Emoji inválido', 'Usa un solo emoji, por ejemplo 🎮 o un emoji del servidor.'));
    }
    const roles = [...panel.roles, {
      roleId: role.id,
      emoji,
      label: interaction.options.getString('etiqueta') || null,
      description: interaction.options.getString('descripcion') || null,
    }];
    db.updateRolePanel(panel.id, { roles });
    const result = await rolePanels.refreshPanel(guild, { ...panel, roles }).catch((error) => error);
    if (result instanceof Error) {
      db.updateRolePanel(panel.id, { roles: panel.roles });
      return ui.respond(interaction, ui.error('No se pudo actualizar', 'Discord rechazó el panel; revisa que el emoji sea válido.'));
    }
    return ui.respond(interaction, ui.success('Rol agregado', `${role} ya aparece en el panel #${panel.id}.`));
  },
};
