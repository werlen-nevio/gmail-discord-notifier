import 'dotenv/config';

function required(name) {
    const value = process.env[name];
    if (!value) console.warn(`[config] Missing env variable: ${name}`);
    return value;
}

export const config = {
    port: Number(process.env.PORT) || 3000,
    sessionSecret: process.env.SESSION_SECRET || 'dev-secret-change-me',
    // Behind nginx/HTTPS -> true (secure cookies). Local over http -> TRUST_PROXY=false.
    trustProxy: process.env.TRUST_PROXY !== 'false',
    adminPassword: required('ADMIN_PASSWORD'),
    google: {
        clientId: required('GOOGLE_CLIENT_ID'),
        clientSecret: required('GOOGLE_CLIENT_SECRET'),
        redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/oauth/callback',
        scopes: ['https://www.googleapis.com/auth/gmail.readonly'],
    },
    discord: {
        botToken: required('DISCORD_BOT_TOKEN'),
        guildId: required('DISCORD_GUILD_ID'),
    },
    pollIntervalMs: Number(process.env.POLL_INTERVAL_MS) || 60000,
};
