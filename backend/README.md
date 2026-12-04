# Skills Hub Backend

Spring Boot REST API for Skills Hub project and staffing-demand management. The module uses Spring Data JPA with PostgreSQL; schema updates are managed with Hibernate for the initial development phase.

## Install and run locally on Windows

1. Download and run the PostgreSQL installer from the [official PostgreSQL Windows download page](https://www.postgresql.org/download/windows/). Install PostgreSQL Server, pgAdmin, and the Command Line Tools (`psql`).
2. During setup, choose a password for the PostgreSQL database user `postgres`. Save it somewhere secure; it is separate from the Skills Hub demo login password. Keep the default port `5432` unless you have a reason to change it.
3. Open pgAdmin and connect to the server you installed using the `postgres` password. In the Object Explorer, right-click **Databases** → **Create** → **Database…**. Name it `skillshub`, keep `postgres` as the owner, and save.
4. Open a PowerShell terminal and change to this repository's `backend` directory:

   ```powershell
   cd C:\path\to\SE-4385-Group-9\backend
   ```

   Replace the example path with the location where you cloned the repository. Run these three commands in the same PowerShell terminal. Enter the PostgreSQL `postgres` password when prompted; it will not be displayed as you type.

   ```powershell
   $securePassword = Read-Host "PostgreSQL password" -AsSecureString
   $env:DB_PASSWORD = [System.Net.NetworkCredential]::new("", $securePassword).Password
   mvn spring-boot:run
   ```

   Leave this terminal open while using the API. A successful startup includes `Started SkillsHubApplication`. Press **Ctrl+C** in this terminal to stop it. The `DB_PASSWORD` environment variable lasts only for this terminal session; repeat the first two commands in a new terminal before starting the backend again.

5. To use the documented demo accounts and sample records, first stop the backend with **Ctrl+C**, then load the seed file from pgAdmin's Query Tool (open `skillshub_seed.sql` and execute it) or with `psql`:

   ```powershell
   & "C:\Program Files\PostgreSQL\19\bin\psql.exe" -h localhost -p 5432 -U postgres -d skillshub -v ON_ERROR_STOP=1 -f "C:\path\to\SE-4385-Group-9\backend\skillshub_seed.sql"
   ```

   Replace the example repository path if needed. If PostgreSQL was installed in a different folder or version, adjust the `psql.exe` path. The seed script **truncates existing application data** in `skillshub` before inserting the sample dataset. Do not run it if you need to keep existing application data.

   Restart the backend after seeding. Demo accounts use the person ID as the username and the password configured through `AUTH_DEMO_PASSWORD`; see [Authentication](#authentication).

## Configuration

The backend defaults to `jdbc:postgresql://localhost:5432/skillshub`, username `postgres`, and password `postgres`. For a local installation with a different password, the PowerShell steps above set `DB_PASSWORD` for the current terminal. You can also configure `DB_URL`, `DB_USERNAME`, and `DB_PASSWORD` as environment variables to use a different database or credentials.

## Run and test

Run `mvn spring-boot:run` from the `backend` directory after configuring the database connection. Run the test suite with:

```powershell
mvn test
```

The coverage report is written to `target/site/jacoco/index.html` after `mvn test`.

Load test (requires [k6](https://k6.io)), with the backend running:

```powershell
k6 run loadtest/loadtest.js
```

Set `BASE_URL`, `USER_ID`, or `PASSWORD` to target another server, e.g. `k6 run -e BASE_URL=https://<render-service>.onrender.com loadtest/loadtest.js`.

## Skills catalog endpoints

- `GET /api/skills` — list skills. Optional filters, in any combination: `query` (full or partial name, case-insensitive), `type` (`KNOWLEDGE`, `EXPERIENCE`, `TECHNOLOGY`, `OTHER`), `status` (`REQUESTED`, `APPROVED`, `CANCELED`). An unknown `type` or `status` returns 400.
- `GET /api/skills/{id}` — one skill.
- `POST /api/skills` — add a skill (`skillName` 1–50 characters, optional `skillDescription` 10–500 characters, `skillType`). New skills are always `REQUESTED`; a name that already exists (ignoring case) returns 409.
- `PUT /api/skills/{id}` — change a skill's name, description and type. Its status is unchanged.
- `DELETE /api/skills/{id}` — delete a skill. Returns 409 if any person has the skill or any project requires it; deny it instead.
- `PUT /api/skills/{id}/approve` and `PUT /api/skills/{id}/deny` — admin only. Moves a `REQUESTED` skill to `APPROVED` or `CANCELED`; any other status returns 409.
- `GET /api/skills/proficiency-levels` — the five proficiency levels, in order (1 = Beginner … 5 = Expert).
- `PUT /api/skills/proficiency-levels/{id}` — rename a level (`skillProficiencyLevelName`); its id stays the same. Levels can't be added, because Inventory and Projects use the fixed 1–5 scale.

## Skills inventory endpoints

- `GET /api/inventory/persons/{personId}` — list a person's skills.
- `POST /api/inventory/persons/{personId}/skills` — add a skill request (`skillId`, `levelId`).
- `PUT /api/inventory/proficiency` — update proficiency (`personId`, `skillId`, `levelId`); the level must be 1–5 and the request returns to `REQUESTED`.
- `PUT /api/inventory/proficiency/status` — approve or cancel a pending skill request (`personId`, `skillId`, `status`).
- `GET /api/inventory/skills/{skillId}` — list people associated with a skill.
- `POST /api/inventory/assignments` — request a project assignment (`personId`, `projectId`).
- `PUT /api/inventory/assignments/status` — approve or cancel a pending assignment (`personId`, `projectId`, `status`).
- `GET /api/inventory/persons/{personId}/assignments` and `GET /api/inventory/projects/{projectId}/assignments` — list assignments.

Project endpoints are rooted at `/api/projects`.

## Organization endpoints

- `GET /api/organizations/hierarchy` — return the full organization tree as a list of root nodes, each with `organizationId`, `organizationName`, `managerPersonId`, `managerName`, `memberCount`, and nested `children`.
- `GET /api/organizations/{orgId}/hierarchy` — return the tree rooted at one organization; returns `404` if the organization does not exist.
- `GET /api/organizations/{orgId}/members` — list people who are direct members of an organization, sorted by name; returns `404` if the organization does not exist.
- `GET /api/organizations/{orgId}/members?includeSubOrganizations=true` — list members of the organization and of every organization beneath it in the tree.

## Authentication

Every `/api/**` request needs HTTP Basic credentials: the **person id** as the username and the shared password configured with `AUTH_DEMO_PASSWORD`. For local development only, the application has a fallback if this variable is unset; always configure a private value for deployments. Never publish or reuse the local fallback on a public service. `GET /api/auth/me` returns the logged-in user (`personId`, `personName`, `role`, `isAdmin`).

Roles are informational. Anyone logged in can read everything. Admin-only actions (`isAdmin = 1`) return 403 for other users: creating or changing projects and project skills, approving or canceling person skills and project assignments, approving or denying catalog skills, and `/api/dataops/**`.

Demo accounts (after loading the seed):

| Person id | Name | Role |
|---|---|---|
| 987 | Nicole McLean | Business Operations (admin) |
| 988 | Crosby Reeves | Workforce Planner |
| 110 | Mylo Hobbs | Organizational Leader |
| 8 | Brantley Whitney | Resource Manager |
| 1 | Kamryn Villa | Employee |

```bash
curl -u "987:${AUTH_DEMO_PASSWORD}" http://localhost:8080/api/auth/me
```

## Load sample data

The seed file loads the sponsor's sample data (organizations, people, skills, projects). It doesn't create tables, Hibernate creates them from the entities.

1. Start the backend once (`mvn spring-boot:run`) so the tables and the five proficiency levels are created, then stop it.
2. From `backend/`:

```bash
psql -U postgres -d skillshub -v ON_ERROR_STOP=1 -f skillshub_seed.sql
```

Safe to re-run: it clears existing data first (proficiency levels are kept).


## Data operations services

The DataOps service accepts UTF-8 CSV bytes with exactly these headers:
`skillName,skillDescription,skillType`. Descriptions may be empty; skill types are
`KNOWLEDGE`, `EXPERIENCE`, `TECHNOLOGY`, or `OTHER`. Imported catalog skills start
in `REQUESTED` status. Inventory reports are generated as UTF-8 CSV.

Database backup and restore use PostgreSQL 18 `pg_dump` and `pg_restore` executables
to match the production Neon server major version.
Configure their paths with `PG_DUMP_EXECUTABLE` and `PG_RESTORE_EXECUTABLE`; configure
the private temporary working directory with `DATAOPS_BACKUP_DIRECTORY` (default
`./backups`). Backup archives and their SHA-256 checksums are stored in the
`database_backup` table, so they persist with Neon rather than depending on Render's
ephemeral filesystem. The archive table is excluded from dumps so restoring application
data does not remove existing backups or recursively include prior archives. Run the
schema setup script in [`neon/001_backup_archive_storage.sql`](../neon/001_backup_archive_storage.sql)
before deploying this version.

Data operations are exposed at `/api/dataops` and require `ROLE_ADMIN`:

- `POST /api/dataops/validate` — validate an uploaded CSV.
- `POST /api/dataops/import` — import valid skills with `REQUESTED` status.
- `POST /api/dataops/inventory/validate` — validate an inventory CSV upload.
- `POST /api/dataops/inventory/import` — import valid inventory rows atomically.
- `GET /api/dataops/imports/{importId}` — retrieve import history.
- `GET /api/dataops/report?orgId={id}` — download an organization inventory CSV.
- `POST /api/dataops/backups` — create a PostgreSQL backup.
- `POST /api/dataops/backups/{backupId}/restore` — restore a verified backup.

### Skills Inventory CSV import

Upload the CSV as multipart form data in the `file` field. The file must be UTF-8
(an optional UTF-8 BOM is accepted), no larger than 5 MB, and use these exact
headers in this order:

```csv
personId,skillId,skillProficiencyLevelId,status
123,7,2,REQUESTED
```

Each row creates one inventory association. IDs must be positive and refer to an
existing person, an approved catalog skill, and a proficiency level (1–5). `status` must be
`REQUESTED`, `APPROVED`, or `CANCELED`. An `(personId, skillId)` pair may appear
only once in the file and must not already exist in inventory; imports do not
update existing rows. The validation endpoint returns all detected row-level
errors (up to 100). The import endpoint validates the complete file before
writing and persists all rows in one transaction, so an invalid file cannot
leave a partial import.

Validate first, then import:

```powershell
curl.exe -F "file=@inventory.csv" http://localhost:8080/api/dataops/inventory/validate
curl.exe -F "file=@inventory.csv" http://localhost:8080/api/dataops/inventory/import
```
