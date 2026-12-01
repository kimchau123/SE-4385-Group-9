ALTER TABLE IF EXISTS public.database_backup
    ADD COLUMN IF NOT EXISTS archive_data bytea;
