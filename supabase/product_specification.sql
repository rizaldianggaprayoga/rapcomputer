-- Run this migration once in the Supabase SQL Editor.
-- Product specifications appear on invoices and are copied to sale items
-- so historical invoices keep their original product details.

alter table public.products
  add column if not exists specification text not null default '';

alter table public.sale_items
  add column if not exists specification text not null default '';
