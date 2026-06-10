# Gmail to Discord Notifier

A small self-hosted service that watches a Gmail inbox and forwards matching
mails to Discord channels as rich embeds. Filters are managed through a
password-protected web dashboard. Each filter maps a set of senders (or a whole
domain) to a Discord channel, optionally with a role or user ping.

## Features

- **Filter-based forwarding** — match incoming mail by sender address or by
  domain, then route it to a named Discord channel.
- **Automatic channel management** — channels are created on demand when a
  filter is activated and can be placed under a chosen category.
- **Role and user pings** — pick a role or member from a searchable dropdown;
  user pings (with avatars) require the privileged Server Members intent and the
  bot falls back to roles-only when it is not granted.
- **No backfill spam** — existing mails are marked as processed when a filter is
  activated, so only mail that arrives afterwards is forwarded.
- **Read-only Gmail access** — uses the `gmail.readonly` OAuth scope; the service
  never modifies your mailbox.
- **Web dashboard** — create and toggle filters, see Gmail/Discord connection
  status, all behind a single admin password.

## How it works

1. A background poller queries Gmail at a fixed interval (default 60s) for each
   active filter.
2. New messages are de-duplicated against a local SQLite table, then sent to the
   filter's Discord channel as an embed (subject, sender, date, link).
3. OAuth tokens are stored locally and refreshed automatically.

## Requirements

- Node.js 18 or newer
- A Google Cloud OAuth client (Gmail API enabled)
- A Discord bot added to your server

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

| Variable               | Description                                                        |
| ---------------------- | ------------------------------------------------------------------ |
| `PORT`                 | Port the server listens on (default `3000`).                       |
| `SESSION_SECRET`       | Long random string used to sign session cookies.                   |
| `ADMIN_PASSWORD`       | Password for the dashboard login.                                  |
| `TRUST_PROXY`          | `true` behind nginx/HTTPS, `false` for local `http://localhost`.   |
| `GOOGLE_CLIENT_ID`     | OAuth client ID from the Google Cloud Console.                     |
| `GOOGLE_CLIENT_SECRET` | OAuth client secret.                                               |
| `GOOGLE_REDIRECT_URI`  | Must match the redirect URI registered in Google Cloud.            |
| `DISCORD_BOT_TOKEN`    | Bot token from the Discord Developer Portal.                       |
| `DISCORD_GUILD_ID`     | ID of the Discord server the bot manages.                          |
| `POLL_INTERVAL_MS`     | Poll interval in milliseconds (default `60000`).                   |

### 3. Google OAuth

In the Google Cloud Console:

- Enable the Gmail API.
- Create an OAuth 2.0 client (web application).
- Add your redirect URI (e.g. `https://your-domain/oauth/callback`) — it must
  match `GOOGLE_REDIRECT_URI`.

### 4. Discord bot

In the Discord Developer Portal:

- Create a bot and copy its token into `DISCORD_BOT_TOKEN`.
- Invite the bot to your server with permission to manage channels and send
  messages.
- To enable user pings (with avatars), turn on **Server Members Intent**. Without
  it, the dashboard offers role pings only.

## Running

```bash
# Production
npm start

# Development (auto-restart on change)
npm run dev
```

Open the dashboard at `http://localhost:3000`, log in with `ADMIN_PASSWORD`, then
click **Gmail verbinden** to authorize read-only access. Create a filter and
activate it to start forwarding.

## Deployment

A helper script for an nginx + certbot + systemd setup is included:

```bash
sudo bash deploy-nginx.sh
```

It obtains a TLS certificate, enables the nginx site, and starts the
`gmail-discord-notifier` systemd service. The app binds to `127.0.0.1` and is
expected to sit behind a reverse proxy that terminates TLS. Remember to register
the production redirect URI in the Google Cloud Console.

## Project structure

```
src/
    config.js          Environment configuration
    auth.js            Admin password check and auth middleware
    db.js              SQLite schema, migrations, and queries
    gmail.js           Gmail OAuth client and API access
    discord.js         Discord bot, channels, mentionables, notifications
    poller.js          Background poll loop
    server.js          Express app and routes wiring
    routes/
        admin.js       Dashboard and filter routes
        oauth.js       Google OAuth login/callback
    views/
        dashboard.ejs  Filter management UI
        login.ejs      Admin login page
data/                  SQLite database (created at runtime)
```

## Security notes

- Gmail access is read-only (`gmail.readonly`).
- The dashboard is protected by a single admin password compared in
  constant time.
- Session cookies are `httpOnly`, `sameSite=lax`, and `secure` when behind a
  proxy.
- Keep `.env` and the `data/` directory out of version control.
