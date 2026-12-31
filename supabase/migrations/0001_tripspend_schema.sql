-- =============================================================================
-- TripSpend — Production PostgreSQL + Supabase Schema
-- Covers: Users, Trips, Trip Members, Expenses, Expense Participants,
--         Settlements, Invitations, Notifications, Activity Logs, Storage
-- Follows Supabase RLS & Postgres Best Practices (no auth.role(), no user_metadata,
-- private helper schema, FK indexes, CHECK constraints, security_invoker views).
-- =============================================================================

-- Extensions
create extension if not exists "pgcrypto";

-- Private schema for RLS helper functions (not exposed via Data API)
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------
-- ENUMS
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.trip_status as enum ('active', 'completed', 'archived');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.member_role as enum ('admin', 'member', 'viewer');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.expense_category as enum (
    'accommodation',
    'food',
    'transportation',
    'fuel',
    'shopping',
    'activities',
    'tickets',
    'groceries',
    'other'
  );
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.split_method as enum ('equal', 'custom', 'percentage', 'shares');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.settlement_status as enum ('pending', 'completed');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.invitation_status as enum ('pending', 'accepted', 'revoked', 'expired');
exception when duplicate_object then null; end $$;

-- -----------------------------------------------------------------------------
-- 1. PROFILES (extends auth.users)
-- -----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  full_name text not null,
  avatar_url text,
  default_currency text not null default 'INR' check (char_length(default_currency) = 3),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- -----------------------------------------------------------------------------
-- 2. TRIPS
-- -----------------------------------------------------------------------------
create table if not exists public.trips (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 120),
  destination text not null check (char_length(trim(destination)) between 1 and 160),
  description text default '',
  start_date date not null,
  end_date date not null,
  budget numeric(12, 2) not null default 0 check (budget >= 0),
  currency text not null default 'INR' check (char_length(currency) = 3),
  cover_image_url text,
  status public.trip_status not null default 'active',
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trips_date_order check (end_date >= start_date)
);

alter table public.trips enable row level security;
create index if not exists idx_trips_created_by on public.trips (created_by);
create index if not exists idx_trips_status on public.trips (status);

-- -----------------------------------------------------------------------------
-- 3. TRIP MEMBERS
-- -----------------------------------------------------------------------------
create table if not exists public.trip_members (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete set null,
  display_name text not null check (char_length(trim(display_name)) between 1 and 80),
  email text,
  avatar_url text,
  avatar_color text not null default '#44C47D',
  role public.member_role not null default 'member',
  joined_at timestamptz not null default now(),
  unique (trip_id, user_id)
);

alter table public.trip_members enable row level security;
create index if not exists idx_trip_members_trip_id on public.trip_members (trip_id);
create index if not exists idx_trip_members_user_id on public.trip_members (user_id);

-- -----------------------------------------------------------------------------
-- Private RLS helper functions (avoid recursion on trip_members)
-- -----------------------------------------------------------------------------
create or replace function private.is_trip_member(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.trip_members tm
    where tm.trip_id = p_trip_id
      and tm.user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.trips t
    where t.id = p_trip_id
      and t.created_by = (select auth.uid())
  );
$$;

create or replace function private.is_trip_admin(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.trip_members tm
    where tm.trip_id = p_trip_id
      and tm.user_id = (select auth.uid())
      and tm.role = 'admin'
  )
  or exists (
    select 1
    from public.trips t
    where t.id = p_trip_id
      and t.created_by = (select auth.uid())
  );
$$;

create or replace function private.can_edit_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.trip_members tm
    where tm.trip_id = p_trip_id
      and tm.user_id = (select auth.uid())
      and tm.role in ('admin', 'member')
  )
  or exists (
    select 1
    from public.trips t
    where t.id = p_trip_id
      and t.created_by = (select auth.uid())
  );
$$;

revoke all on function private.is_trip_member(uuid) from public, anon;
revoke all on function private.is_trip_admin(uuid) from public, anon;
revoke all on function private.can_edit_trip(uuid) from public, anon;
grant execute on function private.is_trip_member(uuid) to authenticated;
grant execute on function private.is_trip_admin(uuid) to authenticated;
grant execute on function private.can_edit_trip(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. EXPENSES
-- -----------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 140),
  description text default '',
  amount numeric(12, 2) not null check (amount > 0),
  category public.expense_category not null default 'other',
  paid_by_member_id uuid not null references public.trip_members (id) on delete restrict,
  split_method public.split_method not null default 'equal',
  expense_date date not null default current_date,
  notes text default '',
  receipt_url text,
  created_by uuid not null references public.profiles (id) on delete restrict,
  idempotency_key text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.expenses enable row level security;
create index if not exists idx_expenses_trip_date on public.expenses (trip_id, expense_date desc);
create index if not exists idx_expenses_category on public.expenses (trip_id, category);
create index if not exists idx_expenses_paid_by on public.expenses (paid_by_member_id);
create index if not exists idx_expenses_created_by on public.expenses (created_by);

-- -----------------------------------------------------------------------------
-- 5. EXPENSE PARTICIPANTS
-- -----------------------------------------------------------------------------
create table if not exists public.expense_participants (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  member_id uuid not null references public.trip_members (id) on delete restrict,
  share_amount numeric(12, 2) not null check (share_amount >= 0),
  share_percentage numeric(6, 2) check (share_percentage is null or (share_percentage >= 0 and share_percentage <= 100)),
  share_weight numeric(8, 2) check (share_weight is null or share_weight >= 0),
  unique (expense_id, member_id)
);

alter table public.expense_participants enable row level security;
create index if not exists idx_expense_participants_expense_id on public.expense_participants (expense_id);
create index if not exists idx_expense_participants_member_id on public.expense_participants (member_id);

-- -----------------------------------------------------------------------------
-- 6. SETTLEMENTS
-- -----------------------------------------------------------------------------
create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  from_member_id uuid not null references public.trip_members (id) on delete restrict,
  to_member_id uuid not null references public.trip_members (id) on delete restrict,
  amount numeric(12, 2) not null check (amount > 0),
  payment_date date not null default current_date,
  notes text default '',
  status public.settlement_status not null default 'completed',
  idempotency_key text not null unique,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint settlements_distinct_members check (from_member_id <> to_member_id)
);

alter table public.settlements enable row level security;
create index if not exists idx_settlements_trip_date on public.settlements (trip_id, payment_date desc);
create index if not exists idx_settlements_from_member on public.settlements (from_member_id);
create index if not exists idx_settlements_to_member on public.settlements (to_member_id);
create index if not exists idx_settlements_created_by on public.settlements (created_by);

-- -----------------------------------------------------------------------------
-- 7. INVITATIONS
-- -----------------------------------------------------------------------------
create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  invite_code text not null unique default encode(gen_random_bytes(8), 'hex'),
  invited_email text,
  role public.member_role not null default 'member',
  status public.invitation_status not null default 'pending',
  created_by uuid not null references public.profiles (id) on delete restrict,
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);

alter table public.invitations enable row level security;
create index if not exists idx_invitations_trip_id on public.invitations (trip_id);
create index if not exists idx_invitations_code on public.invitations (invite_code);

-- -----------------------------------------------------------------------------
-- 8. NOTIFICATIONS
-- -----------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  trip_id uuid references public.trips (id) on delete cascade,
  title text not null,
  body text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.notifications enable row level security;
create index if not exists idx_notifications_user_unread on public.notifications (user_id, is_read, created_at desc);

-- -----------------------------------------------------------------------------
-- 9. ACTIVITY LOGS
-- -----------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  actor_name text not null,
  actor_id uuid references public.profiles (id) on delete set null,
  action_type text not null,
  summary text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.activity_logs enable row level security;
create index if not exists idx_activity_logs_trip_created on public.activity_logs (trip_id, created_at desc);

-- -----------------------------------------------------------------------------
-- UPDATED_AT TRIGGER
-- -----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_trips_updated_at on public.trips;
create trigger trg_trips_updated_at before update on public.trips
  for each row execute function public.handle_updated_at();

drop trigger if exists trg_expenses_updated_at on public.expenses;
create trigger trg_expenses_updated_at before update on public.expenses
  for each row execute function public.handle_updated_at();

-- Auto-create profile row when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- EXPLICIT GRANTS FOR DATA API
-- -----------------------------------------------------------------------------
grant select, insert, update, delete on
  public.profiles,
  public.trips,
  public.trip_members,
  public.expenses,
  public.expense_participants,
  public.settlements,
  public.invitations,
  public.notifications,
  public.activity_logs
to authenticated;

-- -----------------------------------------------------------------------------
-- ROW LEVEL SECURITY POLICIES
-- -----------------------------------------------------------------------------

-- profiles
create policy "Users can view own profile and fellow trip members"
  on public.profiles for select
  to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.trip_members tm1
      join public.trip_members tm2 on tm1.trip_id = tm2.trip_id
      where tm1.user_id = (select auth.uid())
        and tm2.user_id = profiles.id
    )
  );

create policy "Users can insert own profile"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy "Users can update own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- trips
create policy "Trip members can view trips"
  on public.trips for select
  to authenticated
  using (private.is_trip_member(id));

create policy "Authenticated users can create own trips"
  on public.trips for insert
  to authenticated
  with check (created_by = (select auth.uid()));

create policy "Trip admins can update trips"
  on public.trips for update
  to authenticated
  using (private.is_trip_admin(id))
  with check (private.is_trip_admin(id));

create policy "Trip admins can delete trips"
  on public.trips for delete
  to authenticated
  using (private.is_trip_admin(id));

-- trip_members
create policy "Trip members can view member list"
  on public.trip_members for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Trip admins can add members"
  on public.trip_members for insert
  to authenticated
  with check (private.is_trip_admin(trip_id));

create policy "Trip admins can update members"
  on public.trip_members for update
  to authenticated
  using (private.is_trip_admin(trip_id))
  with check (private.is_trip_admin(trip_id));

create policy "Trip admins can remove members"
  on public.trip_members for delete
  to authenticated
  using (private.is_trip_admin(trip_id));

-- expenses
create policy "Trip members can view expenses"
  on public.expenses for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Trip editors can create expenses"
  on public.expenses for insert
  to authenticated
  with check (private.can_edit_trip(trip_id) and created_by = (select auth.uid()));

create policy "Expense creator or admin can update expenses"
  on public.expenses for update
  to authenticated
  using (
    private.is_trip_admin(trip_id)
    or (private.can_edit_trip(trip_id) and created_by = (select auth.uid()))
  )
  with check (private.can_edit_trip(trip_id));

create policy "Expense creator or admin can delete expenses"
  on public.expenses for delete
  to authenticated
  using (
    private.is_trip_admin(trip_id)
    or (private.can_edit_trip(trip_id) and created_by = (select auth.uid()))
  );

-- expense_participants
create policy "Trip members can view expense participants"
  on public.expense_participants for select
  to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_participants.expense_id
        and private.is_trip_member(e.trip_id)
    )
  );

create policy "Trip editors can insert expense participants"
  on public.expense_participants for insert
  to authenticated
  with check (
    exists (
      select 1 from public.expenses e
      where e.id = expense_participants.expense_id
        and private.can_edit_trip(e.trip_id)
    )
  );

create policy "Trip editors can update expense participants"
  on public.expense_participants for update
  to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_participants.expense_id
        and private.can_edit_trip(e.trip_id)
    )
  )
  with check (
    exists (
      select 1 from public.expenses e
      where e.id = expense_participants.expense_id
        and private.can_edit_trip(e.trip_id)
    )
  );

create policy "Trip editors can delete expense participants"
  on public.expense_participants for delete
  to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_participants.expense_id
        and private.can_edit_trip(e.trip_id)
    )
  );

-- settlements
create policy "Trip members can view settlements"
  on public.settlements for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Trip editors can create settlements"
  on public.settlements for insert
  to authenticated
  with check (private.can_edit_trip(trip_id) and created_by = (select auth.uid()));

create policy "Trip admins or creator can update settlements"
  on public.settlements for update
  to authenticated
  using (private.is_trip_admin(trip_id) or created_by = (select auth.uid()))
  with check (private.can_edit_trip(trip_id));

create policy "Trip admins or creator can delete settlements"
  on public.settlements for delete
  to authenticated
  using (private.is_trip_admin(trip_id) or created_by = (select auth.uid()));

-- invitations
create policy "Trip members can view invitations"
  on public.invitations for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Trip admins can create invitations"
  on public.invitations for insert
  to authenticated
  with check (private.is_trip_admin(trip_id) and created_by = (select auth.uid()));

create policy "Trip admins can update invitations"
  on public.invitations for update
  to authenticated
  using (private.is_trip_admin(trip_id))
  with check (private.is_trip_admin(trip_id));

create policy "Trip admins can delete invitations"
  on public.invitations for delete
  to authenticated
  using (private.is_trip_admin(trip_id));

-- notifications
create policy "Users can view own notifications"
  on public.notifications for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can update own notifications"
  on public.notifications for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can insert notifications for fellow trip members"
  on public.notifications for insert
  to authenticated
  with check (trip_id is not null and private.is_trip_member(trip_id));

-- activity_logs
create policy "Trip members can view activity logs"
  on public.activity_logs for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Trip editors can insert activity logs"
  on public.activity_logs for insert
  to authenticated
  with check (private.can_edit_trip(trip_id));

-- -----------------------------------------------------------------------------
-- SECURITY INVOKER SUMMARY VIEW
-- -----------------------------------------------------------------------------
create or replace view public.trip_expense_totals
with (security_invoker = true) as
select
  t.id as trip_id,
  t.name,
  t.budget,
  coalesce(sum(e.amount), 0) as total_spent,
  greatest(t.budget - coalesce(sum(e.amount), 0), 0) as remaining_budget,
  count(e.id) as expense_count
from public.trips t
left join public.expenses e on e.trip_id = t.id
group by t.id, t.name, t.budget;

-- -----------------------------------------------------------------------------
-- STORAGE BUCKETS (receipts & trip-covers)
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('trip-covers', 'trip-covers', true)
on conflict (id) do nothing;

-- Storage RLS for receipts (folder path: <trip_id>/<filename>)
create policy "Trip members can view receipts"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'receipts'
    and private.is_trip_member((storage.foldername(name))[1]::uuid)
  );

create policy "Trip editors can upload receipts"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'receipts'
    and private.can_edit_trip((storage.foldername(name))[1]::uuid)
  );

create policy "Trip editors can update receipts"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'receipts'
    and private.can_edit_trip((storage.foldername(name))[1]::uuid)
  )
  with check (
    bucket_id = 'receipts'
    and private.can_edit_trip((storage.foldername(name))[1]::uuid)
  );

create policy "Trip editors can delete receipts"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'receipts'
    and private.can_edit_trip((storage.foldername(name))[1]::uuid)
  );

-- Storage RLS for trip covers (public read, admin write/update/delete)
create policy "Anyone can view trip covers"
  on storage.objects for select
  to public
  using (bucket_id = 'trip-covers');

create policy "Trip admins can upload covers"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'trip-covers'
    and private.is_trip_admin((storage.foldername(name))[1]::uuid)
  );

create policy "Trip admins can update covers"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'trip-covers'
    and private.is_trip_admin((storage.foldername(name))[1]::uuid)
  )
  with check (
    bucket_id = 'trip-covers'
    and private.is_trip_admin((storage.foldername(name))[1]::uuid)
  );

-- -----------------------------------------------------------------------------
-- SECURE INVITE JOIN RPC
-- -----------------------------------------------------------------------------
create or replace function public.join_trip_by_invite_code(
  p_code text,
  p_display_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_invite public.invitations%rowtype;
  v_profile public.profiles%rowtype;
  v_name text;
  v_inserted_id uuid;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;

  select * into v_invite
  from public.invitations
  where upper(invite_code) = upper(trim(p_code))
    and status = 'pending'
    and expires_at > now()
  limit 1;

  if not found then
    raise exception 'Invalid or expired invite code';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  v_name := coalesce(nullif(trim(p_display_name), ''), v_profile.full_name, 'Traveler');

  insert into public.trip_members (trip_id, user_id, display_name, email, avatar_url, role)
  values (v_invite.trip_id, v_uid, v_name, v_profile.email, v_profile.avatar_url, v_invite.role)
  on conflict (trip_id, user_id) do nothing
  returning id into v_inserted_id;

  if v_inserted_id is not null then
    insert into public.activity_logs (trip_id, actor_name, actor_id, action_type, summary)
    values (
      v_invite.trip_id,
      v_name,
      v_uid,
      'member_joined',
      format('%s joined via invite code %s', v_name, v_invite.invite_code)
    );
  end if;

  return v_invite.trip_id;
end;
$$;

revoke all on function public.join_trip_by_invite_code(text, text) from public, anon;
grant execute on function public.join_trip_by_invite_code(text, text) to authenticated;

-- -----------------------------------------------------------------------------
-- REALTIME PUBLICATION
-- -----------------------------------------------------------------------------
alter publication supabase_realtime add table
  public.trips,
  public.trip_members,
  public.expenses,
  public.expense_participants,
  public.settlements,
  public.notifications,
  public.activity_logs;
