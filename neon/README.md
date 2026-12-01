# Neon database setup

Before deploying the backend with Neon, open the Neon SQL Editor for the database
used by `DB_URL` and run [`001_backup_archive_storage.sql`](001_backup_archive_storage.sql).
The migration is safe to re-run and adds the archive payload column to the existing
`database_backup` table. Spring Boot's Hibernate schema update also adds the column
when the table already exists.

The backend stores PostgreSQL custom-format backup archives in that table. Backup
creation still needs a temporary file for `pg_dump`, and restore temporarily writes
the selected archive so `pg_restore` can read it; neither operation relies on those
files remaining after the request finishes. Dumps exclude `public.database_backup`,
so backup data remains available across restores and does not grow recursively.

Existing metadata-only backup records do not contain archive bytes and cannot be
restored after this change; create a fresh backup after deploying. Neon storage
limits apply to these archives. Monitor database usage and remove old backup rows
when they are no longer needed. Because archives share the same Neon project and
database as the live data, this is not protection against loss of the Neon project
or account.
