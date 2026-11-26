const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const mcstats = require('../../src/features/mcstats');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tops')
    .setDescription('Tops del survival: dinero, kills, horas y clanes')
    .addSubcommand((sub) => sub.setName('ver').setDescription('Muestra los tops del survival'))
    .addSubcommand((sub) => sub.setName('publicar').setDescription('(Staff) Publica los tops en un canal y los mantiene actualizados')
      .addChannelOption((option) => option.setName('canal').setDescription('Canal').setRequired(true).addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)))
    .addSubcommand((sub) => sub.setName('quitar').setDescription('(Staff) Deja de actualizar el mensaje de tops'))
    .addSubcommand((sub) => sub.setName('clave').setDescription('(Staff) Clave para conectar el servidor de Minecraft con el bot')
      .addBooleanOption((option) => option.setName('nueva').setDescription('Generar una clave nueva (la anterior deja de funcionar)'))),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'ver') {
      return interaction.reply(ui.message(mcstats.buildTopsCard()));
    }

    if (!(await requirePermission(interaction, PermissionFlagsBits.ManageGuild, 'tops'))) return;

    if (sub === 'publicar') {
      const channel = interaction.options.getChannel('canal');
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const sent = await mcstats.publishTops(channel).catch((error) => error);
      if (sent instanceof Error) {
        return ui.respond(interaction, ui.error('No se pudo publicar', `Revisa que pueda escribir en ${channel}.`));
      }
      return ui.respond(interaction, ui.success('Tops publicados', `Se actualizan solos cada vez que el servidor manda datos (cada 5 min). [Ver mensaje](${sent.url})`));
    }

    if (sub === 'quitar') {
      const had = mcstats.stopTops(interaction.guild.id);
      return interaction.reply(had
        ? ui.success('Listo', 'El mensaje de tops ya no se actualizará. Puedes borrarlo.', { ephemeral: true })
        : ui.info('Sin mensaje', 'No había un mensaje de tops publicado.', { ephemeral: true }));
    }

    if (sub === 'clave') {
      if (process.env.STATS_KEY) {
        return interaction.reply(ui.info('Clave fija', 'La clave se definió con la variable STATS_KEY del hosting; cámbiala ahí.', { ephemeral: true }));
      }
      let key = mcstats.getKey();
      const fresh = interaction.options.getBoolean('nueva') || !key;
      if (fresh) key = mcstats.generateKey();
      const card = ui.card(colors.warning)
        .text(`### 🔑 Clave del servidor de Minecraft${fresh ? ' · nueva' : ''}\n\`\`\`${key}\`\`\``)
        .text('**Cómo usarla:** en el panel de Bloom (survival) crea el archivo `plugins/Skript/statsbot.key`, pega solo la clave, guárdalo y escribe `statsbot enviar` en la consola.')
        .footer('No la compartas. Si se filtra, usa /tops clave nueva:true y actualiza el archivo.');
      return interaction.reply(ui.message(card, { ephemeral: true }));
    }
    return null;
  },
};
