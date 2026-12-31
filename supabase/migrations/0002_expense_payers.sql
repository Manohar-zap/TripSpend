-- =============================================================================
-- TripSpend — Multi-Payer Expense Support (expense_payers)
-- Backwards-compatible with expenses.paid_by_member_id (stores primary payer).
-- =============================================================================

create table if not exists public.expense_payers (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  member_id uuid not null references public.trip_members (id) on delete restrict,
  amount_paid numeric(12, 2) not null check (amount_paid > 0),
  unique (expense_id, member_id)
);

alter table public.expense_payers enable row level security;
create index if not exists idx_expense_payers_expense_id on public.expense_payers (expense_id);
create index if not exists idx_expense_payers_member_id on public.expense_payers (member_id);

grant select, insert, update, delete on public.expense_payers to authenticated;

create policy "Trip members can view expense payers"
  on public.expense_payers for select to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_payers.expense_id
        and private.is_trip_member(e.trip_id)
    )
  );

create policy "Trip editors can insert expense payers"
  on public.expense_payers for insert to authenticated
  with check (
    exists (
      select 1 from public.expenses e
      where e.id = expense_payers.expense_id
        and private.can_edit_trip(e.trip_id)
    )
  );

create policy "Trip editors can update expense payers"
  on public.expense_payers for update to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_payers.expense_id
        and private.can_edit_trip(e.trip_id)
    )
  )
  with check (
    exists (
      select 1 from public.expenses e
      where e.id = expense_payers.expense_id
        and private.can_edit_trip(e.trip_id)
    )
  );

create policy "Trip editors can delete expense payers"
  on public.expense_payers for delete to authenticated
  using (
    exists (
      select 1 from public.expenses e
      where e.id = expense_payers.expense_id
        and private.can_edit_trip(e.trip_id)
    )
  );

-- Backfill existing single-payer expenses into expense_payers
insert into public.expense_payers (expense_id, member_id, amount_paid)
select id, paid_by_member_id, amount
from public.expenses
on conflict (expense_id, member_id) do nothing;

-- Enable Realtime updates
alter publication supabase_realtime add table public.expense_payers;
