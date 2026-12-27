# Morsel: plan

Phone-first web app (PWA) for logging food and exercise. Own name and design.

## Pieces
- public/  static app, no build step (plain ES modules)
- api/     Vercel functions: chat, data (sync), foods, unlock, transcribe, notify, cron
- lib/     auth, storage (Vercel Blob, local folder in dev), food search, Claude loop
- data/    USDA foods, built by scripts/build-foods.py

## Rules that matter
- Claude picks foods and grams. The server does the calorie math from the database.
- Nothing is logged until you tap "Log it".
- Phone keeps a local copy; Blob holds the synced copy (newest edit wins per record).
- Every API route needs APP_PASSCODE. No passcode configured on Vercel = closed.

## Screens
Today, Calendar, + (snap / scan / search / exercise / weight), Chat, Settings.
