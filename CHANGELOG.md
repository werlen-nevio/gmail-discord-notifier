# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-06-10

Initial release.

### Added

- Filter-based forwarding of Gmail messages to Discord channels, matched by
  sender address or by domain.
- Background poller that queries Gmail at a configurable interval and
  de-duplicates messages against a local SQLite store.
- Discord notifications rendered as embeds with subject, sender, date, and a
  direct link to the message.
- Automatic Discord channel creation on filter activation, with optional
  placement under a category.
- Role and user ping selection via a searchable dropdown; user pings require the
  privileged Server Members intent, with an automatic fallback to roles only.
- Seeding of existing mail as processed on activation to avoid backfill spam.
- Password-protected web dashboard to create, activate, and deactivate filters
  and to view Gmail/Discord connection status.
- Google OAuth flow using the read-only `gmail.readonly` scope, with automatic
  token refresh and local token storage.
- nginx + certbot + systemd deployment helper script.

[1.0.0]: https://github.com/nevio/gmail-discord-notifier/releases/tag/v1.0.0
