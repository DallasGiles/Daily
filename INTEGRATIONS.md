# Daymark 3 — integration setup

The existing WHOOP Worker and your WHOOP authorization are unchanged. The new app works without any additional credentials; enter items manually or import local data first. The integration Worker is optional and must be deployed separately.

## Local imports (no extra accounts or server)

Use the Planner, or Health → Training / Nutrition. Paste JSON or choose a file. Dates are local YYYY-MM-DD. Stable IDs prevent duplicate imports. Do not commit personal exports to the public GitHub repository.

Calendar example (today's or tomorrow's events):
```json
[{"id":"event-1","title":"Work","date":"2026-12-01","start":"08:00","end":"17:00"}]
```
Use empty start/end for all-day events. In Apple Shortcuts, Find Calendar Events (date range today through tomorrow), repeat each result, build a Dictionary with id, title, date, start, end. Format Date as yyyy-MM-dd and HH:mm. Use a stable ID (event identifier if available, otherwise a consistent combination of date/time/title), collect dictionaries into a list, use Get Text from Input, Copy to Clipboard or Save File, then import in Planner. For multiple calendars, select the calendars in Shortcuts. No native iOS Calendar API is exposed to a web app.

Strava: request your account archive from https://www.strava.com/athlete/delete_your_account (download request, do not delete account); unzip and select activities.csv. Daymark expects Strava archive distance in kilometers (or the second distance column in meters), moving time in seconds, average watts if available. Spot-check a ride after import; export versions may differ. Or import this explicit normalized format:
```json
[{"id":"ride-1","name":"Morning ride","date":"2026-12-01","miles":20.5,"minutes":75,"watts":185}]
```

Nutrition example:
```json
[{"date":"2026-12-01","calories":2100,"protein":130,"carbs":250,"fat":65,"water":1800,"weight":170}]
```
Calories in kcal, macros in grams, water in mL, weight in lb. Missing measurements should be omitted, not set to zero. Apple Shortcuts: Find Health Samples for each nutrition type, filter Start Date within one local calendar day, convert quantities to the stated units, sum the relevant quantities (use latest for weight), build a Dictionary with the exact field names above. Use Get Text from Input, Copy to Clipboard or Save File, then import in Nutrition. Repeat for yesterday if desired. This is a file/paste bridge, not automatic HealthKit access; Shortcuts requires Health permissions. Be careful not to double count overlapping sources.

## Optional automatic Google Calendar and Strava

1. Create a NEW Cloudflare Worker e.g. daily-integrations, not daily-whoop. Paste the code from integrations-worker.js in the repository. Deploy.
2. Create a separate D1 database e.g. daymark-integrations; bind it to the new Worker as DB. Tables are created automatically.
3. Create a fresh private 32+ character random secret INTEGRATION_KEY using Apple Passwords. Add it as a Worker secret. Add WORKER_ORIGIN as the exact HTTPS Worker origin, no trailing slash. Do not send secrets in chat or commit them.
4. Google: https://console.cloud.google.com/ — create/select a project, enable Google Calendar API, configure OAuth consent and create a Web application OAuth client. Add the exact callback URL https://YOUR-WORKER.workers.dev/google/callback to Authorized redirect URIs. Add yourself as a test user if required. Store GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET as Worker secrets. Calendar scope is read-only; only the primary calendar is synced (today through 14 days ahead). External apps in Testing can have refresh tokens expire after seven days; Google may require publishing/review for ongoing access. Do not set the project public without understanding the consent requirements.
5. Strava: https://www.strava.com/settings/api — create a single-athlete app; Authorization Callback Domain is YOUR-WORKER.workers.dev (hostname only). Store STRAVA_CLIENT_ID and STRAVA_CLIENT_SECRET. Callback URL is https://YOUR-WORKER.workers.dev/strava/callback. Use activity:read_all for private rides. Developer terms require handling deauthorization; the Worker implements /strava/webhook for athlete deauth. Configure STRAVA_VERIFY_TOKEN (a unique private random value), create a webhook subscription using Strava's official instructions https://developers.strava.com/docs/webhooks/ and set STRAVA_SUBSCRIPTION_ID to the returned ID. Subscription creation requires an authenticated POST to Strava using your client ID and secret; use a trusted local tool, not a public web request service. This needs configuration and testing before relying on automatic Strava syncing. Do not share other athletes' information. Only your own rides are displayed.
6. Redeploy Worker. In Daymark Planner or Training, enter its URL and private INTEGRATION_KEY. Save, tap Authorize, grant access and return. Tap Sync now to refresh. Google also syncs once per day on app open after successful authorization. Strava is refreshed on demand to avoid polling. Do not reuse your WHOOP access key. The same new Worker can serve both providers.
7. Disconnect from the app to revoke provider access. Also review the connected-app controls in Google/Strava. Disconnect removes imported provider records from the current device (including matching Strava CSV records). Manual entries remain. Backups and other devices are not automatically erased. Exports may also contain these copies.

Automatic provider sync is opt-in and uses cached device data between visits. No AI service is called; training guidance uses WHOOP and weather rather than sending Strava data elsewhere. Google and Strava access has not been end-to-end tested in your accounts. No live credentials are included in this repository.

## Automatic Apple Health
See [APPLE_HEALTH.md](APPLE_HEALTH.md) for the opt-in Shortcut upload integration.
