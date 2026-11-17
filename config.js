// Configuración centralizada del bot. Todo lo que antes estaba
// repetido/hardcodeado en cada comando (IDs, whitelist, colores) vive aquí.
require('dotenv').config();
const fs = require('fs');
const path = require('path');

function parseIdList(value, fallback) {
  if (!value) return fallback;
  return value.split(',').map((id) => id.trim()).filter(Boolean);
}

function parseWordList(value, fallback = []) {
  return [...new Set([...fallback, ...parseIdList(value, [])].map((word) => word.toLowerCase()))];
}

function parseRegexPatterns() {
  const fileNames = ['palabras_regex_antievasion.txt', 'palabras_regex_antievasion_set2.txt'];
  const patterns = [];

  for (const fileName of fileNames) {
    const filePath = path.join(__dirname, fileName);
    if (!fs.existsSync(filePath)) continue;

    const filePatterns = fs.readFileSync(filePath, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line && !line.trim().startsWith('#') && line.includes('=>'))
      .map((line) => line.slice(line.indexOf('=>') + 2).trim());
    patterns.push(...filePatterns);
  }

  return [...new Set(patterns)].map((pattern) => {
    try {
      return new RegExp(`(?:^|[^a-z0-9])(?:${pattern})(?:$|[^a-z0-9])`, 'i');
    } catch (error) {
      console.error('[AUTOMOD] Regex inválida ignorada:', pattern, error.message);
      return null;
    }
  }).filter(Boolean);
}

module.exports = {
  token: process.env.TOKEN,
  clientId: process.env.CLIENT_ID || '945922802257645630',
  // Si se define GUILD_ID, los comandos se registran solo en ese servidor
  // (se actualizan al instante). Si se deja vacío, se registran de forma
  // global (pueden tardar hasta 1 hora en propagarse).
  guildId: process.env.GUILD_ID || '',

  // Canal donde se publican todos los logs (mensajes borrados/editados,
  // acciones de moderación, entradas/salidas de miembros).
  logChannelId: process.env.LOG_CHANNEL_ID || '1530464190928650291',
  transcriptChannelId: process.env.TRANSCRIPT_CHANNEL_ID || '',
  inviteChannelId: process.env.INVITE_CHANNEL_ID || '1554371192528310292',

  // Usuarios que siempre tienen acceso a comandos de moderación/admin,
  // sin importar sus permisos de rol en el servidor.
  adminIds: parseIdList(process.env.ADMIN_IDS, ['726088024428904499', '1143305402994413739']),

  // Mención que se publica al crear un ticket nuevo (usuario o rol staff).
  ticketPing: process.env.TICKET_PING || '<@1530063998370975888>',
  ticketCategoryName: process.env.TICKET_CATEGORY_NAME || 'TICKETS',
  ticketStaffRoleIds: parseIdList(process.env.TICKET_STAFF_ROLE_IDS, []),
  defaultGuildSettings: {
    logChannelId: process.env.LOG_CHANNEL_ID || '1550766657700364359',
    transcriptChannelId: process.env.TRANSCRIPT_CHANNEL_ID || '',
    inviteChannelId: process.env.INVITE_CHANNEL_ID || '1554371192528310292',
    ticketCategoryName: process.env.TICKET_CATEGORY_NAME || 'TICKETS',
    ticketPing: process.env.TICKET_PING || '<@1530063998370975888>',
    ticketStaffRoleIds: parseIdList(process.env.TICKET_STAFF_ROLE_IDS, []),
    minecraft: {
      host: process.env.MC_HOST || 'mc.astrality.xyz',
      port: Number(process.env.MC_PORT) || 25565,
    },
  },

  automod: {
    enabled: process.env.AUTOMOD_ENABLED !== 'false',
    blockLinks: process.env.AUTOMOD_BLOCK_LINKS !== 'false',
    maxMessages: Number(process.env.AUTOMOD_MAX_MESSAGES) || 5,
    intervalMs: Number(process.env.AUTOMOD_INTERVAL_MS) || 7000,
    timeoutMinutes: Number(process.env.AUTOMOD_TIMEOUT_MINUTES) || 5,
    allowedDomains: parseIdList(process.env.AUTOMOD_ALLOWED_DOMAINS, []),
    blockedWords: parseWordList(process.env.AUTOMOD_BLOCKED_WORDS, ['puta', 'puto', 'mierda', 'cono', 'cabron', 'pendejo', 'maricon']),
    blockedPatterns: parseRegexPatterns(),
  },

  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-3.6-flash',
    maxPromptLength: Number(process.env.GEMINI_MAX_PROMPT_LENGTH) || 2000,
    maxOutputTokens: Number(process.env.GEMINI_MAX_OUTPUT_TOKENS) || 700,
    cooldownMs: Number(process.env.GEMINI_COOLDOWN_MS) || 10000,
  },

  // Datos del servidor de Minecraft para /ip.
  // Ojo: el hosting (Pterodactyl) define SERVER_IP y SERVER_PORT con la IP del
  // propio bot, por eso aqui se usan MC_HOST y MC_PORT.
  serverIp: process.env.MC_HOST || 'mc.astrality.xyz',
  serverPort: process.env.MC_PORT || '25565',
  // Puerto que se muestra en /ip (vacio = no se muestra, basta con la direccion).
  publicPort: process.env.MC_PUBLIC_PORT || '',
  serverVersion: process.env.SERVER_VERSION || '1.20.x - 1.21.x (Java y Bedrock)',

  // Paleta de Astrality (lila/rosa). Los mensajes nuevos usan src/ui/theme.js;
  // estos valores se mantienen para el codigo que aun los lea.
  colors: {
    primary: 0xc3a6ff,
    success: 0x7cf0a8,
    danger: 0xff6b81,
    warning: 0xffd37a,
  },

  brand: {
    name: 'Astrality Network',
    // Direccion que se muestra a los jugadores (estado en vivo, bienvenida, /ip).
    address: process.env.SERVER_ADDRESS || 'mc.astrality.xyz',
    // Enlaces opcionales: si los defines aparecen como botones.
    website: process.env.WEBSITE_URL || '',
    store: process.env.STORE_URL || '',
    discordInvite: process.env.DISCORD_INVITE_URL || '',
  },

  // Tipos de ticket. Cada uno abre un formulario distinto y va a su propia
  // categoria (se crea sola si no existe). Maximo 5 preguntas por tipo.
  tickets: {
    types: [
      {
        id: 'general',
        label: 'Soporte general',
        emoji: '💬',
        description: 'Dudas y ayuda general',
        category: 'TICKETS · SOPORTE',
        questions: [
          { id: 'nick', label: 'Tu nick de Minecraft', style: 'short', required: false, max: 32 },
          { id: 'detalle', label: '¿En qué te podemos ayudar?', style: 'paragraph', required: true, max: 1000 },
        ],
      },
      {
        id: 'tecnico',
        label: 'Soporte técnico',
        emoji: '🛠️',
        description: 'Errores, bugs o problemas para entrar',
        category: 'TICKETS · SOPORTE',
        questions: [
          { id: 'nick', label: 'Tu nick de Minecraft', style: 'short', required: true, max: 32 },
          { id: 'plataforma', label: '¿Java o Bedrock? ¿Qué versión?', style: 'short', required: true, max: 60 },
          { id: 'detalle', label: 'Describe el problema', style: 'paragraph', required: true, max: 1000 },
        ],
      },
      {
        id: 'tienda',
        label: 'Tienda y compras',
        emoji: '💳',
        description: 'Pagos, rangos o paquetes que no llegaron',
        category: 'TICKETS · TIENDA',
        questions: [
          { id: 'nick', label: 'Nick con el que compraste', style: 'short', required: true, max: 32 },
          { id: 'transaccion', label: 'ID de transacción (si lo tienes)', style: 'short', required: false, max: 100 },
          { id: 'detalle', label: '¿Qué pasó con tu compra?', style: 'paragraph', required: true, max: 1000 },
        ],
      },
      {
        id: 'reporte',
        label: 'Reportar jugador',
        emoji: '🚨',
        description: 'Hacks, abusos o mal comportamiento',
        category: 'TICKETS · REPORTES',
        questions: [
          { id: 'reportado', label: 'Nick del jugador reportado', style: 'short', required: true, max: 32 },
          { id: 'detalle', label: '¿Qué pasó?', style: 'paragraph', required: true, max: 1000 },
          { id: 'pruebas', label: 'Pruebas (enlaces a video o imágenes)', style: 'paragraph', required: false, max: 500 },
        ],
      },
      {
        id: 'apelacion',
        label: 'Apelar sanción',
        emoji: '⚖️',
        description: 'Baneos o muteos que crees injustos',
        category: 'TICKETS · APELACIONES',
        questions: [
          { id: 'nick', label: 'Tu nick de Minecraft', style: 'short', required: true, max: 32 },
          { id: 'sancion', label: '¿Qué sanción recibiste y cuándo?', style: 'short', required: true, max: 150 },
          { id: 'detalle', label: '¿Por qué deberíamos retirarla?', style: 'paragraph', required: true, max: 1000 },
        ],
      },
    ],
    // Cierre automatico: si el staff respondio y el usuario no contesta en
    // WARN horas se le avisa; si sigue sin contestar a las CLOSE horas, se cierra.
    autoClose: {
      enabled: process.env.TICKET_AUTOCLOSE !== 'false',
      warnHours: Number(process.env.TICKET_INACTIVE_WARN_HOURS) || 24,
      closeHours: Number(process.env.TICKET_INACTIVE_CLOSE_HOURS) || 48,
    },
  },

  minecraft: {
    // Cada cuanto se actualiza el mensaje de estado en vivo (minimo 30 s).
    updateIntervalMs: Math.max(30000, Number(process.env.MC_STATUS_INTERVAL_MS) || 60000),
    // Puerto Bedrock opcional para mostrarlo tambien en el estado.
    bedrockPort: Number(process.env.BEDROCK_PORT) || null,
  },
};
