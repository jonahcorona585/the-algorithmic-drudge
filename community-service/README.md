# 585 Radio community service

This is the first implementation of The Platform and anonymous per-track comments. The existing station player and advertising system are unchanged.

## Setup

1. Create a Cloudflare D1 database for community data. Apply `community-service/schema.sql` to it.
2. Deploy `community-service/worker.js` as a separate Cloudflare Worker. Bind the database as `COMMUNITY_DB`. Set a long random secret `COMMUNITY_SALT` and optionally a separate secret `MODERATION_TOKEN`. Keep secrets in Cloudflare.
3. Test the worker's /health endpoint. Set the public worker URL in `radio-community-config.js`. The frontend will then connect to the service.
4. Add any additional site origin to the worker's allowlist if needed. Do not use a wildcard for authenticated endpoints.

## Limitations

The initial community feed and track comments use optional nicknames. Social login, follows, artist profiles, moderation dashboard and the synchronized on-air request queue still require integration. The worker records distinct IP-based requests and qualifies them in FIFO order, but does not yet change the station's broadcast schedule. Shared networks may count as one listener. A future station integration must acknowledge playback and reset requests atomically. The moderation endpoint is private and requires the separate bearer secret.

The worker stores salted IP digests for rate limiting and request deduplication. Review retention and privacy policies before enabling public posting. Add automated moderation and abuse reporting before a large public launch. No paid services are configured.

The social feed supports native sharing or copying a link. OAuth requires provider app registrations and secrets. Instagram consumer login availability needs verification.
