import { Router } from 'express';
import {
    listFilters, getFilter, createFilter,
    setFilterActive, setFilterChannelId, getTokens,
} from '../db.js';
import { ensureChannel, listCategories, listMentionables } from '../discord.js';
import { seedProcessedForFilter } from '../poller.js';

const router = Router();

// Dashboard
router.get('/', async (req, res) => {
    let categories = [];
    let mentionables = { roles: [], users: [], membersAvailable: false };
    try {
        categories = await listCategories();
    } catch (err) {
        console.warn('[admin] Could not load categories:', err.message);
    }
    try {
        mentionables = await listMentionables();
    } catch (err) {
        console.warn('[admin] Could not load ping targets:', err.message);
    }
    res.render('dashboard', {
        filters: listFilters(),
        gmailConnected: !!getTokens(),
        categories,
        mentionables,
    });
});

// Create a filter.
router.post('/filters', (req, res) => {
    const { name, domain, senders, discord_channel_name, discord_category_id, discord_ping } = req.body;
    if (!name || !discord_channel_name) return res.redirect('/');
    createFilter({ name, domain, senders, discord_channel_name, discord_category_id, discord_ping });
    res.redirect('/');
});

// Toggle a filter active/inactive.
router.post('/filters/:id/toggle', async (req, res) => {
    const filter = getFilter(req.params.id);
    if (!filter) return res.redirect('/');

    const newActive = filter.active ? 0 : 1;

    if (newActive) {
        try {
            // Create the channel if none is linked yet.
            let channelId = filter.discord_channel_id;
            if (!channelId) {
                channelId = await ensureChannel(filter.discord_channel_name, filter.discord_category_id);
                setFilterChannelId(filter.id, channelId);
            }
            // Mark existing mails as processed so we do not backfill-spam.
            await seedProcessedForFilter({ ...filter, discord_channel_id: channelId });
        } catch (err) {
            console.error('[admin] Activation failed:', err.message);
            return res.status(500).send('Discord error: ' + err.message);
        }
    }

    setFilterActive(filter.id, newActive);
    res.redirect('/');
});

export default router;
