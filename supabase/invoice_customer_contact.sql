-- Jalankan di Supabase SQL Editor untuk menyimpan nama dan nomor HP pembeli pada invoice.
alter table public.sales
  add column if not exists customer_phone text;

grant select, insert, update on table public.sales to authenticated;
