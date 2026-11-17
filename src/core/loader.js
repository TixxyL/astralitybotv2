// Carga comandos (commands/<categoria>/*.js) y eventos (src/events/*.js).
const fs = require('fs');
const path = require('path');
const { Collection } = require('discord.js');

function walk(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...walk(fullPath));
    else if (entry.name.endsWith('.js')) files.push(fullPath);
  }
  return files;
}

function loadCommands(dir) {
  const commands = new Collection();
  for (const file of walk(dir)) {
    const command = require(file);
    if (!command?.data || typeof command.execute !== 'function') {
      console.warn(`[COMANDOS] Ignorado (sin data/execute): ${path.relative(dir, file)}`);
      continue;
    }
    const folder = path.relative(dir, path.dirname(file));
    command.category = command.category || (folder && folder !== '.' ? folder.split(path.sep)[0] : 'utilidad');
    commands.set(command.data.name, command);
  }
  return commands;
}

function loadEvents(client, dir) {
  for (const file of walk(dir)) {
    const event = require(file);
    if (!event?.name || typeof event.execute !== 'function') continue;
    const handler = async (...args) => {
      try {
        await event.execute(...args, client);
      } catch (error) {
        console.error(`[EVENTO ${event.name}]`, error);
      }
    };
    if (event.once) client.once(event.name, handler);
    else client.on(event.name, handler);
  }
}

module.exports = { loadCommands, loadEvents, walk };
