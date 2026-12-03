-- Jalankan file ini di Supabase SQL Editor sebelum memakai tombol "Kosongkan data".
-- Tiap fungsi berjalan dalam satu transaksi dan hanya bisa dipanggil pengguna terautentikasi.

alter table public.service_tickets add column if not exists invoice_printed_at timestamptz;

create or replace function public.clear_service_data()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer;
begin
  if auth.uid() is null then
    raise exception 'Akses ditolak: login diperlukan.' using errcode = '42501';
  end if;

  delete from public.sales s
  where s.service_ticket_id in (select id from public.service_tickets);

  delete from public.service_tickets where true;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

create or replace function public.clear_invoice_data()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer;
begin
  if auth.uid() is null then
    raise exception 'Akses ditolak: login diperlukan.' using errcode = '42501';
  end if;

  update public.service_tickets set invoice_printed_at = null where true;
  delete from public.sales where true;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

create or replace function public.clear_customer_data()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  changed_sales integer;
  changed_tickets integer;
begin
  if auth.uid() is null then
    raise exception 'Akses ditolak: login diperlukan.' using errcode = '42501';
  end if;

  update public.sales
  set customer_name = 'Pelanggan umum', customer_phone = null
  where customer_name is distinct from 'Pelanggan umum' or customer_phone is not null;
  get diagnostics changed_sales = row_count;

  update public.service_tickets
  set customer_name = 'Pelanggan umum', customer_phone = null
  where customer_name is distinct from 'Pelanggan umum' or customer_phone is not null;
  get diagnostics changed_tickets = row_count;

  return changed_sales + changed_tickets;
end;
$$;

revoke all on function public.clear_service_data() from public, anon;
revoke all on function public.clear_invoice_data() from public, anon;
revoke all on function public.clear_customer_data() from public, anon;
grant execute on function public.clear_service_data() to authenticated;
grant execute on function public.clear_invoice_data() to authenticated;
grant execute on function public.clear_customer_data() to authenticated;

notify pgrst, 'reload schema';
