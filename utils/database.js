const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const dataDirectory = path.join(__dirname, '..', 'data');
const databasePath = process.env.DATABASE_PATH || path.join(dataDirectory, 'astrality.sqlite');
fs.mkdirSync(dataDirectory, { recursive: true });

const db = new Database(databasePath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
  CREATE TABLE IF NOT EXISTS warnings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    moderator_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS warnings_user_idx ON warnings (guild_id, user_id);

  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL UNIQUE,
    owner_id TEXT NOT NULL,
    reason TEXT,
    claimed_by TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL,
    closed_at TEXT,
    closed_by TEXT
  );
  CREATE INDEX IF NOT EXISTS tickets_owner_idx ON tickets (guild_id, owner_id, status);

  CREATE TABLE IF NOT EXISTS ticket_ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL UNIQUE,
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    owner_id TEXT NOT NULL,
    staff_id TEXT,
    rating INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (ticket_id) REFERENCES tickets(id)
  );

  CREATE TABLE IF NOT EXISTS automod_settings (
    guild_id TEXT PRIMARY KEY,
    enabled INTEGER NOT NULL DEFAULT 1,
    block_links INTEGER NOT NULL DEFAULT 1,
    timeout_minutes INTEGER NOT NULL DEFAULT 5,
    allowed_domains TEXT NOT NULL DEFAULT '[]'
  );

  CREATE TABLE IF NOT EXISTS automod_strikes (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    strikes INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (guild_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS guild_settings (
    guild_id TEXT PRIMARY KEY,
    settings TEXT NOT NULL DEFAULT '{}'
  );

  CREATE TABLE IF NOT EXISTS moderation_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    action TEXT NOT NULL,
    moderator_id TEXT NOT NULL,
    target_id TEXT,
    reason TEXT,
    extra TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS moderation_logs_user_idx ON moderation_logs (guild_id, target_id, id);

  CREATE TABLE IF NOT EXISTS invite_snapshots (
    guild_id TEXT NOT NULL,
    invite_code TEXT NOT NULL,
    uses INTEGER NOT NULL DEFAULT 0,
    inviter_id TEXT,
    PRIMARY KEY (guild_id, invite_code)
  );

  CREATE TABLE IF NOT EXISTS invite_uses (
    guild_id TEXT NOT NULL,
    member_id TEXT NOT NULL,
    inviter_id TEXT NOT NULL,
    invite_code TEXT,
    joined_at TEXT NOT NULL,
    PRIMARY KEY (guild_id, member_id)
  );
  CREATE INDEX IF NOT EXISTS invite_uses_inviter_idx ON invite_uses (guild_id, inviter_id);
`);

// Agrega columnas nuevas sin tocar los datos existentes.
function addColumn(table, definition) {
  try {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${definition}`);
  } catch (error) {
    if (!error.message.includes('duplicate column name')) throw error;
  }
}

addColumn('tickets', 'first_staff_id TEXT');
addColumn('ticket_ratings', 'comment TEXT');
addColumn('tickets', 'type TEXT');
addColumn('tickets', 'answers TEXT');
addColumn('tickets', 'close_reason TEXT');
addColumn('tickets', 'last_activity_at TEXT');
addColumn('tickets', 'last_activity_by TEXT');
addColumn('tickets', 'inactivity_warned_at TEXT');

db.exec(`
  CREATE TABLE IF NOT EXISTS bot_meta (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS suggestions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    channel_id TEXT,
    message_id TEXT,
    thread_id TEXT,
    author_id TEXT NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    staff_id TEXT,
    staff_reason TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT
  );
  CREATE INDEX IF NOT EXISTS suggestions_guild_idx ON suggestions (guild_id, id);

  CREATE TABLE IF NOT EXISTS suggestion_votes (
    suggestion_id INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    vote INTEGER NOT NULL,
    PRIMARY KEY (suggestion_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS giveaways (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    message_id TEXT,
    host_id TEXT NOT NULL,
    prize TEXT NOT NULL,
    description TEXT,
    image_url TEXT,
    winners_count INTEGER NOT NULL DEFAULT 1,
    required_role_id TEXT,
    ends_at TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    winner_ids TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS giveaways_status_idx ON giveaways (status, ends_at);

  CREATE TABLE IF NOT EXISTS giveaway_entries (
    giveaway_id INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    joined_at TEXT NOT NULL,
    PRIMARY KEY (giveaway_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS role_panels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    message_id TEXT,
    title TEXT NOT NULL,
    description TEXT,
    roles TEXT NOT NULL DEFAULT '[]',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS mc_players (
    uuid TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_lower TEXT NOT NULL,
    data TEXT NOT NULL DEFAULT '{}',
    online INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_mc_players_name ON mc_players(name_lower);
`);

function migrateWarnings() {
  const legacyPath = path.join(dataDirectory, 'warnings.json');
  if (!fs.existsSync(legacyPath)) return;
  const count = db.prepare('SELECT COUNT(*) AS count FROM warnings').get().count;
  if (count > 0) return;

  let legacy;
  try {
    legacy = JSON.parse(fs.readFileSync(legacyPath, 'utf8'));
  } catch {
    return;
  }

  const insert = db.prepare(
    'INSERT INTO warnings (guild_id, user_id, moderator_id, reason, created_at) VALUES (?, ?, ?, ?, ?)'
  );
  const migrate = db.transaction(() => {
    for (const [key, warnings] of Object.entries(legacy)) {
      const separator = key.indexOf(':');
      if (separator < 1 || !Array.isArray(warnings)) continue;
      const guildId = key.slice(0, separator);
      const userId = key.slice(separator + 1);
      for (const warning of warnings) {
        insert.run(guildId, userId, warning.moderatorId || 'unknown', warning.reason || 'Sin razón', warning.timestamp || new Date().toISOString());
      }
    }
  });
  migrate();
}

migrateWarnings();

function addWarning(guildId, userId, moderatorId, reason) {
  const result = db.prepare(
    'INSERT INTO warnings (guild_id, user_id, moderator_id, reason, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(guildId, userId, moderatorId, reason, new Date().toISOString());
  return db.prepare('SELECT id, moderator_id AS moderatorId, reason, created_at AS timestamp FROM warnings WHERE id = ?').get(result.lastInsertRowid);
}

function getWarnings(guildId, userId) {
  return db.prepare(
    'SELECT id, moderator_id AS moderatorId, reason, created_at AS timestamp FROM warnings WHERE guild_id = ? AND user_id = ? ORDER BY id ASC'
  ).all(guildId, userId);
}

function clearWarnings(guildId, userId) {
  const result = db.prepare('DELETE FROM warnings WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  return result.changes;
}

const TICKET_COLUMNS = `
  id, guild_id AS guildId, channel_id AS channelId, owner_id AS ownerId, reason, type, answers,
  first_staff_id AS firstStaffId, claimed_by AS claimedBy, status, created_at AS createdAt,
  closed_at AS closedAt, closed_by AS closedBy, close_reason AS closeReason,
  last_activity_at AS lastActivityAt, last_activity_by AS lastActivityBy,
  inactivity_warned_at AS inactivityWarnedAt`;

function parseTicket(row) {
  if (!row) return row;
  let answers = [];
  try {
    answers = row.answers ? JSON.parse(row.answers) : [];
  } catch {
    answers = [];
  }
  return { ...row, answers };
}

// Reserva un numero de ticket antes de crear el canal (el canal se llama
// ticket-0042-...). Luego attachTicketChannel le asigna el canal real.
function createTicket({ guildId, channelId, ownerId, reason, type, answers }) {
  const now = new Date().toISOString();
  const result = db.prepare(`
    INSERT OR IGNORE INTO tickets (guild_id, channel_id, owner_id, reason, type, answers, created_at, last_activity_at, last_activity_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'owner')
  `).run(guildId, channelId, ownerId, reason || null, type || null, answers ? JSON.stringify(answers) : null, now, now);
  return result.changes ? Number(result.lastInsertRowid) : null;
}

function attachTicketChannel(ticketId, channelId) {
  db.prepare('UPDATE tickets SET channel_id = ? WHERE id = ?').run(channelId, ticketId);
}

function deleteTicketRecord(ticketId) {
  db.prepare('DELETE FROM tickets WHERE id = ?').run(ticketId);
}

function claimTicket(channelId, staffId) {
  db.prepare('UPDATE tickets SET claimed_by = ? WHERE channel_id = ? AND status = \'open\'').run(staffId, channelId);
}

function getTicket(channelId) {
  return parseTicket(db.prepare(`SELECT ${TICKET_COLUMNS} FROM tickets WHERE channel_id = ?`).get(channelId));
}

function getOpenTicketByOwner(guildId, ownerId) {
  return parseTicket(db.prepare(`
    SELECT ${TICKET_COLUMNS} FROM tickets
    WHERE guild_id = ? AND owner_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1
  `).get(guildId, ownerId));
}

function setFirstStaff(channelId, staffId) {
  db.prepare('UPDATE tickets SET first_staff_id = ? WHERE channel_id = ? AND first_staff_id IS NULL').run(staffId, channelId);
}

function closeTicket(channelId, staffId, reason = null) {
  db.prepare(
    'UPDATE tickets SET status = \'closed\', closed_at = ?, closed_by = ?, close_reason = ? WHERE channel_id = ?'
  ).run(new Date().toISOString(), staffId, reason, channelId);
}

function reopenTicket(channelId) {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE tickets SET status = 'open', closed_at = NULL, closed_by = NULL, close_reason = NULL,
      last_activity_at = ?, last_activity_by = 'staff', inactivity_warned_at = NULL
    WHERE channel_id = ?
  `).run(now, channelId);
}

function markTicketDeleted(channelId) {
  db.prepare('UPDATE tickets SET status = \'deleted\' WHERE channel_id = ?').run(channelId);
}

// Guarda quien hablo por ultima vez (owner o staff) para el cierre automatico.
function touchTicketActivity(channelId, by) {
  db.prepare(`
    UPDATE tickets SET last_activity_at = ?, last_activity_by = ?, inactivity_warned_at = NULL
    WHERE channel_id = ? AND status = 'open'
  `).run(new Date().toISOString(), by, channelId);
}

function markTicketInactivityWarned(channelId) {
  db.prepare('UPDATE tickets SET inactivity_warned_at = ? WHERE channel_id = ?').run(new Date().toISOString(), channelId);
}

function getAllOpenTickets() {
  return db.prepare(`SELECT ${TICKET_COLUMNS} FROM tickets WHERE status = 'open'`).all().map(parseTicket);
}

function countOpenTickets(guildId) {
  if (guildId) return db.prepare('SELECT COUNT(*) AS count FROM tickets WHERE guild_id = ? AND status = \'open\'').get(guildId).count;
  return db.prepare('SELECT COUNT(*) AS count FROM tickets WHERE status = \'open\'').get().count;
}

function getOpenTickets(guildId) {
  return db.prepare(`
    SELECT channel_id AS channelId, owner_id AS ownerId, reason, type, claimed_by AS claimedBy, created_at AS createdAt,
      last_activity_at AS lastActivityAt, id
    FROM tickets WHERE guild_id = ? AND status = 'open' ORDER BY id ASC
  `).all(guildId);
}

function addTicketRating({ ticketId, guildId, channelId, ownerId, staffId, rating, comment }) {
  db.prepare(`
    INSERT OR IGNORE INTO ticket_ratings (ticket_id, guild_id, channel_id, owner_id, staff_id, rating, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(ticketId, guildId, channelId, ownerId, staffId || null, rating, comment || null, new Date().toISOString());
  return db.prepare('SELECT changes() AS changes').get().changes > 0;
}

function getTicketRatingStats(guildId, staffId = null) {
  const where = staffId ? 'AND staff_id = ?' : '';
  const parameters = staffId ? [guildId, staffId] : [guildId];
  return db.prepare(`
    SELECT staff_id AS staffId, COUNT(*) AS total, ROUND(AVG(rating), 2) AS average,
      SUM(CASE WHEN rating = 5 THEN 1 ELSE 0 END) AS fiveStars
    FROM ticket_ratings WHERE guild_id = ? ${where} AND staff_id IS NOT NULL
    GROUP BY staff_id ORDER BY average DESC
  `).all(...parameters);
}

function getAutomodSettings(guildId, defaults) {
  const row = db.prepare('SELECT enabled, block_links AS blockLinks, timeout_minutes AS timeoutMinutes, allowed_domains AS allowedDomains FROM automod_settings WHERE guild_id = ?').get(guildId);
  if (!row) return { ...defaults, allowedDomains: [...defaults.allowedDomains] };
  return {
    enabled: Boolean(row.enabled),
    blockLinks: Boolean(row.blockLinks),
    timeoutMinutes: row.timeoutMinutes,
    allowedDomains: JSON.parse(row.allowedDomains),
  };
}

function saveAutomodSettings(guildId, settings) {
  db.prepare(`
    INSERT INTO automod_settings (guild_id, enabled, block_links, timeout_minutes, allowed_domains)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(guild_id) DO UPDATE SET
      enabled = excluded.enabled,
      block_links = excluded.block_links,
      timeout_minutes = excluded.timeout_minutes,
      allowed_domains = excluded.allowed_domains
  `).run(guildId, settings.enabled ? 1 : 0, settings.blockLinks ? 1 : 0, settings.timeoutMinutes, JSON.stringify(settings.allowedDomains));
}

function addAutomodStrike(guildId, userId) {
  const current = db.prepare('SELECT strikes FROM automod_strikes WHERE guild_id = ? AND user_id = ?').get(guildId, userId);
  const strikes = (current?.strikes || 0) + 1;
  db.prepare(`
    INSERT INTO automod_strikes (guild_id, user_id, strikes, updated_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(guild_id, user_id) DO UPDATE SET strikes = excluded.strikes, updated_at = excluded.updated_at
  `).run(guildId, userId, strikes, new Date().toISOString());
  return strikes;
}

function resetAutomodStrikes(guildId, userId) {
  db.prepare('DELETE FROM automod_strikes WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
}

function getGuildSettings(guildId, defaults = {}) {
  const row = db.prepare('SELECT settings FROM guild_settings WHERE guild_id = ?').get(guildId);
  if (!row) return { ...defaults };
  try {
    return { ...defaults, ...JSON.parse(row.settings) };
  } catch {
    return { ...defaults };
  }
}

function saveGuildSettings(guildId, settings) {
  db.prepare(`
    INSERT INTO guild_settings (guild_id, settings) VALUES (?, ?)
    ON CONFLICT(guild_id) DO UPDATE SET settings = excluded.settings
  `).run(guildId, JSON.stringify(settings));
}

function addModerationLog({ guildId, action, moderatorId, targetId, reason, extra }) {
  db.prepare(`
    INSERT INTO moderation_logs (guild_id, action, moderator_id, target_id, reason, extra, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(guildId, action, moderatorId, targetId || null, reason || null, extra || null, new Date().toISOString());
}

function getModerationLogs(guildId, targetId, limit = 20) {
  return db.prepare(`
    SELECT action, moderator_id AS moderatorId, target_id AS targetId, reason, extra, created_at AS timestamp
    FROM moderation_logs WHERE guild_id = ? AND target_id = ? ORDER BY id DESC LIMIT ?
  `).all(guildId, targetId, limit);
}

function replaceInviteSnapshots(guildId, snapshots) {
  const transaction = db.transaction(() => {
    db.prepare('DELETE FROM invite_snapshots WHERE guild_id = ?').run(guildId);
    const insert = db.prepare(`
      INSERT INTO invite_snapshots (guild_id, invite_code, uses, inviter_id)
      VALUES (?, ?, ?, ?)
    `);
    for (const snapshot of snapshots) {
      insert.run(guildId, snapshot.code, snapshot.uses, snapshot.inviterId || null);
    }
  });
  transaction();
}

function recordInviteUse({ guildId, memberId, inviterId, inviteCode }) {
  db.prepare(`
    INSERT INTO invite_uses (guild_id, member_id, inviter_id, invite_code, joined_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(guild_id, member_id) DO UPDATE SET
      inviter_id = excluded.inviter_id,
      invite_code = excluded.invite_code,
      joined_at = excluded.joined_at
  `).run(guildId, memberId, inviterId, inviteCode || null, new Date().toISOString());
}

function getInviteCount(guildId, inviterId) {
  return db.prepare('SELECT COUNT(*) AS count FROM invite_uses WHERE guild_id = ? AND inviter_id = ?').get(guildId, inviterId).count;
}

function getInvitedMembers(guildId, inviterId, limit = 50) {
  return db.prepare(`
    SELECT member_id AS memberId, invite_code AS inviteCode, joined_at AS joinedAt
    FROM invite_uses
    WHERE guild_id = ? AND inviter_id = ?
    ORDER BY joined_at DESC
    LIMIT ?
  `).all(guildId, inviterId, limit);
}

// ---------- Meta (valores sueltos del bot) ----------
function getMeta(key) {
  return db.prepare('SELECT value FROM bot_meta WHERE key = ?').get(key)?.value ?? null;
}

function setMeta(key, value) {
  db.prepare(`
    INSERT INTO bot_meta (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `).run(key, value == null ? null : String(value));
}

// ---------- Sugerencias ----------
const SUGGESTION_COLUMNS = `
  id, guild_id AS guildId, channel_id AS channelId, message_id AS messageId, thread_id AS threadId,
  author_id AS authorId, title, content, status, staff_id AS staffId, staff_reason AS staffReason,
  created_at AS createdAt, updated_at AS updatedAt`;

function createSuggestion({ guildId, channelId, authorId, title, content }) {
  const result = db.prepare(`
    INSERT INTO suggestions (guild_id, channel_id, author_id, title, content, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(guildId, channelId, authorId, title, content, new Date().toISOString());
  return Number(result.lastInsertRowid);
}

function updateSuggestionMessage(id, { messageId, threadId }) {
  db.prepare('UPDATE suggestions SET message_id = ?, thread_id = ? WHERE id = ?').run(messageId || null, threadId || null, id);
}

function deleteSuggestion(id) {
  db.prepare('DELETE FROM suggestion_votes WHERE suggestion_id = ?').run(id);
  db.prepare('DELETE FROM suggestions WHERE id = ?').run(id);
}

function getSuggestion(guildId, id) {
  return db.prepare(`SELECT ${SUGGESTION_COLUMNS} FROM suggestions WHERE guild_id = ? AND id = ?`).get(guildId, id);
}

function setSuggestionStatus(id, { status, staffId, reason }) {
  db.prepare(`
    UPDATE suggestions SET status = ?, staff_id = ?, staff_reason = ?, updated_at = ? WHERE id = ?
  `).run(status, staffId, reason || null, new Date().toISOString(), id);
}

// Vota, cambia el voto o lo quita si repite el mismo. Devuelve el voto final (1, -1 o 0).
function toggleSuggestionVote(id, userId, vote) {
  const current = db.prepare('SELECT vote FROM suggestion_votes WHERE suggestion_id = ? AND user_id = ?').get(id, userId);
  if (current?.vote === vote) {
    db.prepare('DELETE FROM suggestion_votes WHERE suggestion_id = ? AND user_id = ?').run(id, userId);
    return 0;
  }
  db.prepare(`
    INSERT INTO suggestion_votes (suggestion_id, user_id, vote) VALUES (?, ?, ?)
    ON CONFLICT(suggestion_id, user_id) DO UPDATE SET vote = excluded.vote
  `).run(id, userId, vote);
  return vote;
}

function getSuggestionVotes(id) {
  const row = db.prepare(`
    SELECT SUM(CASE WHEN vote = 1 THEN 1 ELSE 0 END) AS up, SUM(CASE WHEN vote = -1 THEN 1 ELSE 0 END) AS down
    FROM suggestion_votes WHERE suggestion_id = ?
  `).get(id);
  return { up: row?.up || 0, down: row?.down || 0 };
}

// ---------- Sorteos ----------
const GIVEAWAY_COLUMNS = `
  id, guild_id AS guildId, channel_id AS channelId, message_id AS messageId, host_id AS hostId, prize,
  description, image_url AS imageUrl, winners_count AS winnersCount, required_role_id AS requiredRoleId,
  ends_at AS endsAt, status, winner_ids AS winnerIds, created_at AS createdAt`;

function parseGiveaway(row) {
  if (!row) return row;
  let winnerIds = [];
  try {
    winnerIds = JSON.parse(row.winnerIds || '[]');
  } catch {
    winnerIds = [];
  }
  return { ...row, winnerIds };
}

function createGiveaway({ guildId, channelId, hostId, prize, description, imageUrl, winnersCount, requiredRoleId, endsAt }) {
  const result = db.prepare(`
    INSERT INTO giveaways (guild_id, channel_id, host_id, prize, description, image_url, winners_count, required_role_id, ends_at, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(guildId, channelId, hostId, prize, description || null, imageUrl || null, winnersCount, requiredRoleId || null,
    new Date(endsAt).toISOString(), new Date().toISOString());
  return Number(result.lastInsertRowid);
}

function setGiveawayMessage(id, messageId) {
  db.prepare('UPDATE giveaways SET message_id = ? WHERE id = ?').run(messageId, id);
}

function deleteGiveaway(id) {
  db.prepare('DELETE FROM giveaway_entries WHERE giveaway_id = ?').run(id);
  db.prepare('DELETE FROM giveaways WHERE id = ?').run(id);
}

function getGiveaway(id) {
  return parseGiveaway(db.prepare(`SELECT ${GIVEAWAY_COLUMNS} FROM giveaways WHERE id = ?`).get(id));
}

function getDueGiveaways(now = new Date()) {
  return db.prepare(`SELECT ${GIVEAWAY_COLUMNS} FROM giveaways WHERE status = 'active' AND ends_at <= ?`)
    .all(now.toISOString()).map(parseGiveaway);
}

function listGiveaways(guildId, limit = 15) {
  return db.prepare(`SELECT ${GIVEAWAY_COLUMNS} FROM giveaways WHERE guild_id = ? ORDER BY id DESC LIMIT ?`)
    .all(guildId, limit).map(parseGiveaway);
}

function finishGiveaway(id, { status, winnerIds }) {
  db.prepare('UPDATE giveaways SET status = ?, winner_ids = ? WHERE id = ?').run(status, JSON.stringify(winnerIds || []), id);
}

function setGiveawayWinners(id, winnerIds) {
  db.prepare('UPDATE giveaways SET winner_ids = ? WHERE id = ?').run(JSON.stringify(winnerIds), id);
}

// Entra o sale del sorteo. Devuelve true si quedo dentro.
function toggleGiveawayEntry(id, userId) {
  const exists = db.prepare('SELECT 1 FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?').get(id, userId);
  if (exists) {
    db.prepare('DELETE FROM giveaway_entries WHERE giveaway_id = ? AND user_id = ?').run(id, userId);
    return false;
  }
  db.prepare('INSERT INTO giveaway_entries (giveaway_id, user_id, joined_at) VALUES (?, ?, ?)').run(id, userId, new Date().toISOString());
  return true;
}

function getGiveawayEntries(id) {
  return db.prepare('SELECT user_id AS userId FROM giveaway_entries WHERE giveaway_id = ?').all(id).map((row) => row.userId);
}

function countGiveawayEntries(id) {
  return db.prepare('SELECT COUNT(*) AS count FROM giveaway_entries WHERE giveaway_id = ?').get(id).count;
}

// ---------- Paneles de roles ----------
const ROLE_PANEL_COLUMNS = `
  id, guild_id AS guildId, channel_id AS channelId, message_id AS messageId, title, description, roles,
  created_by AS createdBy, created_at AS createdAt`;

function parseRolePanel(row) {
  if (!row) return row;
  let roles = [];
  try {
    roles = JSON.parse(row.roles || '[]');
  } catch {
    roles = [];
  }
  return { ...row, roles };
}

function createRolePanel({ guildId, channelId, title, description, createdBy }) {
  const result = db.prepare(`
    INSERT INTO role_panels (guild_id, channel_id, title, description, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)
  `).run(guildId, channelId, title, description || null, createdBy, new Date().toISOString());
  return Number(result.lastInsertRowid);
}

function getRolePanel(guildId, id) {
  return parseRolePanel(db.prepare(`SELECT ${ROLE_PANEL_COLUMNS} FROM role_panels WHERE guild_id = ? AND id = ?`).get(guildId, id));
}

function listRolePanels(guildId) {
  return db.prepare(`SELECT ${ROLE_PANEL_COLUMNS} FROM role_panels WHERE guild_id = ? ORDER BY id ASC`).all(guildId).map(parseRolePanel);
}

function updateRolePanel(id, { messageId, roles }) {
  if (messageId !== undefined) db.prepare('UPDATE role_panels SET message_id = ? WHERE id = ?').run(messageId, id);
  if (roles !== undefined) db.prepare('UPDATE role_panels SET roles = ? WHERE id = ?').run(JSON.stringify(roles), id);
}

function deleteRolePanel(id) {
  db.prepare('DELETE FROM role_panels WHERE id = ?').run(id);
}

// ---------- Estadisticas del servidor de Minecraft ----------
function parseMcPlayer(row) {
  if (!row) return null;
  let data = {};
  try { data = JSON.parse(row.data || '{}'); } catch { data = {}; }
  return { uuid: row.uuid, name: row.name, online: Boolean(row.online), updatedAt: row.updated_at, data };
}

function upsertMcPlayer({ uuid, name, data, online }) {
  db.prepare(`
    INSERT INTO mc_players (uuid, name, name_lower, data, online, updated_at)
    VALUES (@uuid, @name, @nameLower, @data, @online, @updatedAt)
    ON CONFLICT(uuid) DO UPDATE SET
      name = excluded.name, name_lower = excluded.name_lower, data = excluded.data,
      online = excluded.online, updated_at = excluded.updated_at
  `).run({
    uuid, name, nameLower: name.toLowerCase(), data: JSON.stringify(data || {}),
    online: online ? 1 : 0, updatedAt: new Date().toISOString(),
  });
}

// Marca como conectados solo a los de la lista (sincronizacion completa).
function setMcOnline(uuids) {
  const list = [...new Set(uuids)];
  const run = db.transaction(() => {
    db.prepare('UPDATE mc_players SET online = 0 WHERE online = 1').run();
    const mark = db.prepare('UPDATE mc_players SET online = 1 WHERE uuid = ?');
    for (const uuid of list) mark.run(uuid);
  });
  run();
}

function setMcPlayerOffline(uuid) {
  db.prepare('UPDATE mc_players SET online = 0 WHERE uuid = ?').run(uuid);
}

function getMcPlayerByName(name) {
  return parseMcPlayer(db.prepare('SELECT * FROM mc_players WHERE name_lower = ? ORDER BY updated_at DESC LIMIT 1').get(String(name).toLowerCase()));
}

function searchMcPlayers(prefix, limit = 25) {
  const like = `${String(prefix || '').toLowerCase().replace(/[%_\\]/g, '\\$&')}%`;
  return db.prepare(`
    SELECT name FROM mc_players WHERE name_lower LIKE ? ESCAPE '\\'
    ORDER BY online DESC, updated_at DESC LIMIT ?
  `).all(like, limit).map((row) => row.name);
}

function listMcPlayers() {
  return db.prepare('SELECT * FROM mc_players').all().map(parseMcPlayer);
}

function closeDatabase() {
  if (db.open) db.close();
}

module.exports = {
  addWarning,
  getWarnings,
  clearWarnings,
  createTicket,
  attachTicketChannel,
  deleteTicketRecord,
  claimTicket,
  getTicket,
  getOpenTicketByOwner,
  setFirstStaff,
  closeTicket,
  reopenTicket,
  markTicketDeleted,
  touchTicketActivity,
  markTicketInactivityWarned,
  getAllOpenTickets,
  countOpenTickets,
  getOpenTickets,
  getMeta,
  setMeta,
  createSuggestion,
  updateSuggestionMessage,
  deleteSuggestion,
  getSuggestion,
  setSuggestionStatus,
  toggleSuggestionVote,
  getSuggestionVotes,
  createGiveaway,
  setGiveawayMessage,
  deleteGiveaway,
  getGiveaway,
  getDueGiveaways,
  listGiveaways,
  finishGiveaway,
  setGiveawayWinners,
  toggleGiveawayEntry,
  getGiveawayEntries,
  countGiveawayEntries,
  createRolePanel,
  getRolePanel,
  listRolePanels,
  updateRolePanel,
  deleteRolePanel,
  addTicketRating,
  getTicketRatingStats,
  getAutomodSettings,
  saveAutomodSettings,
  addAutomodStrike,
  resetAutomodStrikes,
  getGuildSettings,
  saveGuildSettings,
  addModerationLog,
  getModerationLogs,
  replaceInviteSnapshots,
  recordInviteUse,
  getInviteCount,
  getInvitedMembers,
  upsertMcPlayer,
  setMcOnline,
  setMcPlayerOffline,
  getMcPlayerByName,
  searchMcPlayers,
  listMcPlayers,
  closeDatabase,
};
