-- Jalankan sekali di Supabase SQL Editor untuk fitur audit stok, retur, role staf,
-- dan pelacakan status tiket secara publik.
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity_change integer not null,
  reason text not null,
  reference text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.stock_movements add column if not exists actor_id uuid references auth.users(id) on delete set null;
alter table public.stock_movements add column if not exists actor_name text;

create table if not exists public.sale_returns (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  sale_item_id uuid references public.sale_items(id) on delete set null,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  refund_amount numeric(12,2) not null default 0,
  reason text,
  actor_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.sale_returns add column if not exists actor_name text;

alter table public.service_tickets add column if not exists tracking_token text unique default encode(gen_random_bytes(18), 'hex');
alter table public.service_tickets add column if not exists reminder_sent_at timestamptz;
alter table public.service_tickets add column if not exists updated_at timestamptz not null default now();
alter table public.service_tickets add column if not exists invoice_printed_at timestamptz;
alter table public.products add column if not exists specification text not null default '';
alter table public.sales add column if not exists customer_phone text;
alter table public.sales add column if not exists service_ticket_id uuid references public.service_tickets(id) on delete set null;
alter table public.sales add column if not exists invoice_saved_at timestamptz;
alter table public.sales add column if not exists receipt_printed_at timestamptz;
alter table public.sales add column if not exists amount_paid numeric(12,2);
alter table public.sales add column if not exists change_due numeric(12,2);
alter table public.sale_items add column if not exists specification text not null default '';
create unique index if not exists sales_service_ticket_id_unique on public.sales(service_ticket_id) where service_ticket_id is not null;

create table if not exists public.staff_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin','kasir','teknisi')) default 'kasir',
  created_at timestamptz not null default now()
);

create or replace function public.current_staff_role()
returns text language sql stable security definer set search_path = public
as $$ select coalesce((select role from public.staff_roles where user_id = auth.uid()), 'kasir') $$;

-- Public-facing store status and contact details managed by an administrator.
create table if not exists public.store_settings (
  id boolean primary key default true check (id),
  store_name text not null default 'RAP Komputer',
  service_center text not null default 'Makassar',
  admin_online boolean not null default false,
  whatsapp_number text not null default '082171946048',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
insert into public.store_settings(id) values (true) on conflict (id) do nothing;
alter table public.store_settings enable row level security;
drop policy if exists "admins manage store settings" on public.store_settings;
create policy "admins manage store settings" on public.store_settings for all to authenticated
using (public.current_staff_role() in ('admin','kasir')) with check (public.current_staff_role() in ('admin','kasir'));
grant select, insert, update on public.store_settings to authenticated;

create table if not exists public.staff_presence (
  user_id uuid not null references auth.users(id) on delete cascade,
  presence_id uuid not null,
  role text not null check (role in ('admin','kasir','teknisi')),
  last_seen timestamptz not null default now(),
  primary key(user_id, presence_id)
);
alter table public.staff_presence enable row level security;
revoke all on public.staff_presence from anon, authenticated;

create table if not exists public.admin_presence_status (
  id boolean primary key default true check (id),
  is_online boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.admin_presence_status(id) values (true) on conflict (id) do nothing;
alter table public.admin_presence_status enable row level security;
drop policy if exists "public can read admin presence status" on public.admin_presence_status;
create policy "public can read admin presence status" on public.admin_presence_status for select to anon, authenticated using (id = true);
grant select on public.admin_presence_status to anon, authenticated;
revoke insert, update, delete on public.admin_presence_status from anon, authenticated;

create or replace function public.refresh_admin_presence_status()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.admin_presence_status(id, is_online, updated_at)
  values(true, exists(select 1 from public.staff_presence p where p.last_seen > now() - interval '90 seconds'), now())
  on conflict (id) do update set is_online = excluded.is_online, updated_at = excluded.updated_at;
  return null;
end;
$$;
revoke all on function public.refresh_admin_presence_status() from public, anon, authenticated;
drop trigger if exists refresh_admin_presence_status on public.staff_presence;
create trigger refresh_admin_presence_status after insert or update or delete on public.staff_presence
for each statement execute function public.refresh_admin_presence_status();

do $$ begin
  alter publication supabase_realtime add table public.admin_presence_status;
exception when duplicate_object then null;
when undefined_object then null;
end $$;

create or replace function public.touch_staff_presence(p_presence_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
declare v_user_id uuid := auth.uid(); v_role text := public.current_staff_role();
begin
  if v_user_id is null then raise exception 'Sesi staf tidak ditemukan'; end if;
  insert into public.staff_presence(user_id, presence_id, role, last_seen)
  values(v_user_id, p_presence_id, v_role, now())
  on conflict (user_id, presence_id) do update set role = excluded.role, last_seen = excluded.last_seen;
end;
$$;
revoke all on function public.touch_staff_presence(uuid) from public, anon;
grant execute on function public.touch_staff_presence(uuid) to authenticated;

create or replace function public.clear_staff_presence(p_presence_id uuid)
returns void language sql security definer set search_path = public
as $$ delete from public.staff_presence where user_id = auth.uid() and (p_presence_id is null or presence_id = p_presence_id) $$;
revoke all on function public.clear_staff_presence(uuid) from public, anon;
grant execute on function public.clear_staff_presence(uuid) to authenticated;

create or replace function public.get_public_store_info()
returns table(store_name text, service_center text, admin_online boolean, whatsapp_number text)
language sql stable security definer set search_path = public
as $$
  -- Admin/staff is considered online while an admin or cashier session sends a heartbeat.
  select s.store_name, s.service_center,
    exists(select 1 from public.staff_presence p where p.last_seen > now() - interval '90 seconds') as admin_online,
    s.whatsapp_number
  from public.store_settings s where s.id = true limit 1
$$;
revoke all on function public.get_public_store_info() from public;
grant execute on function public.get_public_store_info() to anon, authenticated;

alter table public.stock_movements enable row level security;
alter table public.sale_returns enable row level security;
alter table public.staff_roles enable row level security;

drop policy if exists "staff can read stock movements" on public.stock_movements;
create policy "staff can read stock movements" on public.stock_movements for select to authenticated using (true);
drop policy if exists "staff can record stock movements" on public.stock_movements;
create policy "staff can record stock movements" on public.stock_movements for insert to authenticated with check (true);
drop policy if exists "staff can read returns" on public.sale_returns;
create policy "staff can read returns" on public.sale_returns for select to authenticated using (true);
drop policy if exists "staff can record returns" on public.sale_returns;
create policy "staff can record returns" on public.sale_returns for insert to authenticated with check (true);
drop policy if exists "staff can read own role" on public.staff_roles;
create policy "staff can read own role" on public.staff_roles for select to authenticated using (user_id = auth.uid() or public.current_staff_role() = 'admin');
drop policy if exists "admins manage roles" on public.staff_roles;
create policy "admins manage roles" on public.staff_roles for all to authenticated using (public.current_staff_role() = 'admin') with check (public.current_staff_role() = 'admin');

grant select, insert on public.stock_movements to authenticated;
grant select, insert on public.sale_returns to authenticated;
grant select, insert, update, delete on public.staff_roles to authenticated;

-- Replace the starter schema's broad write policies with role-aware access.
drop policy if exists "authenticated staff can manage products" on public.products;
drop policy if exists "authenticated staff can read products" on public.products;
drop policy if exists "staff read products" on public.products;
drop policy if exists "admins and cashiers manage products" on public.products;
create policy "staff read products" on public.products for select to authenticated using (true);
create policy "admins and cashiers manage products" on public.products for all to authenticated
using (public.current_staff_role() in ('admin','kasir')) with check (public.current_staff_role() in ('admin','kasir'));

drop policy if exists "authenticated staff can manage sales" on public.sales;
drop policy if exists "admins and cashiers manage sales" on public.sales;
create policy "admins and cashiers manage sales" on public.sales for all to authenticated
using (public.current_staff_role() in ('admin','kasir')) with check (public.current_staff_role() in ('admin','kasir'));
drop policy if exists "authenticated staff can manage sale items" on public.sale_items;
drop policy if exists "admins and cashiers manage sale items" on public.sale_items;
create policy "admins and cashiers manage sale items" on public.sale_items for all to authenticated
using (public.current_staff_role() in ('admin','kasir')) with check (public.current_staff_role() in ('admin','kasir'));
drop policy if exists "authenticated staff can manage service tickets" on public.service_tickets;
drop policy if exists "staff manage service tickets" on public.service_tickets;
create policy "staff manage service tickets" on public.service_tickets for all to authenticated
using (public.current_staff_role() in ('admin','kasir','teknisi')) with check (public.current_staff_role() in ('admin','kasir','teknisi'));

drop policy if exists "staff can record stock movements" on public.stock_movements;
drop policy if exists "cashiers and admins record stock movements" on public.stock_movements;
create policy "cashiers and admins record stock movements" on public.stock_movements for insert to authenticated
with check (public.current_staff_role() in ('admin','kasir'));
drop policy if exists "staff can record returns" on public.sale_returns;
drop policy if exists "cashiers and admins record returns" on public.sale_returns;
create policy "cashiers and admins record returns" on public.sale_returns for insert to authenticated
with check (public.current_staff_role() in ('admin','kasir'));

drop function if exists public.process_sale_return(uuid, integer, text);
create or replace function public.process_sale_return(p_sale_item_id uuid, p_quantity integer, p_reason text default '')
returns jsonb language plpgsql security definer set search_path = public
as $$
declare
  v_item public.sale_items%rowtype;
  v_sale public.sales%rowtype;
  v_returned integer;
  v_discount_share numeric(12,2);
  v_net_line numeric(12,2);
  v_refund numeric(12,2);
  v_total numeric(12,2);
  v_status text;
begin
  if public.current_staff_role() not in ('admin','kasir') then raise exception 'Akses retur ditolak'; end if;
  if p_quantity < 1 then raise exception 'Jumlah retur harus lebih dari nol'; end if;
  select * into v_item from public.sale_items where id = p_sale_item_id for update;
  if not found or v_item.product_id is null then raise exception 'Barang pada invoice tidak ditemukan'; end if;
  select * into v_sale from public.sales where id = v_item.sale_id for update;
  if v_sale.status not in ('paid','partially_returned') then raise exception 'Invoice ini tidak dapat diretur'; end if;
  select coalesce(sum(quantity), 0) into v_returned from public.sale_returns where sale_item_id = p_sale_item_id;
  if v_returned + p_quantity > v_item.quantity then raise exception 'Jumlah retur melebihi jumlah yang dibeli'; end if;
  v_discount_share := case when coalesce(v_sale.subtotal, 0) > 0 then round(coalesce(v_sale.discount, 0) * v_item.line_total / v_sale.subtotal, 2) else 0 end;
  v_net_line := greatest(0, v_item.line_total - v_discount_share);
  -- Difference of cumulative rounded allocations keeps partial refunds exact to cents.
  v_refund := round(v_net_line * (v_returned + p_quantity) / v_item.quantity, 2)
    - round(v_net_line * v_returned / v_item.quantity, 2);
  insert into public.sale_returns(sale_id, sale_item_id, product_id, product_name, quantity, refund_amount, reason, actor_id, actor_name)
  values(v_item.sale_id, v_item.id, v_item.product_id, v_item.product_name, p_quantity, v_refund, p_reason, auth.uid(), coalesce(auth.jwt()->>'email', 'Staf'));
  update public.products set stock = stock + p_quantity where id = v_item.product_id;
  insert into public.stock_movements(product_id, product_name, quantity_change, reason, reference, actor_id, actor_name)
  values(v_item.product_id, v_item.product_name, p_quantity, 'Retur penjualan', v_sale.invoice_no, auth.uid(), coalesce(auth.jwt()->>'email', 'Staf'));
  update public.sales set total = greatest(0, total - v_refund), status = case
    when not exists (
      select 1 from public.sale_items si
      where si.sale_id = v_item.sale_id
      and coalesce((select sum(sr.quantity) from public.sale_returns sr where sr.sale_item_id = si.id), 0) < si.quantity
    ) then 'returned' else 'partially_returned' end
  where id = v_item.sale_id returning total, status into v_total, v_status;
  return jsonb_build_object('refund_amount', v_refund, 'total', v_total, 'status', v_status);
end;
$$;
revoke all on function public.process_sale_return(uuid, integer, text) from public, anon;
grant execute on function public.process_sale_return(uuid, integer, text) to authenticated;

-- Stock changes and their audit entries are committed together and reject negative stock.
create or replace function public.adjust_product_stock(p_product_id uuid, p_delta integer, p_reason text default 'Penyesuaian manual', p_reference text default null)
returns integer language plpgsql security definer set search_path = public
as $$
declare v_product public.products%rowtype; v_stock integer;
begin
  if public.current_staff_role() not in ('admin','kasir') then raise exception 'Akses stok ditolak'; end if;
  if p_delta = 0 then raise exception 'Perubahan stok tidak boleh nol'; end if;
  select * into v_product from public.products where id = p_product_id for update;
  if not found then raise exception 'Produk tidak ditemukan'; end if;
  v_stock := v_product.stock + p_delta;
  if v_stock < 0 then raise exception 'Stok tidak mencukupi'; end if;
  update public.products set stock = v_stock where id = p_product_id;
  insert into public.stock_movements(product_id, product_name, quantity_change, reason, reference, actor_id, actor_name)
  values(v_product.id, v_product.name, p_delta, coalesce(nullif(btrim(p_reason), ''), 'Penyesuaian manual'), p_reference, auth.uid(), coalesce(auth.jwt()->>'email', 'Staf'));
  return v_stock;
end;
$$;
revoke all on function public.adjust_product_stock(uuid, integer, text, text) from public, anon;
grant execute on function public.adjust_product_stock(uuid, integer, text, text) to authenticated;

-- Create a sale, its lines, stock deductions, and audit rows as one transaction.
create or replace function public.create_sale_with_stock(p_sale jsonb, p_items jsonb)
returns uuid language plpgsql security definer set search_path = public
as $$
declare
  v_sale_id uuid;
  v_item jsonb;
  v_product public.products%rowtype;
  v_product_id uuid;
  v_quantity integer;
  v_invoice text;
begin
  if public.current_staff_role() not in ('admin','kasir') then raise exception 'Akses transaksi ditolak'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'Transaksi harus memiliki barang'; end if;
  v_invoice := nullif(p_sale->>'invoice_no', '');
  if v_invoice is null then raise exception 'Nomor invoice wajib diisi'; end if;
  insert into public.sales(invoice_no, customer_name, customer_phone, subtotal, discount, total, amount_paid, change_due, payment_method, status, service_ticket_id, invoice_saved_at)
  values(v_invoice, p_sale->>'customer_name', nullif(p_sale->>'customer_phone',''), (p_sale->>'subtotal')::numeric,
    (p_sale->>'discount')::numeric, (p_sale->>'total')::numeric, coalesce((p_sale->>'amount_paid')::numeric, (p_sale->>'total')::numeric),
    coalesce((p_sale->>'change_due')::numeric, 0), coalesce(nullif(p_sale->>'payment_method',''), 'Tunai'), 'paid',
    nullif(p_sale->>'service_ticket_id','')::uuid, coalesce(nullif(p_sale->>'invoice_saved_at','')::timestamptz, now())) returning id into v_sale_id;
  for v_item in select value from jsonb_array_elements(p_items) loop
    v_quantity := (v_item->>'quantity')::integer;
    if v_quantity < 1 then raise exception 'Jumlah barang tidak valid'; end if;
    v_product_id := nullif(v_item->>'product_id','')::uuid;
    if v_product_id is not null then
      select * into v_product from public.products where id = v_product_id for update;
      if not found then raise exception 'Produk tidak ditemukan'; end if;
      if v_product.stock < v_quantity then raise exception 'Stok % tidak cukup (tersedia %)', v_product.name, v_product.stock; end if;
    end if;
    insert into public.sale_items(sale_id, product_id, product_name, specification, quantity, unit_price, line_total)
    values(v_sale_id, v_product_id, v_item->>'product_name', coalesce(v_item->>'specification',''), v_quantity,
      (v_item->>'unit_price')::numeric, (v_item->>'line_total')::numeric);
    if v_product_id is not null then
      update public.products set stock = stock - v_quantity where id = v_product_id;
      insert into public.stock_movements(product_id, product_name, quantity_change, reason, reference, actor_id, actor_name)
      values(v_product_id, v_product.name, -v_quantity, 'Penjualan', v_invoice, auth.uid(), coalesce(auth.jwt()->>'email', 'Staf'));
    end if;
  end loop;
  return v_sale_id;
end;
$$;
revoke all on function public.create_sale_with_stock(jsonb, jsonb) from public, anon;
grant execute on function public.create_sale_with_stock(jsonb, jsonb) to authenticated;

-- Ticket lookups use an unguessable token. Only status and basic device information are exposed.
drop function if exists public.lookup_service_ticket(text);
create or replace function public.lookup_service_ticket(ticket_token text)
returns table(ticket_no text, device text, status text, created_at timestamptz, updated_at timestamptz, queue_position integer)
language sql stable security definer set search_path = public
as $$
  select t.ticket_no, t.device, t.status, t.created_at, t.updated_at,
    case when t.status in ('Selesai','Dibatalkan') then null else
      (select count(*)::integer + 1 from public.service_tickets q
        where q.status not in ('Selesai','Dibatalkan')
          and (q.created_at, q.ticket_no) < (t.created_at, t.ticket_no))
    end as queue_position
  from public.service_tickets t
  where t.tracking_token = ticket_token and ticket_token ~ '^[a-f0-9]{36}$'
  limit 1
$$;
revoke all on function public.lookup_service_ticket(text) from public;
grant execute on function public.lookup_service_ticket(text) to anon, authenticated;

-- Public search by the printed service ticket code; no customer contact details are returned.
create or replace function public.lookup_service_ticket_by_number(ticket_code text)
returns table(ticket_no text, device text, status text, created_at timestamptz, updated_at timestamptz, queue_position integer)
language sql stable security definer set search_path = public
as $$
  select t.ticket_no, t.device, t.status, t.created_at, t.updated_at,
    case when t.status in ('Selesai','Dibatalkan') then null else
      (select count(*)::integer + 1 from public.service_tickets q
        where q.status not in ('Selesai','Dibatalkan')
          and (q.created_at, q.ticket_no) < (t.created_at, t.ticket_no))
    end as queue_position
  from public.service_tickets t
  where nullif(regexp_replace(upper(btrim(ticket_code)), '[^A-Z0-9]', '', 'g'), '') is not null
    and length(regexp_replace(upper(btrim(ticket_code)), '[^A-Z0-9]', '', 'g')) between 4 and 40
    and regexp_replace(upper(t.ticket_no), '[^A-Z0-9]', '', 'g') = regexp_replace(upper(btrim(ticket_code)), '[^A-Z0-9]', '', 'g')
  limit 1
$$;
revoke all on function public.lookup_service_ticket_by_number(text) from public;
grant execute on function public.lookup_service_ticket_by_number(text) to anon, authenticated;

-- Private customer/admin chat tied to a service ticket. Customers receive a browser secret;
-- direct table access stays staff-only and public messages pass through verified RPCs.
create table if not exists public.service_chat_threads (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null unique references public.service_tickets(id) on delete cascade,
  visitor_key_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.service_chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.service_chat_threads(id) on delete cascade,
  ticket_id uuid not null references public.service_tickets(id) on delete cascade,
  sender text not null check (sender in ('customer','admin')),
  sender_id uuid references auth.users(id) on delete set null,
  message text not null check (char_length(message) between 1 and 1000),
  created_at timestamptz not null default now()
);
alter table public.service_chat_messages add column if not exists read_at timestamptz;
create index if not exists service_chat_messages_thread_created_idx on public.service_chat_messages(thread_id, created_at);
alter table public.service_chat_threads enable row level security;
alter table public.service_chat_messages enable row level security;
revoke all on public.service_chat_threads, public.service_chat_messages from anon, authenticated;
grant select on public.service_chat_messages to authenticated;
drop policy if exists "staff read service chats" on public.service_chat_messages;
create policy "staff read service chats" on public.service_chat_messages for select to authenticated
  using (public.current_staff_role() in ('admin','kasir','teknisi'));
drop policy if exists "staff reply service chats" on public.service_chat_messages;

create or replace function public.open_service_chat(p_ticket_code text, p_visitor_key uuid)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_ticket_id uuid; v_thread public.service_chat_threads%rowtype;
begin
  if p_visitor_key is null then raise exception 'Visitor key required'; end if;
  select id into v_ticket_id from public.service_tickets
    where regexp_replace(upper(ticket_no), '[^A-Z0-9]', '', 'g') = regexp_replace(upper(btrim(p_ticket_code)), '[^A-Z0-9]', '', 'g') limit 1;
  if v_ticket_id is null then return null; end if;
  insert into public.service_chat_threads(ticket_id, visitor_key_hash) values(v_ticket_id, md5(p_visitor_key::text)) on conflict(ticket_id) do nothing;
  select * into v_thread from public.service_chat_threads where ticket_id = v_ticket_id for update;
  if v_thread.visitor_key_hash <> md5(p_visitor_key::text) then raise exception 'Chat already claimed'; end if;
  return v_thread.id;
end;
$$;
revoke all on function public.open_service_chat(text, uuid) from public;
grant execute on function public.open_service_chat(text, uuid) to anon, authenticated;

create or replace function public.get_service_chat_messages(p_thread_id uuid, p_visitor_key uuid)
returns table(id uuid, message text, sender text, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select m.id, m.message, m.sender, m.created_at from public.service_chat_messages m
  join public.service_chat_threads t on t.id = m.thread_id
  where t.id = p_thread_id and t.visitor_key_hash = md5(p_visitor_key::text)
  order by m.created_at asc limit 500
$$;
revoke all on function public.get_service_chat_messages(uuid, uuid) from public;
grant execute on function public.get_service_chat_messages(uuid, uuid) to anon, authenticated;

create or replace function public.send_service_chat_message(p_thread_id uuid, p_visitor_key uuid, p_message text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_ticket_id uuid; v_message_id uuid; v_message text := btrim(p_message);
begin
  if char_length(v_message) not between 1 and 1000 then raise exception 'Message length must be 1 to 1000 characters'; end if;
  select ticket_id into v_ticket_id from public.service_chat_threads
    where id = p_thread_id and visitor_key_hash = md5(p_visitor_key::text);
  if v_ticket_id is null then raise exception 'Chat session not found'; end if;
  insert into public.service_chat_messages(thread_id, ticket_id, sender, message)
    values(p_thread_id, v_ticket_id, 'customer', v_message) returning id into v_message_id;
  update public.service_chat_threads set updated_at = now() where id = p_thread_id;
  return v_message_id;
end;
$$;
revoke all on function public.send_service_chat_message(uuid, uuid, text) from public;
grant execute on function public.send_service_chat_message(uuid, uuid, text) to anon, authenticated;

create or replace function public.reply_service_chat_message(p_thread_id uuid, p_message text)
returns uuid language plpgsql security definer set search_path = public
as $$
declare v_ticket_id uuid; v_message_id uuid; v_message text := btrim(p_message);
begin
  if auth.uid() is null or public.current_staff_role() not in ('admin','kasir','teknisi') then raise exception 'Akses chat ditolak'; end if;
  if char_length(v_message) not between 1 and 1000 then raise exception 'Message length must be 1 to 1000 characters'; end if;
  select ticket_id into v_ticket_id from public.service_chat_threads where id = p_thread_id;
  if v_ticket_id is null then raise exception 'Chat session not found'; end if;
  insert into public.service_chat_messages(thread_id, ticket_id, sender, sender_id, message)
    values(p_thread_id, v_ticket_id, 'admin', auth.uid(), v_message) returning id into v_message_id;
  update public.service_chat_threads set updated_at = now() where id = p_thread_id;
  return v_message_id;
end;
$$;
revoke all on function public.reply_service_chat_message(uuid, text) from public, anon;
grant execute on function public.reply_service_chat_message(uuid, text) to authenticated;

create or replace function public.mark_service_chat_read(p_thread_id uuid)
returns void language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or public.current_staff_role() not in ('admin','kasir','teknisi') then raise exception 'Akses chat ditolak'; end if;
  update public.service_chat_messages set read_at = now()
    where thread_id = p_thread_id and sender = 'customer' and read_at is null;
end;
$$;
revoke all on function public.mark_service_chat_read(uuid) from public, anon;
grant execute on function public.mark_service_chat_read(uuid) to authenticated;

do $$ begin
  alter publication supabase_realtime add table public.service_chat_messages;
exception when duplicate_object then null; when undefined_object then null;
end $$;

-- RPC untuk tombol Kosongkan pada menu Service, Pelanggan, dan Invoice.
create or replace function public.clear_service_data()
returns integer language plpgsql security definer set search_path = public
as $$
declare v_removed integer;
begin
  if auth.uid() is null then raise exception 'Akses ditolak: login diperlukan.' using errcode = '42501'; end if;
  delete from public.sales where service_ticket_id in (select id from public.service_tickets);
  delete from public.service_tickets where true;
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;

create or replace function public.clear_invoice_data()
returns integer language plpgsql security definer set search_path = public
as $$
declare v_removed integer;
begin
  if auth.uid() is null then raise exception 'Akses ditolak: login diperlukan.' using errcode = '42501'; end if;
  update public.service_tickets set invoice_printed_at = null where true;
  delete from public.sales where true;
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;

create or replace function public.clear_customer_data()
returns integer language plpgsql security definer set search_path = public
as $$
declare v_sales integer; v_tickets integer;
begin
  if auth.uid() is null then raise exception 'Akses ditolak: login diperlukan.' using errcode = '42501'; end if;
  update public.sales set customer_name = 'Pelanggan umum', customer_phone = null
    where customer_name is distinct from 'Pelanggan umum' or customer_phone is not null;
  get diagnostics v_sales = row_count;
  update public.service_tickets set customer_name = 'Pelanggan umum', customer_phone = null
    where customer_name is distinct from 'Pelanggan umum' or customer_phone is not null;
  get diagnostics v_tickets = row_count;
  return v_sales + v_tickets;
end;
$$;

revoke all on function public.clear_service_data() from public, anon;
revoke all on function public.clear_invoice_data() from public, anon;
revoke all on function public.clear_customer_data() from public, anon;
grant execute on function public.clear_service_data() to authenticated;
grant execute on function public.clear_invoice_data() to authenticated;
grant execute on function public.clear_customer_data() to authenticated;

notify pgrst, 'reload schema';
