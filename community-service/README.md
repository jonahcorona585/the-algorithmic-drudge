# 585 Radio community service

The Platform frontend, anonymous track comments, and optional OAuth flows are in the repository. The service requires deployment and configuration before shared posting works.

## Deploy without paid services

1. Create a D1 database in Cloudflare and apply `community-service/schema.sql`.
2. Deploy `community-service/worker.js` with its `auth.mjs` module as a Cloudflare Worker. Bind D1 as `COMMUNITY_DB`. Set a long random secret `COMMUNITY_SALT` and optionally a separate `MODERATION_TOKEN`. Keep all secrets in Cloudflare.
3. Verify the Worker's `/health` endpoint. Set its public URL in `radio-community-config.js`. Verify the site origin is in the worker allowlist.
4. Configure provider apps only when ready. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, `FACEBOOK_CLIENT_ID` and `FACEBOOK_CLIENT_SECRET`, or `X_CLIENT_ID` and `X_CLIENT_SECRET` as Worker secrets. Register the exact callback `https://YOUR-WORKER-HOST/auth/PROVIDER/callback` for each provider (google, facebook, x). Set `PUBLIC_SITE` to the canonical site URL if using GitHub Pages. Provider review and access requirements may apply. Never put secrets in the frontend or chat.
5. Instagram sign-in is not included. Its professional-account APIs do not provide general consumer login. Offer sharing through the device share sheet where supported.

## Current scope

The Platform includes a feed, artist directory, charts, a Cypher information panel, station sharing and an advertisement link. Anonymous comments and posts work once the service is configured. Google, Facebook and X buttons appear only for configured providers. Session tokens are short-lived and stored in browser session storage.

The private moderation endpoint `POST /admin/hide` requires the separate moderation token and a JSON body with kind and id. Build a moderation dashboard and reporting workflow before broad public launch. Existing station chat can prefill the signed-in name, but its separate backend does not authenticate that name yet.

The request qualification tables are prepared, but the station scheduler has not been connected to the FIFO queue. No request button is shown until that integration is ready. IP-based deduplication may group listeners on shared networks.

## Duo show planning

`show-planner.mjs` contains a five-track interval check, RSS readers, original host personas and a script generator using an optional AI binding. The generator is disabled unless `ENABLE_AI_SHOW=true` and an AI binding are configured. Review free usage limits before enabling it. The module still needs integration with the live scheduler, chat, speech synthesis, audio mixing and broadcast caching. Its output is a script, not playable audio. Review source terms and verify sensitive news before airing.

## Tests

Run `node community-service/test.mjs` and `node community-service/auth-test.mjs` with Node 24. Tests use local SQLite and mocked provider responses. They do not verify live Cloudflare or provider credentials.
