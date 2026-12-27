# 585 Radio — shared live broadcast

The public site is GitHub Pages. Its configured radio API is
`https://585-radio-api.jonahsanchez83.workers.dev`. Deploy the **existing**
Worker in `workers/flyers`, not the retired payment Worker in `worker`.

## Shared timeline
`GET /api/radio/live` returns a persistent D1-backed schedule with
`live`, `trackId`, `segment`, `segmentKey`, `positionSeconds`,
`serverTime` (epoch ms), `musicStart`, and `trackEnd`. All listeners
join the same track and position. Each track has a 15-second intro slot.
The frontend tries the cached AI DJ clip, then device speech, and uses
the station clock to start music, even if a voice fails. It attempts
autoplay, respecting browser permission; listeners may need to tap Listen.
Manual track selection or skip leaves synchronized playback.

The API inspects a small range of the station's authorized audio in R2 to
derive duration and persists successful metadata in D1. MP3 Xing/VBRI
headers, consistent-bitrate MP3, standard WAV, and FLAC are supported;
unknown/unsupported duration formats remain playable on demand instead
of being put into an unverifiable timeline. MP3 bitrate estimates may
vary slightly, so the player corrects drift and handles early endings.
R2 media supports single byte-range requests. New catalog additions keep
the current segment's position whenever possible; removed tracks are skipped.
When the owner-approved manifest has active paid ads, the shared schedule reserves
a 30-second clearly labeled sponsor slot after at least five completed tracks and
fifteen minutes; slots use device speech. The Worker redeploys whenever the
manifest changes. Expired and unapproved ads are excluded.

## Validate
1. Run `node workers/flyers/tests/radio-live-test.mjs` and
   `node scripts/radio-player-test.mjs`.
2. Apply migration 0010 and deploy the Worker from GitHub Actions.
3. Check the root capabilities include `liveStation: timeline-v1`.
4. Open the live endpoint twice a few seconds apart. During music the
   position should advance; during an intro, musicStart is in the future.
   Verify the track ID resolves to a public catalog row.
5. Join the deployed site from two browsers at different times; verify
   both show the same song and similar positions. Verify transitions and
   pause/skip. Browser-specific audio autoplay and installed speech voice
   policies remain outside the station's control.

No paid services, tokens, keys, or account changes are introduced here.
The existing voice service and quota configuration are retained.
