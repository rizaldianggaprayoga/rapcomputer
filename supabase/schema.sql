create extension if not exists pgcrypto;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default 'Aksesoris',
  sku text unique,
  price numeric(12,2) not null default 0,
  stock integer not null default 0,
  image_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  invoice_no text unique not null,
  customer_name text,
  subtotal numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  payment_method text not null default 'Tunai',
  status text not null default 'paid',
  created_at timestamptz not null default now()
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null default 1,
  unit_price numeric(12,2) not null default 0,
  line_total numeric(12,2) not null default 0
);

create table if not exists public.service_tickets (
  id uuid primary key default gen_random_uuid(),
  ticket_no text unique not null,
  customer_name text not null,
  customer_phone text,
  device text not null,
  issue text,
  service_type text not null default 'Perbaikan',
  status text not null default 'Menunggu',
  estimated_cost numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

alter table public.products enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.service_tickets enable row level security;

create policy "authenticated staff can read products" on public.products for select to authenticated using (true);
create policy "authenticated staff can manage products" on public.products for all to authenticated using (true) with check (true);
create policy "authenticated staff can manage sales" on public.sales for all to authenticated using (true) with check (true);
create policy "authenticated staff can manage sale items" on public.sale_items for all to authenticated using (true) with check (true);
create policy "authenticated staff can manage service tickets" on public.service_tickets for all to authenticated using (true) with check (true);

-- Profile photos are public so the sidebar can display the user's avatar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profile-avatars', 'profile-avatars', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true, file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif'];

create policy "users can upload their profile photo" on storage.objects for insert to authenticated
with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "users can update their profile photo" on storage.objects for update to authenticated
using (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text)
with check (bucket_id = 'profile-avatars' and (storage.foldername(name))[1] = auth.uid()::text);

insert into public.products (name, category, sku, price, stock) values
  ('Logitech Pebble M350', 'Mouse', 'MOU-001', 245000, 14),
  ('Logitech K380', 'Keyboard', 'KEY-002', 385000, 8),
  ('JETE Headphone H2', 'Audio', 'AUD-003', 179000, 21),
  ('UGREEN USB-C Hub 6-in-1', 'Aksesoris', 'ACC-004', 425000, 6),
  ('Baseus Laptop Stand', 'Aksesoris', 'ACC-005', 215000, 11),
  ('Sandisk Ultra 128GB', 'Storage', 'STR-006', 139000, 18),
  ('Logitech C270 Webcam', 'Aksesoris', 'ACC-007', 329000, 5),
  ('Taffware Cooling Pad', 'Aksesoris', 'ACC-008', 195000, 9)
on conflict (sku) do nothing;
