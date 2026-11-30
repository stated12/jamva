-- Run once in the Supabase SQL editor. Live tracking access (customer, vendor, admin), COD settlement flag, public media bucket.
-- 1) Who may see the rider's position for an order: the rider, admins, the customer and the store owner, only while the order is in progress.
drop policy if exists jm_loc_view on jm_driver_locations;
create policy jm_loc_view on jm_driver_locations for select to authenticated using (
  jm_is_admin() or driver_id = jm_my_driver() or exists (
    select 1 from jm_orders o where o.id = order_id and (o.customer_id = auth.uid() or jm_owns_restaurant(o.restaurant_id)) and o.status in ('accepted','preparing','ready','picked_up')));
-- 2) Cash-on-delivery orders: the store becomes payable for them once Jamva has received the rider's cash (admin releases them).
alter table jm_orders add column if not exists cod_released_at timestamptz;
-- 3) Public image bucket (logos, covers, product photos). Uploads still go through the server only; nobody can write to it from the browser.
do $$ begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('jm-media', 'jm-media', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
  on conflict (id) do update set public = true, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg','image/png','image/webp','image/avif'];
exception when others then raise notice 'storage bucket step skipped: %', sqlerrm; end $$;
notify pgrst, 'reload schema';
