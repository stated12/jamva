-- Run once in the Supabase SQL editor. Merchant bank details and the payout ledger (manual now, RazorpayX-ready).
alter table jm_restaurants add column if not exists bank_holder text;
alter table jm_restaurants add column if not exists bank_account text;
alter table jm_restaurants add column if not exists bank_ifsc text;
alter table jm_restaurants add column if not exists upi_id text;
alter table jm_restaurants add column if not exists bank_verified boolean not null default false;

create table if not exists jm_merchant_ledger (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references jm_restaurants(id) on delete cascade,
  kind text not null check (kind in ('payout','adjustment')),
  amount_paise int not null check (amount_paise <> 0),          -- payout: positive amount sent. adjustment: + owed to store, - deducted
  status text not null default 'paid' check (status in ('pending','paid','failed')),
  method text not null default 'manual' check (method in ('manual','razorpayx')),
  utr text, note text,
  idempotency_key text not null unique,                          -- stops a duplicate payout for the same store and day
  created_by uuid, created_at timestamptz not null default now(), paid_at timestamptz
);
create index if not exists jm_merchant_ledger_idx on jm_merchant_ledger(restaurant_id, created_at desc);
alter table jm_merchant_ledger enable row level security;      -- no policies: only the server (service role) can read or write
notify pgrst, 'reload schema';
