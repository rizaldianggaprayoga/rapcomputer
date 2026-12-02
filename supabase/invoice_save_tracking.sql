-- Jalankan di Supabase SQL Editor untuk membedakan invoice tersimpan dari transaksi lama.
alter table public.sales
  add column if not exists invoice_saved_at timestamptz;

grant select, insert, update, delete on table public.sales to authenticated;
