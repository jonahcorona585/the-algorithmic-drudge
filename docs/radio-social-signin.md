# 585 Radio social sign-in

The Worker supports Google, Facebook and Apple authorization-code sign-in. The public sign-up and account screens enable each provider once its Worker secrets are present. Existing accounts can link a provider from the account dialog. Do not put secrets in source files or send them in chat.

## Callback URLs

Register these exact HTTPS redirect URLs with the respective providers.

- Google: https://585-radio-api.jonahsanchez83.workers.dev/auth/google/callback
- Facebook: https://585-radio-api.jonahsanchez83.workers.dev/auth/facebook/callback
- Apple: https://585-radio-api.jonahsanchez83.workers.dev/auth/apple/callback

## Provider configuration

- Google: Create a Web application OAuth client in https://console.cloud.google.com/apis/credentials . Add the Google callback as an authorized redirect URI. Set Worker secrets GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. Configure the OAuth consent screen and publish it when ready for public users.
- Facebook: Create a Meta app at https://developers.facebook.com/apps/ and configure Facebook Login with the exact Facebook callback under valid OAuth redirect URIs. Set FACEBOOK_CLIENT_ID (App ID) and FACEBOOK_CLIENT_SECRET (App Secret). Configure app mode and any required review for public access.
- Apple: In https://developer.apple.com/account/resources/identifiers/list create a Services ID associated with a primary App ID enabled for Sign in with Apple. Configure the Worker host as a domain and the Apple callback as a return URL. Create a Sign in with Apple key in https://developer.apple.com/account/resources/authkeys/list . Set APPLE_CLIENT_ID (Services ID), APPLE_TEAM_ID, APPLE_KEY_ID and APPLE_PRIVATE_KEY (the complete .p8 key). Apple web sign-in requires the relevant Apple developer enrollment and configuration.

## Install secrets

In the Cloudflare dashboard open Workers & Pages, select 585-radio-api, then Settings, Variables and Secrets. Add each value as a secret. Keep the Apple private key server-side. The Worker name and deployment configuration are in workers/flyers/wrangler.toml. Deploy changes to the Worker as prompted by Cloudflare. Never paste credentials into a public file.

Check https://585-radio-api.jonahsanchez83.workers.dev/auth/providers for the enabled provider names. Each provider appears only when all its required values exist. Test sign-up and repeat sign-in in a private browser window. Linking an existing account must be done while signed in.
