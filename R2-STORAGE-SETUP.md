# 585 News shared file storage (free Cloudflare R2 tier)

585 News now uses Cloudflare R2 as its shared object store for:
- Event flyer images
- Classifieds attachments
- 585 Talent audio uploads

The website code does not contain storage credentials. Uploads are sent to the Cloudflare Worker, which writes files to a private R2 bucket and serves approved public files through the Worker.

## Free allowance

Cloudflare R2 Standard currently includes 10 GB-month of storage, 1 million Class A operations, 10 million Class B operations, and free egress each month. Usage beyond those limits can be billed. Keep the bucket on **Standard** storage and monitor usage in Cloudflare. The Worker enforces a conservative per-site ceiling of 8 GiB of stored uploads and 700,000 upload/write operations. When either ceiling is reached, new uploads are blocked for 30 days. After the cooldown, uploads are reconsidered; the stored-byte ceiling still applies, so files must be removed before more storage can be used if the bucket remains full. This protects this site's uploads, not usage from other R2 buckets in the same Cloudflare account.

## One-time Cloudflare setup

1. Open https://dash.cloudflare.com/ and select the account for 585 News.
2. Open **R2 Object Storage** and create a bucket named `585-news-uploads`. Keep the storage class Standard.
3. Open **Workers & Pages** and select the Worker named `585-news-flyers` (or create/deploy it from `workers/flyers`).
4. In the Worker settings, add an R2 bucket binding:
   - Variable name: `UPLOADS`
   - Bucket: `585-news-uploads`
5. Keep the D1 binding named `DB` configured as described in `FLYERS-SETUP.md`. The Worker needs both bindings.
6. Deploy the Worker after the R2 binding is saved. Its URL will look like `https://585-news-flyers.<your-account-subdomain>.workers.dev`.
7. Copy that exact Worker URL into:
   - `flyer-config.js`: `window.FLYER_CONFIG.apiBase`
   - `talent-config.js`: `window.TALENT_CONFIG.apiBase`
   Both files are public configuration and should contain only the Worker URL, never secrets.
8. Commit the two config changes to GitHub. Wait for the Pages workflow to succeed.

## Upload limits and supported files

- Event flyer image: PNG, JPG/JPEG or WebP, maximum 1 MB.
- Classifieds attachment: PDF, PNG, JPG/JPEG, WebP, TXT or DOCX, maximum 1 MB.
- 585 Talent audio: common browser audio formats (MP3, M4A/MP4, AAC, WAV, OGG/OGA, Opus, WebM, FLAC and AIFF), maximum 50 MB. Browser/device codec support still determines whether a particular file can play.

Files are assigned random object keys. The original filenames are metadata only. Public file URLs are served through the Worker; the R2 bucket itself does not need to be made public.

## Important status

The application code and R2 binding declaration are committed, but storage is **not live yet** until the bucket is created, the Worker is deployed with its R2 binding, and the Worker URL is entered in both public config files. Talent track metadata and play counts now use the same Worker + D1 backend, so Supabase is no longer required for audio upload or the public playlist. The older Supabase likes/comments feature remains optional and stays hidden unless Supabase is separately configured. Apply D1 migrations `0005_create_talent_tracks.sql` and `0006_create_upload_quota.sql` before testing Talent, flyer-image, or classifieds uploads. The quota is stored in D1 so Worker restarts and redeployments do not reset it. If the quota table is unavailable, uploads fail closed rather than bypassing the limit.

No paid plan or paid API key is required for the R2 free allowance. If usage exceeds the free allowance, Cloudflare may charge for the excess; check the account's billing settings and usage dashboard regularly.
