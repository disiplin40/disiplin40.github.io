# Discipline · 40 Days

A minimalist habit tracker for a 40-day discipline challenge. Built as a static
progressive web app (PWA) — no build step, no dependencies, no backend.

## Features

- **Empty start, 19 optional defaults** — a new user begins with no habits; **Add default habits** in the menu adds the daily worship and personal routine, including scheduled fasting
- **Yes / no marking** — ✓ done · ✕ not done; write partial results (for example "8 of 12") in the notes
- **Flexible start date** — choose Day 1 from the menu, including a future date; changing it keeps existing records
- **Schedules** — a habit runs every day, on chosen weekdays, or on chosen Hijri dates
  (Umm al-Qura calendar adjusted back one day); off-schedule habits are dimmed and do not count that day
- **Calendar and Hijri dates** — the week strip still moves one day at a time; tap the date heading to open a month
  calendar and jump to any day. Both show the Hijri day (Umm al-Qura), with 13–15 Hijri in bold and a dot for the day's done rate
- **Emotion log** — six emotions with emoji, plus "why" and "what could be better" notes per habit
- **Extra tasks** — one-off daily reminders; unfinished ones roll over to today automatically
- **Summary** — done rate, streaks, daily progress, habit consistency and emotion spread,
  filterable by period (7 days / 30 days / this month / all / custom range)
- **6 themes** — Dark, Light, Pink, Pastel, Forest, Ocean
- **Responsive layout** — phones keep a single column; wide screens show the date and tasks beside a two-column habit list
- **Offline-first** — installable to the home screen, works with no connection
- **Progress image** — ten templates in the six theme colors, with a preview before saving
- **Local data** — everything stays in the browser; export JSON, CSV, PDF, or an image; import JSON or CSV

## Usage

Open `index.html` in a browser, or host it (see below) and add it to your home screen.

- The habit list starts empty. Use **Add default habits** in the ☰ menu to add the 19 defaults; it only adds missing ones and never changes existing habits, records or the start date
- Use **Add habit** in the menu to enter a name, optional time, and repeat on every day, selected weekdays, or selected Hijri dates. **Add Additional Task** is for one-time reminders.
- Open **Challenge start date** in the menu, choose your Day 1 and save; before that date, the banner shows when it starts
- Tap the circle to cycle a habit: ✓ → ✕ → blank
- Tap the ▾ button to open emotions and notes
- Use the ‹ › arrows or the week strip to move between days, or tap the date heading to pick from a month calendar
- In the month calendar, tap its heading to choose a month, then tap the year heading for a 12-year period; use the arrows to browse periods
- In **Edit habits**, tap weekday chips and **Hijri dates** to combine both schedules. Pick one or more dates from 1–30. Date 30 is skipped in Hijri months with only 29 days. Existing 13–15 Hijri habits stay active on dates 13, 14, and 15.
- Switch to **Summary** for charts

## Deploy

**Netlify** — drag this folder onto <https://app.netlify.com/drop>

**GitHub Pages** — push this repo, then Settings → Pages → Branch: `main` → `/ (root)`

After changing any file, bump `CACHE` in `sw.js`. Installed copies keep serving the
cached files until that name changes.

## Data

Stored in the browser's `localStorage` on the device you use, under keys that start with
`disiplin40:`. It is not synced across devices. **Export Data** offers a complete JSON backup,
a restorable CSV for Excel/Sheets, a PDF report, and a PNG progress image. **Import Data** accepts
JSON and CSV and asks before replacing current data. CSV exports with a UTF-8 BOM and semicolon
separator for Excel in Indonesia; import also accepts comma-separated CSV. Use ISO dates
(`YYYY-MM-DD`) when edited dates remain ambiguous. PDF is an A4 report in the current theme; PNG is a share card
without private notes or emotions; the last template and color stay on the device and are not part of a backup. **Reset Data** clears everything and leaves an empty habit list.
If the browser refuses to save, a red bar asks you to export a backup.

## Structure

```
index.html            page markup
styles.css            styles and the six themes
app.js                app logic (storage, daily view, tasks, summary, menu)
backup.js             import, export, and the report figures
cards.js              the ten image templates
report.js             the PDF report
picker.js             template and color picker for the image
fonts/                fonts of the image templates and the PDF (SIL OFL 1.1, see fonts/OFL.txt)
manifest.webmanifest  PWA metadata
sw.js                 service worker (offline cache)
icon-192.png          app icon
icon-512.png          app icon
```

## License

MIT — see [LICENSE](LICENSE).
