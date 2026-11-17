const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags, AttachmentBuilder } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const db = require('../../utils/database');
const giveaways = require('../../src/features/giveaways');
const ui = require('../../src/ui/components');
const { colors, icons } = require('../../src/ui/theme');

const STATUS = { active: '🟢 activo', ended: '🏁 terminado', cancelled: '⛔ cancelado' };

function idOption(option, description) {
  return option.setName('id').setDescription(description).setRequired(true).setMinValue(1).setAutocomplete(true);
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('sorteo')
    .setDescription('Crea y administra sorteos')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) => sub.setName('crear').setDescription('Crea un sorteo nuevo')
      .addStringOption((option) => option.setName('premio').setDescription('Qué se sortea').setRequired(true).setMaxLength(150))
      .addStringOption((option) => option.setName('duracion').setDescription('Ej: 30m, 2h, 1d 12h, 1w').setRequired(true).setMaxLength(30))
      .addIntegerOption((option) => option.setName('ganadores').setDescription('Cantidad de ganadores (1-20)').setMinValue(1).setMaxValue(20))
      .addChannelOption((option) => option.setName('canal').setDescription('Dónde publicarlo (por defecto, aquí)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
      .addStringOption((option) => option.setName('descripcion').setDescription('Detalles o condiciones').setMaxLength(500))
      .addRoleOption((option) => option.setName('rol_requerido').setDescription('Solo pueden participar quienes tengan este rol'))
      .addAttachmentOption((option) => option.setName('imagen').setDescription('Imagen del premio (opcional)')))
    .addSubcommand((sub) => sub.setName('terminar').setDescription('Termina un sorteo ahora y elige ganadores')
      .addIntegerOption((option) => idOption(option, 'Sorteo a terminar')))
    .addSubcommand((sub) => sub.setName('reroll').setDescription('Elige otro ganador')
      .addIntegerOption((option) => idOption(option, 'Sorteo terminado'))
      .addIntegerOption((option) => option.setName('cantidad').setDescription('Ganadores nuevos (1-10)').setMinValue(1).setMaxValue(10)))
    .addSubcommand((sub) => sub.setName('cancelar').setDescription('Cancela un sorteo sin elegir ganadores')
      .addIntegerOption((option) => idOption(option, 'Sorteo a cancelar')))
    .addSubcommand((sub) => sub.setName('lista').setDescription('Muestra los sorteos recientes')),

  async autocomplete(interaction) {
    const focused = String(interaction.options.getFocused() || '');
    const sub = interaction.options.getSubcommand();
    const wanted = sub === 'reroll' ? 'ended' : 'active';
    const choices = db.listGiveaways(interaction.guild.id, 25)
      .filter((giveaway) => giveaway.status === wanted)
      .filter((giveaway) => !focused || String(giveaway.id).startsWith(focused) || giveaway.prize.toLowerCase().includes(focused.toLowerCase()))
      .map((giveaway) => ({ name: ui.truncate(`#${giveaway.id} · ${giveaway.prize}`, 100), value: giveaway.id }));
    await interaction.respond(choices.slice(0, 25));
  },

  async execute(interaction, client) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageGuild))) return;
    const sub = interaction.options.getSubcommand();

    if (sub === 'crear') {
      const duration = giveaways.parseDuration(interaction.options.getString('duracion'));
      if (!duration) return interaction.reply(ui.error('Duración inválida', 'Usa algo como `30m`, `2h`, `1d 12h` o `1w` (entre 1 minuto y 60 días).', { ephemeral: true }));
      const channel = interaction.options.getChannel('canal') || interaction.channel;
      const image = interaction.options.getAttachment('imagen');
      if (image && (!image.contentType?.startsWith('image/') || image.size > 8 * 1024 * 1024)) {
        return interaction.reply(ui.error('Imagen inválida', 'Sube una imagen (PNG, JPG o GIF) de menos de 8 MB.', { ephemeral: true }));
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      let file = null;
      let imageUrl = null;
      if (image) {
        const extension = (image.name.split('.').pop() || 'png').toLowerCase().replace(/[^a-z0-9]/g, '') || 'png';
        const response = await fetch(image.url).catch(() => null);
        if (response?.ok) {
          file = new AttachmentBuilder(Buffer.from(await response.arrayBuffer()), { name: `sorteo.${extension}` });
          imageUrl = `attachment://sorteo.${extension}`;
        }
      }
      const options = {
        hostId: interaction.user.id,
        prize: interaction.options.getString('premio'),
        description: interaction.options.getString('descripcion'),
        imageUrl,
        winnersCount: interaction.options.getInteger('ganadores') || 1,
        requiredRoleId: interaction.options.getRole('rol_requerido')?.id,
        endsAt: Date.now() + duration,
      };
      try {
        const { giveaway, message } = await giveaways.createGiveaway(channel, options, file ? [file] : []);
        return ui.respond(interaction, ui.success('Sorteo creado', `**${options.prize}** · termina ${ui.ts(options.endsAt)}.\n[Ver sorteo](${message.url}) · ID: #${giveaway.id}`));
      } catch (error) {
        console.error('[SORTEOS] No se pudo crear:', error.message);
        return ui.respond(interaction, ui.error('No se pudo publicar', `Revisa que pueda escribir en ${channel}.`));
      }
    }

    if (sub === 'lista') {
      const list = db.listGiveaways(interaction.guild.id, 15);
      const text = list.length
        ? list.map((giveaway) => `**#${giveaway.id}** · ${giveaway.prize} · ${STATUS[giveaway.status] || giveaway.status}\n-# ${giveaway.status === 'active' ? `termina ${ui.ts(giveaway.endsAt)}` : `terminó ${ui.ts(giveaway.endsAt)}`} · ${db.countGiveawayEntries(giveaway.id)} participantes${giveaway.messageId ? ` · [ir](https://discord.com/channels/${giveaway.guildId}/${giveaway.channelId}/${giveaway.messageId})` : ''}`).join('\n')
        : 'No hay sorteos todavía.';
      return interaction.reply(ui.message(ui.card(colors.pink).text(`### ${icons.party} Sorteos recientes`).separator().text(ui.truncate(text, 3600)), { ephemeral: true }));
    }

    const giveaway = db.getGiveaway(interaction.options.getInteger('id'));
    if (!giveaway || giveaway.guildId !== interaction.guild.id) return interaction.reply(ui.error('No encontrado', 'No existe un sorteo con ese ID.', { ephemeral: true }));
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    if (sub === 'terminar' || sub === 'cancelar') {
      if (giveaway.status !== 'active') return ui.respond(interaction, ui.info('Ya terminó', 'Ese sorteo ya no está activo.'));
      const updated = await giveaways.endGiveaway(client, giveaway, { cancelled: sub === 'cancelar' });
      return ui.respond(interaction, sub === 'cancelar'
        ? ui.success('Sorteo cancelado', `#${giveaway.id} · ${giveaway.prize}`)
        : ui.success('Sorteo terminado', updated.winnerIds.length ? `Ganadores: ${updated.winnerIds.map((id) => `<@${id}>`).join(', ')}` : 'Nadie participó.'));
    }

    if (sub === 'reroll') {
      if (giveaway.status !== 'ended') return ui.respond(interaction, ui.warning('Todavía no', 'Solo puedes elegir otro ganador cuando el sorteo terminó.'));
      const result = await giveaways.rerollGiveaway(client, giveaway, interaction.options.getInteger('cantidad') || 1);
      return ui.respond(interaction, result.ok
        ? ui.success('Nuevo ganador', result.winners.map((id) => `<@${id}>`).join(', '))
        : ui.error('Sin participantes', result.message));
    }
    return null;
  },
};
