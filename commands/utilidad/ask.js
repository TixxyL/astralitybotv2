const { SlashCommandBuilder } = require('discord.js');
const config = require('../../config');
const ui = require('../../src/ui/components');
const { colors, icons } = require('../../src/ui/theme');

const cooldowns = new Map();

async function requestGemini(endpoint, body) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (response.ok || ![429, 503].includes(response.status) || attempt === 3) return response;
    const retryAfter = Number(response.headers.get('retry-after'));
    const waitMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1500 * attempt;
    await new Promise((resolve) => setTimeout(resolve, Math.min(waitMs, 5000)));
  }
  return null;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ask')
    .setDescription('Pregúntale algo a Astrality Assistant (IA)')
    .addStringOption((option) => option.setName('pregunta').setDescription('Tu pregunta').setMaxLength(2000).setRequired(true)),

  async execute(interaction) {
    if (!config.gemini.apiKey) {
      return interaction.reply(ui.error('IA no configurada', 'Falta `GEMINI_API_KEY` en la configuración del bot.', { ephemeral: true }));
    }
    const now = Date.now();
    const last = cooldowns.get(interaction.user.id) || 0;
    if (now - last < config.gemini.cooldownMs) {
      const seconds = Math.ceil((config.gemini.cooldownMs - (now - last)) / 1000);
      return interaction.reply(ui.warning('Espera un momento', `Puedes volver a preguntar en **${seconds} s**.`, { ephemeral: true }));
    }
    const question = interaction.options.getString('pregunta').trim().slice(0, config.gemini.maxPromptLength);
    cooldowns.set(interaction.user.id, now);
    await interaction.deferReply();

    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.gemini.model)}:generateContent?key=${encodeURIComponent(config.gemini.apiKey)}`;
      const response = await requestGemini(endpoint, {
        systemInstruction: {
          parts: [{ text: 'Eres Astrality Assistant, un asistente útil para la comunidad de un servidor de Minecraft en Discord. Responde en español, con claridad y sin inventar información. Si no sabes algo, dilo.' }],
        },
        contents: [{ role: 'user', parts: [{ text: question }] }],
        generationConfig: { maxOutputTokens: config.gemini.maxOutputTokens, temperature: 0.7 },
      });
      if (!response?.ok) {
        const details = response ? await response.text() : 'sin respuesta';
        console.error(`[GEMINI] ${response?.status}: ${details.slice(0, 300)}`);
        const message = response?.status === 429
          ? 'Se alcanzó el límite temporal de la IA. Inténtalo más tarde.'
          : response?.status === 503 ? 'La IA está saturada. Inténtalo en unos segundos.' : 'La IA no pudo responder ahora.';
        return ui.respond(interaction, ui.error('Error de IA', message));
      }
      const data = await response.json();
      const answer = data.candidates?.[0]?.content?.parts?.map((part) => part.text || '').join('').trim();
      if (!answer) throw new Error('Respuesta vacía');

      const built = ui.card(colors.primary)
        .text(`### ${icons.brand} Astrality Assistant\n> ${ui.truncate(question, 300).replace(/\n/g, ' ')}\n-# Pregunta de ${interaction.user}`)
        .separator()
        .text(ui.truncate(answer, 3300))
        .footer('Respuesta generada por IA · puede contener errores');
      return ui.respond(interaction, ui.message(built));
    } catch (error) {
      console.error('[GEMINI] Error:', error.message);
      return ui.respond(interaction, ui.error('Error de IA', 'No se pudo conectar con la IA. Inténtalo nuevamente.'));
    }
  },
};
