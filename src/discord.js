import { Client, GatewayIntentBits, ChannelType, Events } from 'discord.js';
import { config } from './config.js';

let client;
// True once the privileged GuildMembers intent connects successfully.
// Controls whether the ping dropdown can offer individual users (with avatar).
export let membersIntentEnabled = false;

function buildClient(withMembers) {
    const intents = [GatewayIntentBits.Guilds];
    if (withMembers) intents.push(GatewayIntentBits.GuildMembers);
    const c = new Client({ intents });
    c.once(Events.ClientReady, (bot) => {
        console.log(`[discord] logged in as ${bot.user.tag}`);
    });
    return c;
}

// Start the bot, falling back automatically without the member intent.
export async function startDiscord() {
    if (!config.discord.botToken) {
        console.warn('[discord] No bot token set — Discord disabled.');
        return;
    }

    // Try the privileged GuildMembers intent first (needed for user pings with avatar).
    try {
        client = buildClient(true);
        await client.login(config.discord.botToken);
        membersIntentEnabled = true;
    } catch (err) {
        if (/disallowed intents/i.test(err.message)) {
            console.warn('[discord] GuildMembers intent not enabled — user pings disabled, roles only. ' +
                'Enable "Server Members Intent" in the Developer Portal.');
            client?.destroy?.();
            client = buildClient(false);
            await client.login(config.discord.botToken);
            membersIntentEnabled = false;
        } else {
            throw err;
        }
    }

    // Wait for ClientReady (login() resolves before the gateway handshake completes).
    if (!client.isReady()) {
        await new Promise((resolve) => client.once(Events.ClientReady, () => resolve()));
    }
}

// Find or create a text channel, optionally placing it under a category.
export async function ensureChannel(channelName, categoryId = null) {
    if (!config.discord.botToken) throw new Error('Discord not configured');

    const guild = await client.guilds.fetch(config.discord.guildId);
    const normalized = channelName
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/^-+|-+$/g, '');

    const channels = await guild.channels.fetch();
    const existing = channels.find(
        (channel) => channel && channel.type === ChannelType.GuildText && channel.name === normalized
    );
    if (existing) {
        // If a category is requested and the channel is not there yet, move it.
        if (categoryId && existing.parentId !== categoryId) {
            await existing.setParent(categoryId, { lockPermissions: false }).catch((err) =>
                console.warn(`[discord] Moving into category failed: ${err.message}`)
            );
        }
        return existing.id;
    }

    const created = await guild.channels.create({
        name: normalized,
        type: ChannelType.GuildText,
        parent: categoryId || undefined,
    });
    console.log(`[discord] channel created: #${created.name} (${created.id})`);
    return created.id;
}

// List categories for the dashboard dropdown.
export async function listCategories() {
    if (!config.discord.botToken) return [];

    const guild = await client.guilds.fetch(config.discord.guildId);
    const channels = await guild.channels.fetch();
    return channels
        .filter((channel) => channel && channel.type === ChannelType.GuildCategory)
        .map((channel) => ({ id: channel.id, name: channel.name }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

// List ping targets (roles and users) for the ping dropdown.
// Returns { roles, users }. `mention` is the string stored in discord_ping
// (<@&ID> for roles, <@ID> for users). Cached for 60s to avoid Discord rate limits.
let mentionablesCache = null;
let mentionablesCachedAt = 0;
const MENTIONABLES_TTL_MS = 60_000;

export async function listMentionables() {
    if (!config.discord.botToken) return { roles: [], users: [], membersAvailable: false };

    const age = Date.now() - mentionablesCachedAt;
    if (mentionablesCache && age < MENTIONABLES_TTL_MS) return mentionablesCache;

    const guild = await client.guilds.fetch(config.discord.guildId);

    // Roles (always available with the Guilds intent).
    const allRoles = await guild.roles.fetch();
    const roles = allRoles
        .filter((role) => role && role.name !== '@everyone' && !role.managed)
        .map((role) => ({ id: role.id, name: role.name, mention: `<@&${role.id}>` }))
        .sort((a, b) => a.name.localeCompare(b.name));

    // Users (only with the GuildMembers intent).
    let users = [];
    if (membersIntentEnabled) {
        try {
            const members = await guild.members.fetch();
            users = members
                .filter((member) => !member.user.bot)
                .map((member) => ({
                    id: member.id,
                    name: member.displayName,
                    tag: member.user.tag,
                    avatar: member.user.displayAvatarURL({ size: 32, extension: 'png' }),
                    mention: `<@${member.id}>`,
                }))
                .sort((a, b) => a.name.localeCompare(b.name));
        } catch (err) {
            console.warn(`[discord] Fetching member list failed: ${err.message}`);
        }
    }

    mentionablesCache = { roles, users, membersAvailable: membersIntentEnabled };
    mentionablesCachedAt = Date.now();
    return mentionablesCache;
}

// Send a mail notification embed to a channel.
export async function sendMailNotification(channelId, { subject, from, date, link, ping }) {
    const channel = await client.channels.fetch(channelId);
    if (!channel) throw new Error(`Channel ${channelId} not found`);

    const embed = {
        title: subject || '(no subject)',
        url: link,
        color: 0x4285f4,
        fields: [
            { name: 'From', value: from || 'unknown' },
            { name: 'Date', value: date || 'unknown' },
        ],
        footer: { text: 'Gmail -> Discord' },
        timestamp: new Date().toISOString(),
    };

    await channel.send({ content: ping || undefined, embeds: [embed] });
}
