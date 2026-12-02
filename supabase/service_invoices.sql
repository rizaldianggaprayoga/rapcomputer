-- Jalankan di Supabase SQL Editor untuk menghubungkan tiket service dengan invoice.
alter table public.sales
  add column if not exists service_ticket_id uuid references public.service_tickets(id) on delete set null;

create unique index if not exists sales_service_ticket_id_unique
  on public.sales(service_ticket_id)
  where service_ticket_id is not null;

alter table public.sales
  add column if not exists receipt_printed_at timestamptz;

alter table public.service_tickets
  add column if not exists invoice_printed_at timestamptz;

grant select, insert, update, delete on table public.sales to authenticated;
grant select, insert, update, delete on table public.sale_items to authenticated;
grant select, insert, update, delete on table public.service_tickets to authenticated;

alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.service_tickets enable row level security;

drop policy if exists "authenticated staff can manage sales" on public.sales;
create policy "authenticated staff can manage sales" on public.sales
for all to authenticated using (true) with check (true);

drop policy if exists "authenticated staff can manage sale items" on public.sale_items;
create policy "authenticated staff can manage sale items" on public.sale_items
for all to authenticated using (true) with check (true);

drop policy if exists "authenticated staff can manage service tickets" on public.service_tickets;
create policy "authenticated staff can manage service tickets" on public.service_tickets
for all to authenticated using (true) with check (true);
