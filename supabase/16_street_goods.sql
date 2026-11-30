-- Run once in the Supabase SQL editor. Adds street-goods sellers (utensils, clothing, toys, accessories...).
alter table jm_restaurants drop constraint if exists jm_restaurants_kind_check;
alter table jm_restaurants add constraint jm_restaurants_kind_check check (kind in ('restaurant','cloud_kitchen','cafe_bakery','street_vendor','kirana','artisan','pharmacy','street_goods'));
notify pgrst, 'reload schema';
