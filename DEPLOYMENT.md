# Free demo deployment

This repository can be deployed as a small demo using Cloudflare Pages for the
Vite frontend, Render for the Spring Boot API, and Neon for PostgreSQL. These
free plans have usage and availability limits and are not intended for
production. In particular, Render's free web service sleeps after inactivity,
and Neon suspends idle database compute.

## 1. Create a Neon database

1. Create a Neon project and database.
2. Copy the connection details from the Neon dashboard. Use the pooled host if
   provided and require SSL.
3. Keep the database username and password private. They are entered only in
   Render's environment settings.

The JDBC URL format is:

```text
jdbc:postgresql://<neon-host>/<database-name>?sslmode=require
```

Set the username and password separately as `DB_USERNAME` and `DB_PASSWORD`.

## 2. Deploy the backend to Render

1. Push this repository to GitHub and create a Render Blueprint from the repo.
   Render detects the root `render.yaml` and builds the API from
   `backend/Dockerfile`.
2. When prompted, configure the environment variables:
   - `DB_URL`: JDBC URL from the Neon project, with `sslmode=require`.
   - `DB_USERNAME`: Neon database role.
   - `DB_PASSWORD`: Neon database password.
   - `AUTH_DEMO_PASSWORD`: choose a strong, private demo password. Every user
     currently shares this password; it must not be `demo123`.
   - `CORS_ALLOWED_ORIGINS`: `http://localhost:5173` for initial smoke checks.
3. Wait for the first deployment, then check
   `https://<render-service>.onrender.com/actuator/health`. It should return
   `{"status":"UP"}`.

Render's free service may take around a minute to wake after inactivity. The
backend must be awake for the first request/demo.

### Optional sample data

The app creates/updates its database schema on startup. If you want the
repository's sample people and catalog data, load `backend/skillshub_seed.sql`
into the new Neon database using `psql` and the Neon connection details. **This
script truncates existing application tables first.** Only use it on a new,
disposable demo database, never on a database with data to preserve. Seed IDs
and sample user IDs/passwords are not secrets; set `AUTH_DEMO_PASSWORD` in
Render and use it to sign in.

## 3. Deploy the frontend to Cloudflare Pages

Create a Pages project from the same GitHub repository with:

- Root directory: `frontend`
- Build command: `npm run build`
- Build output directory: `dist`

Add these build environment variables in the Cloudflare Pages project settings:

- `NODE_VERSION`: `22`
- `VITE_USE_MOCK_API`: `false`
- `VITE_API_BASE_URL`: `https://<render-service>.onrender.com` (no trailing slash)

Deploy, then copy the production Pages origin, for example
`https://<project>.pages.dev`.

## 4. Connect CORS and verify

1. In Render, set `CORS_ALLOWED_ORIGINS` to the exact Cloudflare Pages origin,
   for example `https://<project>.pages.dev` (no path and no trailing slash).
   Add any other trusted frontend origin as a comma-separated value. Do not use
   `*` for a public deployment.
2. Save the variable and redeploy/restart the Render service.
3. Open the Pages URL, sign in with a seeded person ID and the
   `AUTH_DEMO_PASSWORD` you configured, and try catalog, inventory, projects,
   and reports.
4. Confirm the browser's network panel shows API calls going to the Render URL,
   not `localhost` or mock data.

The frontend authenticates with HTTP Basic Auth over HTTPS. Do not share the
demo password publicly or use real personal information in a public demo.

## Important free-tier limits

- Render free services can sleep when idle and have limited monthly runtime.
- Neon free databases scale to zero while idle and have limited storage/compute.
- Backup archives are stored in the Neon `database_backup` table, not Render's
  ephemeral filesystem. Run [`neon/001_backup_archive_storage.sql`](neon/001_backup_archive_storage.sql)
  in the Neon SQL Editor before deploying the updated backend. The Docker image
  includes PostgreSQL 17 `pg_dump` and `pg_restore`; Render's local filesystem is
  used only for temporary files while creating or restoring an archive.
- Neon database storage limits still apply to backup archives. Download or remove
  old backups as needed; the application does not currently enforce a retention limit.
- This setup is a student/demo deployment, not a production availability or
  backup strategy.
