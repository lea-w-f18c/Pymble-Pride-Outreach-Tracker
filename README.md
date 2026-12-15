# Pymble Pride Outreach Tracker

Outreach hours and activities tracker for Pymble Pride (FRC 6510) and Pymble Bees (FTC 23636).
One Cloudflare Worker serves the app (`web/`, Preact + Vite) and its API (`src/`, TypeScript + Hono), backed by a D1 database.

Do not enter real student names or hours until the school's IT or privacy team has approved where they are stored.

## Layout

| Path                           | What it is                                                                                |
| ------------------------------ | ----------------------------------------------------------------------------------------- |
| `web/`                         | The app: `views/` (one per screen), `components/` (shared UI), `state/`, `lib/`           |
| `web/components/`              | Shared pieces every screen reuses: form fields, team checklist, duration picker, tables   |
| `web/lib/client.ts`            | Every API call the app makes, typed from `src/shared/types.ts`                            |
| `web/styles/app.css`           | The stylesheet (light, dark and device themes)                                            |
| `vite.config.ts`, `index.html` | Build: Vite builds the app and the Worker together                                        |
| `src/index.ts`                 | The API Worker entry point; mounts the route modules under `/api`                         |
| `src/routes/`                  | Thin HTTP handlers: parse the request, call a service, return JSON                        |
| `src/services/`                | Business rules (sign-in and lock-out, hour claims and review, activities, geocoding)      |
| `src/db/`                      | All SQL, one module per area; the only code that touches D1                               |
| `src/shared/`                  | Constants, Zod request schemas and response types, also imported by the frontend          |
| `src/middleware/`, `src/lib/`  | Auth and CORS middleware; crypto, CSV and validation helpers                              |
| `migrations/`                  | D1 schema, applied in order. Add `0002_*.sql` etc. for changes; never edit an applied one |
| `wrangler.toml`                | Worker, D1 (and future R2) config                                                         |
| `test/`                        | Vitest tests, run inside the Workers runtime against a throwaway local D1 database        |
| `.github/workflows/ci.yml`     | Typecheck, lint, formatting and tests on every pull request                               |
| `.github/workflows/deploy.yml` | Runs the CI checks, then deploys, on every push to `main`                                 |

## One-time setup (owner's Cloudflare account)

1. The D1 database `outreach-tracker` already exists (its id is in `wrangler.toml`). To start over in a new account:
   `npx wrangler d1 create outreach-tracker`, then paste the new `database_id` into `wrangler.toml`.
2. Create an API token (Cloudflare dashboard > My Profile > API Tokens > Create Token) with account permissions
   **Workers Scripts: Edit** and **D1: Edit** (add **Workers R2 Storage: Edit** when R2 is enabled).
3. In GitHub > Settings > Environments, create `production` and add:
   - Variable `CLOUDFLARE_ACCOUNT_ID` (Cloudflare dashboard > Workers & Pages, right-hand side)
   - Secrets `CLOUDFLARE_API_TOKEN`, `MENTOR_CODE` (the password for the very first sign-in, see below) and `LOCATIONIQ_MAP_KEY`
4. Push to `main` (or run the workflow manually). The app is at `https://pymble-pride-outreach-tracker.wijesuriyaleahara.workers.dev`.

The workflow applies new migrations, deploys, and sets the Worker secrets from the GitHub secrets, so changing a secret
means editing it in GitHub and re-running the workflow.

### First sign-in

No accounts exist at first. Sign in with username `admin` and the `MENTOR_CODE` secret as the password: that
creates the first **super admin** (a mentor). Then open **Accounts**, make real accounts, and change the
super admin password under **My account** (the `MENTOR_CODE` secret does nothing once a super admin exists).

## Local development

    npm install
    npm run db:local        # create the local D1 database
    npm run dev             # app + API with hot reload, http://localhost:5173

Put the first-sign-in password in `.dev.vars` (git-ignored): `MENTOR_CODE=...`. Sign in as `admin` with it.

`npm run build` makes the deployable output in `dist/`; `npm run preview` serves it locally.

Before pushing, run everything CI runs:

    npm run check           # typecheck + lint + format check + tests
    npm run format          # auto-format

## Notes

- **Everything is behind the sign-in.** Every API route except `POST /api/login` and `POST /api/logout`
  needs a valid session (`requireSignIn` in `src/middleware/auth.ts`, applied to the whole API, so a new
  route is closed by default). The app shows only the sign-in page until someone signs in. The only things
  served without a sign-in are the app's own files (page, scripts, styles, logo), which contain no data.
  Everyone has their own username and password (PBKDF2-SHA256 hashes in the `users` table). A student account
  is tied to one member and can use only the hour-claim routes (`/api/public/*`) and its own password
  (`/api/account/*`); every other route refuses it, including ones added later. A student logs hours only
  as themselves; impact and mentor accounts choose the member.
- **Roles and admins.** Role (student, impact, mentor) says what someone can do with the data. Separately an
  account can be an **admin** (manages accounts) or a **super admin** (also manages the admins). Admins can
  make, reset and remove accounts that are not admins. Only a super admin can make or remove admins. Nobody
  can change a super admin, including other super admins; super admins are only created by the first sign-in.
  Changes to role or admin level apply straight away to people already signed in.
- Place lookup uses `LOCATIONIQ_KEY`, or `LOCATIONIQ_MAP_KEY` if that is the only one set. A team that was not
  found is looked up again each time its place is saved.
- Hours are stored as minutes. Hours for a student on several teams count for each team, but once overall.
- Removing a student also deletes their hours.
- Evidence files are stored in D1 as base64 (about 1.4 MB limit each). R2 is stubbed in `wrangler.toml` for later.
- Five wrong passwords in ten minutes locks sign-in from that address for ten minutes, and ten wrong tries on
  one username locks that username, wherever the tries come from.
- There are no emails yet, so a forgotten password is reset by an admin (Accounts > Reset password).
- Mentors can download CSVs from `/api/export/<name>.csv`. Statistics are available as SQL views (`v_team_stats`, `v_hours_by_month`, ...).
- LocationIQ (map and place lookup): free plan needs a visible "Search by LocationIQ.com" link; treat the map key as public.
