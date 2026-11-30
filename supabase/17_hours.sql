-- Run once in the Supabase SQL editor. Opening hours, holidays, temporary pause and location timestamp.
alter table jm_restaurants add column if not exists hours jsonb;
alter table jm_restaurants add column if not exists auto_hours boolean not null default false;
alter table jm_restaurants add column if not exists closed_dates text[] not null default '{}';
alter table jm_restaurants add column if not exists paused_until timestamptz;
alter table jm_restaurants add column if not exists location_updated_at timestamptz;
notify pgrst, 'reload schema';
