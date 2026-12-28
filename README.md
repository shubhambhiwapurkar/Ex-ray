# Ex-Ray

Your love life, x-rayed. A free, satirical mobile web app: tap (or talk) through your exes, get a diagnosis, a love score, a yearly love rewind, an obscurity score and a 3D story clip to share. 18+. No sign-up, aliases only, data stays on the device.

Live: https://ex-ray.online/ (also https://ex-ray.shubhambhiwapurkar.workers.dev/)

## What's in here

| Path | What it is |
|---|---|
| `public/index.html` | The whole app (single file) |
| `public/privacy.html`, `terms.html`, `refund.html`, `contact.html`, `pricing.html` | Policy and pricing pages |
| `public/og.png`, `public/icon.png` | Link preview image and app icon |
| `wrangler.jsonc` | Cloudflare Workers config (serves `public/` as static files) |

## Deploy

Cloudflare deploys automatically on every push to `main` once the repo is connected
(Workers & Pages → `ex-ray` → Settings → Build → Connect repository).

Manual deploy from a computer: `npx wrangler deploy`

## Settings to fill in

- `public/index.html`: `CFG.cfToken` (Cloudflare Web Analytics token) and `CFG.umamiId` (Umami website ID).
- Policy pages: support email (currently shows "[support email to be added]").

## Domain

`ex-ray.online` (registered at Hostinger, DNS on Cloudflare) serves this same site and redirects `www` to the main domain. Pushing to `main` updates both addresses.
