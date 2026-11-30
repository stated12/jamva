-- Run once in the Supabase SQL editor. Order lifecycle audit (who did each step), rider decline list and rider position for nearby offers.
alter table jm_order_events add column if not exists actor_id uuid;
alter table jm_order_events add column if not exists actor_role text;
alter table jm_orders add column if not exists declined_drivers uuid[] not null default '{}';
alter table jm_drivers add column if not exists last_lat double precision;
alter table jm_drivers add column if not exists last_lng double precision;
alter table jm_drivers add column if not exists last_pos_at timestamptz;
notify pgrst, 'reload schema';
