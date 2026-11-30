-- Run once in the Supabase SQL editor. Adds artisan / handmade-goods sellers and verified pharmacies (reusing the store tables).
alter table jm_restaurants drop constraint if exists jm_restaurants_kind_check;
alter table jm_restaurants add constraint jm_restaurants_kind_check check (kind in ('restaurant','cloud_kitchen','cafe_bakery','street_vendor','kirana','artisan','pharmacy'));
alter table jm_restaurants add column if not exists drug_licence_no text;
alter table jm_restaurants add column if not exists drug_licence_doc text;
alter table jm_restaurants add column if not exists pharmacist_name text;
alter table jm_restaurants add column if not exists pharmacist_reg_no text;
alter table jm_restaurants add column if not exists pharmacist_council text;
alter table jm_restaurants add column if not exists pharmacist_doc text;
alter table jm_restaurants add column if not exists licence_verified boolean not null default false;
alter table jm_restaurants add column if not exists pharmacist_verified boolean not null default false;
alter table jm_menu_items add column if not exists generic_name text;
alter table jm_menu_items add column if not exists composition text;
alter table jm_menu_items add column if not exists strength text;
alter table jm_menu_items add column if not exists dosage_form text;
alter table jm_menu_items add column if not exists rx_required boolean not null default false;
-- Private bucket for licences and certificates: never public, read only through short-lived signed links created for admins.
insert into storage.buckets (id, name, public) values ('jm-private', 'jm-private', false) on conflict (id) do update set public = false;
notify pgrst, 'reload schema';
