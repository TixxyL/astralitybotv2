const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { requirePermission } = require('../../utils/permissions');
const ui = require('../../src/ui/components');
const { colors } = require('../../src/ui/theme');

// Guia para vincular la cuenta de Minecraft con Discord (nLogin). El bot de
// login es otro bot: se menciona con la opcion "bot".
module.exports = {
  data: new SlashCommandBuilder()
    .setName('guiavincular')
    .setDescription('Envía la guía para vincular la cuenta de Minecraft con Discord')
    .addUserOption((option) => option.setName('bot').setDescription('Bot de login (nLogin) al que se le envía el código'))
    .addChannelOption((option) => option.setName('tickets').setDescription('Canal de tickets para pedir ayuda'))
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  async execute(interaction) {
    if (!(await requirePermission(interaction, PermissionFlagsBits.Administrator))) return;
    const loginBot = interaction.options.getUser('bot');
    const ticketChannel = interaction.options.getChannel('tickets');
    const bot = loginBot ? `${loginBot}` : 'el bot de login';
    const help = ticketChannel ? `abre un ticket en ${ticketChannel}` : 'abre un ticket';

    const built = ui.card(colors.primary)
      .section(
        '### 🔗 Vincula tu cuenta de Minecraft con Discord\n' +
        'Protege tu cuenta de **Astrality** con la verificación en dos pasos. Con tu Discord vinculado, nadie podrá entrar a tu cuenta desde otro lugar sin que tú lo apruebes.',
        { thumbnail: interaction.guild.iconURL({ size: 128, extension: 'png' }) || undefined },
      )
      .separator()
      .text(`**1️⃣ Activa tus mensajes privados**\nClic derecho en el ícono del servidor (en el celular, mantenlo presionado) → **Ajustes de privacidad** → activa **Mensajes directos**. Así ${bot} podrá escribirte.`)
      .text('**2️⃣ Pide tu código en el juego**\nEntra al servidor y escribe:```/discord add```En el chat saldrá **«Haz clic aquí para obtener el comando con el token»**. Haz clic y copia el comando.')
      .text(`**3️⃣ Envíaselo al bot por privado**\nAbre el chat privado con ${bot}, pega el comando y envíalo. Te responderá **«Discord vinculado»** y en el juego verás *«Has sido vinculado con la cuenta…»*. ¡Listo! ✅`)
      .separator()
      .text(`**🛡️ ¿Qué cambia después?**\nSi alguien entra a tu cuenta desde una conexión nueva, ${bot} te mandará un mensaje con un botón para **aprobar** el acceso. Si no fuiste tú, **no lo apruebes**: cambia tu contraseña con \`/changepassword\` y ${help}.`)
      .text('**📌 Ten en cuenta**\n• Puedes vincular hasta **2 cuentas** de Minecraft a un mismo Discord.\n• Tu cuenta de Discord debe tener al menos **10 minutos** de creada.\n• **Nunca compartas tu código.** El staff jamás te lo va a pedir.')
      .text(`**📱 ¿Juegas en Bedrock?**\nAhí vincular es **opcional**. Como en Bedrock no se puede hacer clic en el chat, si no puedes copiar el comando ${help} y te ayudamos.`)
      .brandFooter();
    await interaction.reply(ui.message(built, { allowedMentions: { parse: [] } }));
  },
};
