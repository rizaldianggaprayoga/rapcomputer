-- Jalankan di Supabase SQL Editor untuk memberi staf login akses katalog produk.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.products to authenticated;

alter table public.products enable row level security;

drop policy if exists "authenticated staff can read products" on public.products;
create policy "authenticated staff can read products"
on public.products for select to authenticated
using (true);

drop policy if exists "authenticated staff can manage products" on public.products;
create policy "authenticated staff can manage products"
on public.products for all to authenticated
using (true)
with check (true);
