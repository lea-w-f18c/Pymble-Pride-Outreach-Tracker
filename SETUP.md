# Setting up the Pymble Pride Outreach Tracker database (Cloudflare D1)

Do not put real student names or hours in until your school's IT or privacy team has approved where they are stored.
Test with made-up names first.

You need a free Cloudflare account. There are two ways to set up; the dashboard way needs no command line.

## Way 1: Cloudflare dashboard (no command line)

1. **Create the database.** Dashboard > Storage & databases > D1 SQL database > Create. Name it `outreach-tracker`
   (pick Oceania as the location hint if it is offered).
2. **Add the tables.** Open the database, open its **Console** tab, paste the whole of `schema.sql`, and run it.
   If the console refuses the whole file, paste it in two or three pieces, in order.
3. **Create the API.** Workers & Pages > Create > Create Worker. Name it `pymble-outreach-api`, click Deploy, then **Edit code**,
   delete the sample code, paste the whole of `src/index.js`, and Deploy.
4. **Connect the database.** In the Worker: Settings > Bindings > Add > D1 database. Variable name must be exactly `DB`. Pick `outreach-tracker`.
5. **Add settings.** In the Worker: Settings > Variables and Secrets:
   - Secret `IMPACT_CODE` = the code for the Impact team
   - Secret `MENTOR_CODE` = the mentor code (different, and not a single common word)
   - Text `ALLOWED_ORIGIN` = `https://lea-w-f18c.github.io` (your GitHub Pages address, no trailing slash)
   - Optional, for the map: secret `LOCATIONIQ_KEY`, text `LOCATIONIQ_MAP_KEY`, text `LOCATIONIQ_REGION` (`us1` or `eu1`)
6. **Check it works.** Open `https://<your-worker>.workers.dev/api/public/teams` in a browser. You should see your two teams as text.

## Way 2: command line (wrangler)

    npm install -g wrangler
    wrangler login
    wrangler d1 create outreach-tracker          # copy the database_id into wrangler.toml
    wrangler d1 execute outreach-tracker --remote --file=schema.sql
    wrangler secret put IMPACT_CODE
    wrangler secret put MENTOR_CODE
    wrangler deploy

## Connect the app to the database

1. Upload the new `index.html` to your GitHub repository (replace the old one) and open your GitHub Pages site.
2. The first time, it asks for your Worker address (it ends in `.workers.dev`). Paste it and click Connect.
   You can change it later under **Server settings** in the sidebar.
3. Students use the app without signing in. Choose **Impact team or mentor sign in** and enter the codes you set in Cloudflare.

## LocationIQ (map and place look-up)

Sign up free at locationiq.com. The free plan gives two access tokens: use one as `LOCATIONIQ_KEY` (kept secret inside the Worker,
used to turn a place name into map coordinates) and the other as `LOCATIONIQ_MAP_KEY` (sent to the browser to draw map tiles).
The free plan cannot restrict a key to your website, so treat the map key as public and replace it if it is ever abused.
The free plan requires a visible "Search by LocationIQ.com" link on the page.

## Getting statistics out

Everything is in separate tables, and these views are ready for questions (approved activities and approved hours only):

| View | What it gives you |
| --- | --- |
| `v_team_stats` | hours, activities and people reached per team (the ranking) |
| `v_hours_by_student` | hours and activities per student |
| `v_hours_by_month` | hours and activities per month |
| `v_hours_by_type` | hours and activities per activity type |
| `v_activity_summary` | one row per activity with its totals |

Try it in the D1 console: `SELECT * FROM v_team_stats ORDER BY hours DESC;`

Mentors can also download CSV files, which open in Excel or Google Sheets, from the API at `/api/export/<name>.csv`
(`activities`, `hour_entries`, `students`, `teams`, `months`, `types`). Those need a mentor sign-in, so the app will offer them as buttons.

## Things to know

- Hours are stored as minutes. A student who picks several teams has the same hours counted for each of those teams, but only once overall.
- Removing a student also deletes their hours (so a person can be fully erased).
- Files (evidence) are stored in the database, so each is limited to about 1.4 MB. The app will shrink photos automatically.
- To change a code, edit its secret in Cloudflare. Codes live only in Cloudflare, never in the app's code.
- Five wrong codes in ten minutes locks sign-in from that address for ten minutes.
