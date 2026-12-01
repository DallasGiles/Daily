# Apple Health → Daymark
Daymark is a web app, not a native HealthKit app. Use an iPhone Shortcut to send daily aggregate totals. This is opt-in; the Shortcut is not installed automatically.

## Worker setup
1. In Cloudflare select still-moon-5e0e (not the WHOOP Worker). Settings → Variables and Secrets → add a **Secret** named HEALTH_UPLOAD_KEY. Generate a random 32+ character password privately. Do not commit it or paste it into chat. Keep the existing INTEGRATION_KEY and DB binding unchanged.
2. Save/deploy. The GitHub integration should deploy the updated Worker. The root should report version 3.4-health.
3. Upload key allows writes only. Existing integration key allows reads/clear. Totals are stored in D1 for this single-user app, not in GitHub; rows more than 30 days old are pruned during health reads/uploads. Backups in Daymark do not include automatically synced Apple Health totals.

## Build a Shortcut (start with calories)
1. In Shortcuts create a shortcut called Daymark Health Sync.
2. Current Date → Format Date (custom yyyy-MM-dd, local time). Save to variable Day.
3. Find Health Samples → type Dietary Energy/ Dietary Energy Consumed (name may vary); Start Date is today. Allow read permissions. Filter to your nutrition logging source if overlapping data sources exist. Get Details of Health Samples → Value; convert/confirm kcal before summing. Calculate Statistics → Sum. If no samples, omit the value and skip upload if no fields remain. Do not substitute zero for missing data.
4. URL: https://still-moon-5e0e.dallascgiles.workers.dev/health/upload
5. Get Contents of URL → POST → Headers → Authorization: Bearer [your HEALTH_UPLOAD_KEY], Content-Type: application/json. Request Body: JSON. Add date (Text) = Day and calories (Number) = summed kcal. Run manually and grant permissions. Result should be {"ok":true,"date":"YYYY-MM-DD"}. Do not put secret in URL.
6. Optionally add protein, carbs, fat (grams), water (mL), weight (lb; most recent measurement, not sum). The fields are optional; use actual numeric values, omit unknown data. Each upload replaces the day's prior snapshot, so include all selected fields together in each request. Repeated uploads do not add totals. Compare with Apple Health before relying on them. You can run the same shortcut for yesterday by adjusting the sample date and Day together.
7. Open Daymark Settings → Apple Health → Enable Apple Health → Sync now. The home Nutrition card and orbit node appear only after a successful read with data.
8. In Shortcuts Automation → Time of Day (e.g. 7 AM and 8 PM) → Run Immediately → run Daymark Health Sync. Or add Run Shortcut at the end of your nutrition logging shortcut. Test when unlocked; Health permissions and device lock state may prevent a background read. Daymark reads updates when open (at most every 5 minutes), not continuously while closed.

## Stop syncing
Disable/delete the automation or remove the HEALTH_UPLOAD_KEY Worker secret; use Clear stored health totals in Daymark settings to delete D1 and this device's cache. Hide removes the device's cache without deleting D1. Other devices or previous exports may retain data.
