# Downtown World maintenance

The Pages workflow refreshes public observations hourly on a best-effort GitHub Actions schedule. The browser runs fictional residents locally along mapped pedestrian routes. Residents have stable appearances and varied pauses and gestures; they are never based on public safety records or private account photos. Street view opens a close view of a resident. Pause motion and the operating system's reduced-motion preference are supported.

## Sources and limitations

- Weather comes from the latest KROC airport METAR via NOAA Aviation Weather Center. Observations older than three hours are not used to change pavement.
- Rochester Street Beat supplies construction notice categories. They are informational and do not establish exact lane closures or live traffic.
- RPD counts are citywide, preliminary, and delayed seven days. No individual reports, addresses, or live police locations are published. If the city service fails, the UI shows the data as unavailable or stale.
- An optional free 511NY developer key can be stored as the repository Actions secret `NY511_API_KEY` after obtaining access under 511NY's terms. Without it, the UI links to 511NY and does not invent incidents. This key is never included in the published files.
- Photo facades use attributed, licensed adaptations. See `downtown-photos/credits.html`. Review licensing, camera angle, mapping and attribution before adding new photos. Do not use images of identifiable people as residents.

Run `npm ci && npm test && npm run build` in `world/` after changing source. Commit the rebuilt `downtown-world.js` with the source. The scheduled workflow refreshes data and publishes the existing site; GitHub may delay scheduled runs. The separate maintenance task reviews changes every six hours using existing authorized access, with no new credentials or paid services.
