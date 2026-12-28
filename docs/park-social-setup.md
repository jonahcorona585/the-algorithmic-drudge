# MLK Park social avatars

The park supports opt-in public photo avatars for listeners signed in with Google, Facebook or X. Each avatar uses the provider's photo as its head and walks a shared 30-second route. Nearby avatars gesture. Visitors can leave the park, remove their stored photo, or sign out.

## Cloudflare Pages setup

The live site is https://585radio.pages.dev/. Pages Functions must be deployed from the repository root with the `functions/` directory. Use `bash build-pages.sh` for the static output directory `_site`. Bind the existing D1 community database as `COMMUNITY_DB` and configure `COMMUNITY_SALT` as a secret. Apply `community-service/schema.sql` to that database. The park creates its two additional tables on first use.

Configure at least one provider's client ID and secret in the Pages production environment. Keep secrets in Cloudflare.

| Provider | Environment variables | Redirect URL |
| --- | --- | --- |
| Google | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | https://585radio.pages.dev/api/community/auth/google/callback |
| Facebook | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` | https://585radio.pages.dev/api/community/auth/facebook/callback |
| X | `X_CLIENT_ID`, `X_CLIENT_SECRET` | https://585radio.pages.dev/api/community/auth/x/callback |

Register the exact callback in the provider's developer console. Provider approval and eligibility rules may apply. Do not paste credentials into the repository or chat.

Verify `/api/community/auth/providers` lists the configured provider. Sign in, explicitly consent to the public photo, and verify the avatar appears in another browser. Verify leaving and removing the photo. GitHub Pages cannot run the Pages Functions; use the Cloudflare Pages origin for this feature.

Run local tests with Node 24: `node community-service/park-test.mjs`, `node community-service/auth-test.mjs`, and `node community-service/test.mjs`. These use mocked providers and SQLite and do not validate live OAuth.
