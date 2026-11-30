-- Run once in the Supabase SQL editor. Support centre: tickets and messages (internal notes are never shown to users).
create table if not exists jm_tickets (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('order','payment','refund','delivery','merchant','quality','pharmacy','rewards','advertising','account','other')),
  subject text not null, order_id uuid,
  status text not null default 'open' check (status in ('open','assigned','in_progress','awaiting_response','resolved','closed')),
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  assigned_to uuid, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), resolved_at timestamptz
);
create index if not exists jm_tickets_user_idx on jm_tickets(user_id, created_at desc);
create index if not exists jm_tickets_status_idx on jm_tickets(status, updated_at desc);
create table if not exists jm_ticket_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references jm_tickets(id) on delete cascade,
  author_id uuid not null, author_role text not null check (author_role in ('user','admin')),
  body text not null, internal boolean not null default false, created_at timestamptz not null default now()
);
create index if not exists jm_ticket_messages_idx on jm_ticket_messages(ticket_id, created_at);
alter table jm_tickets enable row level security;
alter table jm_ticket_messages enable row level security;   -- no policies: only the server reads or writes, and it filters internal notes
notify pgrst, 'reload schema';
