-- Jalankan di Supabase SQL Editor untuk mengaktifkan laporan dan transaksi kasir.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.sales to authenticated;
grant select, insert, update, delete on table public.sale_items to authenticated;

alter table public.sales enable row level security;
alter table public.sale_items enable row level security;

drop policy if exists "authenticated staff can manage sales" on public.sales;
create policy "authenticated staff can manage sales"
on public.sales for all to authenticated
using (true)
with check (true);

drop policy if exists "authenticated staff can manage sale items" on public.sale_items;
create policy "authenticated staff can manage sale items"
on public.sale_items for all to authenticated
using (true)
with check (true);
