-- Jalankan di Supabase SQL Editor untuk mengaktifkan daftar dan pengelolaan tiket service.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.service_tickets to authenticated;

alter table public.service_tickets enable row level security;

drop policy if exists "authenticated staff can manage service tickets" on public.service_tickets;
create policy "authenticated staff can manage service tickets"
on public.service_tickets for all to authenticated
using (true)
with check (true);
