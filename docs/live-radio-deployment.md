# 585 Radio — shared live broadcast deployment

The public site is GitHub Pages. Its configured radio API is `https://585-radio-api.jonahsanchez83.workers.dev`. **Do not replace `worker/src/index.js`**: that file is a retired payment endpoint, not the live upload/radio Worker.

## Required server contract

Implement `GET /api/radio/live` on the **existing radio API Worker**, alongside `GET /api/talent/tracks`.

Successful response (200, `Cache-Control: no-store`):

```json
{
  "live": true,
  "trackId": "existing-track-id",
  "positionSeconds": 84.2,
  "serverTime": 1798416000000
}
```

- `trackId` must match a playable row ID from `GET /api/talent/tracks`.
- `positionSeconds` is the position in that track at `serverTime`, in seconds.
- `serverTime` is **Unix milliseconds** (not seconds).
- All listeners must get the same track and position for the same instant.
- Maintain the schedule in shared persistent storage (Durable Object, D1, or equivalent), **not Worker instance memory**.
- Store the scheduled track's duration, start time, and stable playlist order. Skip removed tracks; never return a track not in the active public playlist.
- Future DJ intros and sponsor spots must be scheduled as shared timeline segments, not independently generated in each browser.
- If the schedule is not initialized or contains no valid tracks, return `{"live":false}` rather than an invented track.

## Deploy and verify

1. Locate the Cloudflare Worker whose deployed URL is `585-radio-api.jonahsanchez83.workers.dev`. Export/inspect its current source and bindings before modifying it.
2. Implement the contract and test it with two requests a few seconds apart: track ID stays constant during a track and the reported position advances by elapsed seconds.
3. Deploy the API Worker without changing upload, voting, comments, ads, or quota endpoints.
4. Open the GitHub Pages site in two separate browsers. Join 20 seconds apart. Confirm the second listener joins the current song near the first listener's position, not at zero.
5. Verify track boundary transitions, deleted tracks, ads, muted autoplay, browser backgrounding, and the DJ voice fallback.
6. Verify the static site deployment independently; a GitHub commit does not prove the public site updated.

## Voice

The static player now prioritizes higher-quality installed speech voices and applies Web Audio EQ/compression to backend DJ audio. A consistent neural DJ voice requires pre-generated recordings or a voice-generation service; no paid TTS or unverified free compute should be assumed. Generate and cache station IDs, introductions, and approved ad reads before scheduling them into the shared timeline.
