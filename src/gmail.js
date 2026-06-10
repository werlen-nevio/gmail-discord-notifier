import { google } from 'googleapis';
import { config } from './config.js';
import { getTokens, saveTokens } from './db.js';

// OAuth client
function createOAuthClient() {
    return new google.auth.OAuth2(
        config.google.clientId,
        config.google.clientSecret,
        config.google.redirectUri
    );
}

export function getAuthUrl() {
    return createOAuthClient().generateAuthUrl({
        access_type: 'offline',   // request a refresh_token
        prompt: 'consent',        // force a refresh_token even on re-auth
        scope: config.google.scopes,
    });
}

export async function exchangeCode(code) {
    const oauth = createOAuthClient();
    const { tokens } = await oauth.getToken(code);
    saveTokens(tokens);
    return tokens;
}

// Authenticated client
function getAuthedClient() {
    const tokens = getTokens();
    if (!tokens) return null;
    const oauth = createOAuthClient();
    oauth.setCredentials(tokens);
    // Persist refreshed tokens (refresh_token is often absent here -> COALESCE in db.js).
    oauth.on('tokens', (fresh) => saveTokens({ ...tokens, ...fresh }));
    return oauth;
}

export function getGmail() {
    const auth = getAuthedClient();
    if (!auth) return null;
    return google.gmail({ version: 'v1', auth });
}
