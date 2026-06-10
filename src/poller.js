import { config } from './config.js';
import { getGmail } from './gmail.js';
import { listFilters, isProcessed, markProcessed } from './db.js';
import { sendMailNotification } from './discord.js';

// Build a Gmail search query from a filter.
function buildQuery(filter) {
    const parts = [];
    const senders = (filter.senders || '')
        .split(',').map((s) => s.trim()).filter(Boolean);

    for (const sender of senders) parts.push(`from:${sender}`);
    if (filter.domain) parts.push(`from:${filter.domain.trim()}`);

    if (parts.length === 0) return null;
    // newer_than:2d keeps the list small; processed_emails handles dedupe.
    return `(${parts.join(' OR ')}) newer_than:2d`;
}

// Read a header value by name.
function header(headers, name) {
    return headers.find((h) => h.name === name)?.value || '';
}

// Mark existing mails as processed so activation does not spam old mail.
export async function seedProcessedForFilter(filter) {
    const gmail = getGmail();
    if (!gmail) return;
    const query = buildQuery(filter);
    if (!query) return;

    const list = await gmail.users.messages.list({ userId: 'me', q: query, maxResults: 50 });
    for (const { id } of list.data.messages || []) {
        if (!isProcessed(id)) markProcessed(id, filter.id);
    }
}

// Run a single poll pass over all active filters.
export async function pollOnce() {
    const gmail = getGmail();
    if (!gmail) return; // not connected to Gmail yet

    const activeFilters = listFilters().filter((f) => f.active && f.discord_channel_id);

    for (const filter of activeFilters) {
        const query = buildQuery(filter);
        if (!query) continue;

        const list = await gmail.users.messages.list({ userId: 'me', q: query, maxResults: 20 });
        const messages = list.data.messages || [];

        for (const { id } of messages) {
            if (isProcessed(id)) continue;

            const message = await gmail.users.messages.get({
                userId: 'me',
                id,
                format: 'metadata',
                metadataHeaders: ['From', 'Subject', 'Date'],
            });

            const headers = message.data.payload?.headers || [];
            const link = `https://mail.google.com/mail/u/0/#all/${id}`;

            await sendMailNotification(filter.discord_channel_id, {
                subject: header(headers, 'Subject'),
                from: header(headers, 'From'),
                date: header(headers, 'Date'),
                link,
                ping: filter.discord_ping,
            });

            markProcessed(id, filter.id);
            console.log(`[poller] reported: ${id} -> #${filter.discord_channel_name}`);
        }
    }
}

// Start the poll loop.
export function startPoller() {
    const run = async () => {
        try {
            await pollOnce();
        } catch (err) {
            console.error('[poller] error:', err.message);
        }
    };
    run(); // run once immediately
    setInterval(run, config.pollIntervalMs);
}
