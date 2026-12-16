# Keep in Touch

A tiny personal friend tracker. Records when you last caught up with each friend, how often you want to, and nudges you when someone is due.

No backend, no build step, no accounts. Data lives in your browser's localStorage. Installable as a home-screen app.

## Run

```sh
npm start          # serves on http://127.0.0.1:8787
npm test           # node --test, pure date/status logic
```

Or host the folder on any static server (GitHub Pages works) and "Add to Home Screen" on your phone.

## How it works

- **Friends tab** groups everyone into Overdue, Coming up (due within 7 days) and On track, sorted by urgency.
- **Log a catch-up** records who, when, how, a rating and a note, and by default restarts that friend's cadence timer.
- **Schedule** pins a reminder to a specific day; logging the catch-up afterwards clears it.
- **Snooze** on the Reminders tab pushes a friend a week.
- **Nudges** fire after your chosen hour, once a day, for anyone overdue or due within 2 days. With browser notifications allowed they arrive as notifications; otherwise as an in-app toast. They only fire while the app is open or running from the home screen. For guaranteed reminders, use Settings → download .ics and import it into your calendar.
- **Backup** export/import as JSON from Settings.

## Files

- `index.html`, `styles.css`, `app.js` – UI and interactions
- `logic.js` – pure date/status logic (tested in `logic.test.js`)
- `store.js` – localStorage persistence and import/export
- `sw.js`, `manifest.webmanifest`, `icon.svg` – PWA bits

Design: "heat strips". Each friend is a full-width strip that fills as their catch-up comes due (lime, then saffron in the last week, vermillion once late). Host Grotesk + JetBrains Mono. Earlier design source: Stitch project "Keep in Touch – friend tracker" (`projects/12846565968191034997`).
