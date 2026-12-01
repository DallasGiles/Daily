# Daymark
A no-dependency, local-first routine tracker. No account, no server, no analytics.

## Install from iPhone
1. Extract the ZIP in Files.
2. In Safari, sign into GitHub and create a new public repository named `daymark` (initialize with a README).
3. Open the repository, choose Add file > Upload files (request Desktop Website if needed). Select index.html, manifest.webmanifest, sw.js, icon-192.png, and icon-512.png from the extracted folder; commit to main.
4. In Settings > Pages, select Deploy from a branch, main, /(root), Save. When GitHub displays the live URL, open it in Safari.
5. Share > Add to Home Screen; enable Open as Web App if offered. Open it from the home screen and visit once online to cache its files.

Only the generic app code is public; your data stays on your device. Browser storage is not guaranteed permanent. Back up via Routine > Export backup. Photos count toward the browser storage quota. History reflects completed days from the time you start using the app. Routine changes affect today's checklist and future days, not past snapshots. Retinol is scheduled Mondays and Thursdays by default. Adjust or remove if needed.

Local development: `python3 -m http.server 8000` in the folder and visit http://localhost:8000. Opening the HTML directly can preview the app but does not provide full PWA installation or reliable storage.
