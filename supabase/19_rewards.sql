-- Run once in the Supabase SQL editor. Jamva Rewards: settings, ledger, referral columns, safe redeem function.
create table if not exists jm_reward_settings (
  id int primary key default 1 check (id = 1),
  enabled boolean not null default false,              -- rewards stay OFF until you switch them on in Admin
  points_per_100 int not null default 5,               -- points earned per Rs 100 of item total
  min_order_paise int not null default 10000,          -- minimum item total to earn
  point_value_paise int not null default 10,           -- 1 point = Rs 0.10 when redeemed
  max_redeem_pct int not null default 20,              -- max share of the item total payable with points
  expiry_days int not null default 365,
  first_order_bonus int not null default 50,
  referrer_bonus int not null default 100,
  referee_bonus int not null default 50,
  max_referrals int not null default 20,
  tier_regular int not null default 500, tier_plus int not null default 2000, tier_champion int not null default 5000,
  updated_at timestamptz not null default now()
);
insert into jm_reward_settings(id) values (1) on conflict do nothing;

create table if not exists jm_reward_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('earn','bonus','referral','redeem','reverse_earn','reverse_redeem','expire','adjust')),
  points int not null check (points <> 0),
  order_id uuid, note text, expires_at timestamptz,
  idempotency_key text not null unique,                 -- one reward per order / event, ever
  created_at timestamptz not null default now()
);
create index if not exists jm_reward_ledger_user_idx on jm_reward_ledger(user_id, created_at);
alter table jm_reward_settings enable row level security;
alter table jm_reward_ledger enable row level security;  -- no policies: only the server can read or write

alter table jm_profiles add column if not exists referral_code text unique;
alter table jm_profiles add column if not exists referred_by uuid;
alter table jm_orders add column if not exists reward_points_used int not null default 0;
alter table jm_orders add column if not exists reward_discount_paise int not null default 0;

-- Spend points atomically: locks the user, checks the balance, writes one row. Safe against double taps and two phones.
create or replace function jm_redeem_points(p_user uuid, p_points int, p_key text) returns boolean language plpgsql security definer set search_path = public as $$
declare bal int;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  if exists (select 1 from jm_reward_ledger where idempotency_key = p_key) then return true; end if;
  if p_points <= 0 then return false; end if;
  select coalesce(sum(points), 0) into bal from jm_reward_ledger where user_id = p_user;
  if bal < p_points then return false; end if;
  insert into jm_reward_ledger(user_id, kind, points, note, idempotency_key) values (p_user, 'redeem', -p_points, 'Used at checkout', p_key);
  return true;
end $$;
revoke all on function jm_redeem_points(uuid, int, text) from public, anon, authenticated;
notify pgrst, 'reload schema';
