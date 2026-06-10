import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, '..', 'data');
mkdirSync(dataDir, { recursive: true });

export const db = new Database(join(dataDir, 'app.db'));
db.pragma('journal_mode = WAL');

// Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS filters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    domain TEXT,
    senders TEXT,                       -- comma-separated email addresses
    discord_channel_name TEXT NOT NULL,
    discord_channel_id TEXT,            -- set after the channel is created
    discord_category_id TEXT,           -- category the channel is created in
    discord_ping TEXT,                  -- e.g. <@123> or <@&456>
    active INTEGER NOT NULL DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS processed_emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id TEXT NOT NULL UNIQUE,
    filter_id INTEGER,
    processed_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS gmail_tokens (
    id INTEGER PRIMARY KEY CHECK (id = 1),  -- single row only
    access_token TEXT,
    refresh_token TEXT,
    scope TEXT,
    token_type TEXT,
    expiry_date INTEGER
  );
`);

// Migrations (idempotent, for existing databases).
const filterCols = db.prepare(`PRAGMA table_info(filters)`).all().map((c) => c.name);
if (!filterCols.includes('discord_category_id')) {
    db.exec(`ALTER TABLE filters ADD COLUMN discord_category_id TEXT`);
}

// Prepared statements
const stmts = {
    listFilters: db.prepare('SELECT * FROM filters ORDER BY created_at DESC'),
    getFilter: db.prepare('SELECT * FROM filters WHERE id = ?'),
    createFilter: db.prepare(`
        INSERT INTO filters (name, domain, senders, discord_channel_name, discord_category_id, discord_ping)
        VALUES (@name, @domain, @senders, @discord_channel_name, @discord_category_id, @discord_ping)
    `),
    setActive: db.prepare('UPDATE filters SET active = ? WHERE id = ?'),
    setChannelId: db.prepare('UPDATE filters SET discord_channel_id = ? WHERE id = ?'),
    isProcessed: db.prepare('SELECT 1 FROM processed_emails WHERE message_id = ?'),
    markProcessed: db.prepare('INSERT OR IGNORE INTO processed_emails (message_id, filter_id) VALUES (?, ?)'),
    getTokens: db.prepare('SELECT * FROM gmail_tokens WHERE id = 1'),
    upsertTokens: db.prepare(`
        INSERT INTO gmail_tokens (id, access_token, refresh_token, scope, token_type, expiry_date)
        VALUES (1, @access_token, @refresh_token, @scope, @token_type, @expiry_date)
        ON CONFLICT(id) DO UPDATE SET
          access_token = @access_token,
          refresh_token = COALESCE(@refresh_token, refresh_token),
          scope = @scope,
          token_type = @token_type,
          expiry_date = @expiry_date
    `),
};

// Filters
export function listFilters() {
    return stmts.listFilters.all();
}

export function getFilter(id) {
    return stmts.getFilter.get(id);
}

export function createFilter(data) {
    stmts.createFilter.run({
        name: data.name,
        domain: data.domain || null,
        senders: data.senders || null,
        discord_channel_name: data.discord_channel_name,
        discord_category_id: data.discord_category_id || null,
        discord_ping: data.discord_ping || null,
    });
}

export function setFilterActive(id, active) {
    stmts.setActive.run(active ? 1 : 0, id);
}

export function setFilterChannelId(id, channelId) {
    stmts.setChannelId.run(channelId, id);
}

// Processed emails
export function isProcessed(messageId) {
    return !!stmts.isProcessed.get(messageId);
}

export function markProcessed(messageId, filterId) {
    stmts.markProcessed.run(messageId, filterId ?? null);
}

// Gmail tokens
export function getTokens() {
    const row = stmts.getTokens.get();
    if (!row || !row.access_token) return null;
    return {
        access_token: row.access_token,
        refresh_token: row.refresh_token,
        scope: row.scope,
        token_type: row.token_type,
        expiry_date: row.expiry_date,
    };
}

export function saveTokens(tokens) {
    stmts.upsertTokens.run({
        access_token: tokens.access_token ?? null,
        refresh_token: tokens.refresh_token ?? null,  // preserved on refresh via COALESCE
        scope: tokens.scope ?? null,
        token_type: tokens.token_type ?? null,
        expiry_date: tokens.expiry_date ?? null,
    });
}
