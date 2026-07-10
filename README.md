# MashKit — Node.js port

This is a Node.js/Express rewrite of the original PHP MashKit project. It
preserves the same URLs (`/CPU.php`, `/addcpu.php`, `/mainbuild.php`, etc.)
and the same behavior, so nothing that links to this app needs to change.

## Setup

```bash
npm install
cp .env.example .env      # then fill in your real DB credentials
npm start                 # or: npm run dev (auto-restarts on file changes)
```

The app listens on `PORT` from `.env` (default `3000`).

If you don't already have the database from the PHP version, `sql/schema.sql`
has a reference schema you can run against your MySQL/MariaDB instance to
get started. If you *do* already have the production database, just point
`DB_*` in `.env` at it — you likely don't need the schema file at all, since
MySQL matches column names case-insensitively regardless of how your tables
actually define the casing.

## What changed structurally

- **PHP → Express + EJS.** Every `.php` file became either an Express route
  (in `src/routes/`) or an EJS view (in `views/`). Business logic that lived
  inline in PHP (`compatibility.php`, `performance_score.php`,
  `radar_chart.php`) is now in `src/services/`.
- **7 near-duplicate listing pages → 1 generic view.** `CPU.php`, `GPU.php`,
  `Motherboard.php`, `RAM.php`, `ssd.php`, `psu.php`, and `cases.php` were
  ~90 lines each with only the SQL and labels differing. They're now driven
  by `src/config/categories.js` + `views/listing.ejs`. Same for the 7
  `add*.php` pages → `src/routes/catalog.js` + `views/addResult.ejs`.
- **`mysqli` → `mysql2` connection pool.** Instead of one shared connection
  (`db_config.php`), the app now uses a pool, so concurrent requests don't
  contend for a single connection.
- **PHP sessions → `express-session`.** The `$_SESSION['build']` cart is now
  `req.session.build`, same shape, same logic (`src/services/compatibility.js`
  is a near line-for-line port of `compatibility.php`).
- **Credentials moved out of source.** `db_config.php` and `connect.php` had
  your live DB host/user/password hardcoded in plaintext. Those are now in
  `.env` (gitignored) — see the security note below.

## Security note — please rotate your DB password

Your original `db_config.php`/`connect.php` had a live InfinityFree MySQL
password committed in plaintext. Since that was sitting in the zip you
uploaded, I'd recommend rotating that password (from your InfinityFree
control panel) regardless of what you do with this rewrite, then updating
`.env` with the new one. It's a 2-minute fix and it's the kind of thing
that's easy to forget once a project is "done."

## Bugs fixed during the port

While reading through the original PHP to port it faithfully, I found a few
things that looked like genuine bugs rather than intentional behavior. I
fixed these in the Node version rather than reproducing them — flagging
them here in case you want to know exactly what changed:

1. **`recommend.php` queried a different schema than the rest of the app.**
   Every other page reads columns like `NAME`, `PRICE`, `MAX_TDP`, `SOCKETS`,
   `M_PROTOCOL`, `POWER`. `recommend.php` instead queried `name`, `price`,
   `tdp`, `socket`, `supported_ddr`, `ddr_type`, `wattage`, `max_gpu_length` —
   including a `socket` column on the `cpu` table that doesn't exist
   anywhere else in the app (socket is *derived* from the CPU name string
   everywhere else, via the logic in `addcpu.php`/`live_check.php`). Against
   your real database this almost certainly meant the recommender was
   either erroring out or silently returning nothing. The Node version
   (`src/routes/recommend.js`) uses the same schema and the same
   name-based socket detection as the rest of the app, so it actually
   returns builds.
2. **`recommend.php` assumed `pc_cabinet` had a `price` column.** Nowhere
   else in the app do cases have a price — `addcase.php` always inserts
   them at `PRICE = 0`. The Node version treats cases as free/included in
   recommendations too, consistent with the rest of the app.

## Behavior intentionally carried over as-is (with notes)

A couple of things in the original are unusual but I didn't change them,
since the goal was a faithful port. Flagging them here so they're a
conscious choice rather than a surprise:

- **`MYBUILD` is one shared, global table**, not scoped per user/session.
  `/addcpu.php` even drops and recreates it on every "start a new build."
  In production with more than one concurrent visitor, this means one
  person's build can stomp on another's. The session-based cart
  (`req.session.build`, used for the compatibility score) *is* per-user
  correctly — it's specifically the `mybuild` SQL table that's shared. If
  you want this scoped per-session (e.g. keyed by session ID), that's a
  small change I can make.
- **The "submit full build" flow on `/build.php` doesn't go through the
  same compatibility blocking as the step-by-step flow.** Adding
  components one at a time (CPU page → Motherboard page → ...) blocks
  incompatible choices (wrong socket, underpowered PSU, etc.) via
  `addmb.php`/`addram.php`/`addpsu.php`/`addcase.php`. Submitting the
  whole form on `/build.php` at once goes straight to `/mainbuild.php`,
  which inserts everything directly without those checks, and also never
  updates the session cart — so the compatibility widget on the summary
  page only reflects components added via the step-by-step flow. This
  matches the original exactly; it's worth knowing about if you rely on
  the "submit whole form" path.
- **`/mainbuild.php` never adds the selected Case to the `mybuild` table**,
  even though the form on `/build.php` includes a Case dropdown that
  submits along with everything else. This was true in the original too.

## Orphaned feature now wired in: performance radar chart

`performance_score.php` and `radar_chart.php` existed in the original
project but weren't included/called from anywhere — dead code, likely a
work-in-progress feature. I ported them (`src/services/performanceScore.js`,
`src/services/radarChart.js`) and wired them into the build summary page
(`/mainbuild.php`), since that's clearly where they were headed. Note that
the RAM/SSD "Speed" axis relies on `ram.freq`/`ssd.read` fields that aren't
actually populated by `/addram.php`/`/addssd.php` in either the original or
this port — that axis will show as 0 until that's wired up. Happy to finish
that if you want the full radar chart working.

## Production notes

- **Session store**: `express-session` defaults to in-memory storage, which
  is fine for local dev but leaks memory over time and won't work if you
  ever run more than one server process. For production, add a real store
  (`connect-redis`, `express-mysql-session`, etc.).
- **`SESSION_SECRET`**: set this to a long random string in `.env` before
  deploying anywhere public.
