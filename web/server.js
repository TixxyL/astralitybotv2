const path = require('path');
const express = require('express');
const { PermissionsBitField, PermissionFlagsBits } = require('discord.js');
const config = require('../config');
const { getGuildSettings, saveGuildSettings } = require('../utils/database');
const mcstats = require('../src/features/mcstats');

const app = express();
const port = Number(process.env.WEB_PORT) || 3000;
const webToken = process.env.WEB_TOKEN;

app.use(express.json({ limit: '512kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/terms', (request, response) => response.sendFile(path.join(__dirname, 'public', 'terms.html')));
app.get('/privacy', (request, response) => response.sendFile(path.join(__dirname, 'public', 'privacy.html')));

app.get('/install', (request, response) => {
  const installUrl = new URL('https://discord.com/oauth2/authorize');
  installUrl.searchParams.set('client_id', config.clientId);
  installUrl.searchParams.set('scope', 'bot applications.commands');
  installUrl.searchParams.set('permissions', PermissionsBitField.resolve([
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.EmbedLinks,
    PermissionFlagsBits.ReadMessageHistory,
    PermissionFlagsBits.AttachFiles,
    PermissionFlagsBits.ManageMessages,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.KickMembers,
    PermissionFlagsBits.BanMembers,
    PermissionFlagsBits.ModerateMembers,
  ]).toString());
  response.redirect(installUrl.toString());
});

function authenticated(request, response, next) {
  if (!webToken || request.get('x-api-key') !== webToken) {
    return response.status(401).json({ error: 'No autorizado' });
  }
  next();
}

function defaults() {
  return {
    ...config.defaultGuildSettings,
    minecraft: { ...config.defaultGuildSettings.minecraft },
  };
}

app.get('/api/health', (request, response) => response.json({ online: true, uptime: process.uptime() }));

// Datos del survival (script discord_stats.sk). Usa su propia clave (/tops clave).
app.post('/api/mc/stats', (request, response) => {
  if (!mcstats.verifyKey(request.get('x-stats-key'))) {
    return response.status(401).json({ error: 'No autorizado' });
  }
  try {
    return response.json(mcstats.ingest(request.body));
  } catch (error) {
    console.error('[TOPS] Error al recibir datos:', error.message);
    return response.status(500).json({ error: 'Error interno' });
  }
});

app.get('/api/guild/:guildId/settings', authenticated, (request, response) => {
  response.json(getGuildSettings(request.params.guildId, defaults()));
});

app.put('/api/guild/:guildId/settings', authenticated, (request, response) => {
  const current = getGuildSettings(request.params.guildId, defaults());
  const incoming = request.body || {};
  const next = {
    ...current,
    logChannelId: typeof incoming.logChannelId === 'string' ? incoming.logChannelId : current.logChannelId,
    ticketCategoryName: typeof incoming.ticketCategoryName === 'string' ? incoming.ticketCategoryName.slice(0, 90) : current.ticketCategoryName,
    ticketPing: typeof incoming.ticketPing === 'string' ? incoming.ticketPing.slice(0, 200) : current.ticketPing,
    ticketStaffRoleIds: Array.isArray(incoming.ticketStaffRoleIds) ? incoming.ticketStaffRoleIds.map(String).slice(0, 10) : current.ticketStaffRoleIds,
    minecraft: {
      host: typeof incoming.minecraft?.host === 'string' ? incoming.minecraft.host.slice(0, 255) : current.minecraft.host,
      port: Number.isInteger(incoming.minecraft?.port) ? incoming.minecraft.port : current.minecraft.port,
    },
  };
  saveGuildSettings(request.params.guildId, next);
  response.json(next);
});

app.listen(port, () => console.log(`Panel web disponible en el puerto ${port}`));
