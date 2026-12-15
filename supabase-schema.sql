-- DEPOTKU - Galon Air Minum Haradin - Supabase schema
-- Run this entire file in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default 'Admin Depot',
  role text not null default 'admin' check (role in ('admin','cashier')),
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  category text not null default 'Air Minum',
  unit text not null default 'galon',
  price numeric(14,2) not null default 0 check (price >= 0),
  stock integer not null default 0,
  image_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products add column if not exists image_url text;
alter table public.products add column if not exists category text not null default 'Air Minum';

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  address text,
  created_at timestamptz not null default now(),
  unique(phone)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_code text not null unique,
  customer_name text not null,
  customer_phone text not null,
  customer_address text,
  fulfillment text not null default 'delivery' check (fulfillment in ('delivery','pickup')),
  notes text,
  status text not null default 'Baru' check (status in ('Baru','Dikonfirmasi','Diproses','Siap Diantar','Selesai','Dibatalkan')),
  payment_method text not null default 'Tunai' check (payment_method in ('Tunai','Transfer','Belum dibayar','QRIS','COD')),
  payment_status text not null default 'Belum Dibayar' check (payment_status in ('Belum Dibayar','Lunas','Menunggu Pembayaran','Bayar Saat Diterima')),
  source text not null default 'online' check (source in ('online','admin')),
  subtotal numeric(14,2) not null default 0,
  total numeric(14,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit text not null default 'galon',
  price numeric(14,2) not null default 0,
  line_total numeric(14,2) not null default 0
);

create index if not exists orders_created_at_idx on public.orders(created_at desc);
create index if not exists orders_status_idx on public.orders(status);
create index if not exists order_items_order_id_idx on public.order_items(order_id);
create index if not exists customers_phone_idx on public.customers(phone);

-- Create a profile automatically for each newly registered auth user.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name','Admin Depot'), 'cashier')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.set_updated_at()
returns trigger language plpgsql
as $$ begin new.updated_at = now(); return new; end; $$;

drop trigger if exists products_updated_at on public.products;
create trigger products_updated_at before update on public.products
for each row execute procedure public.set_updated_at();
drop trigger if exists orders_updated_at on public.orders;
create trigger orders_updated_at before update on public.orders
for each row execute procedure public.set_updated_at();

-- RLS
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

-- Profile: user can read/update own profile; admin can read all profiles.
create policy "profile read own or admin" on public.profiles for select
using (auth.uid() = id or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
create policy "profile update own" on public.profiles for update
using (auth.uid() = id) with check (auth.uid() = id);

-- Products are public-readable for customer ordering. Only staff can mutate.
create policy "products public read active" on public.products for select using (active = true or auth.uid() is not null);
create policy "staff manage products" on public.products for all
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')));

-- Public customers can submit orders; staff can view/update.
create policy "public create orders" on public.orders for insert with check (source = 'online');
create policy "staff read orders" on public.orders for select
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')));
create policy "staff update orders" on public.orders for update
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')))
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')));
create policy "staff create admin orders" on public.orders for insert
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')));

-- Public order item insert only if parent is public online order; staff can read all items.
create policy "public create order items" on public.order_items for insert
with check (exists (select 1 from public.orders o where o.id = order_id and o.source = 'online'));
create policy "staff read order items" on public.order_items for select
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')));
create policy "staff create order items" on public.order_items for insert
with check (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')));

-- Customers: public can create/update their contact record; staff can read.
create policy "public create customers" on public.customers for insert with check (true);
create policy "public update customer" on public.customers for update using (true) with check (true);
create policy "staff read customers" on public.customers for select
using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')));

-- Realtime publication
do $$ begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
when undefined_object then null;
end $$;

-- Starter catalog. Adjust names and prices from the admin panel.
insert into public.products (name, description, category, unit, price, stock, active)
select 'Air Isi Ulang', 'Air minum isi ulang per galon', 'Air Minum', 'galon', 7000, 100, true
where not exists (select 1 from public.products);


-- Remove broad anonymous INSERT policies; anonymous orders must use the validated RPC below.
drop policy if exists "public create orders" on public.orders;
drop policy if exists "public create order items" on public.order_items;

-- Secure public ordering RPC:
-- validates product IDs and takes prices from the database (never trusts browser totals).
create or replace function public.create_public_order(p_order jsonb, p_items jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid := gen_random_uuid();
  v_code text := 'DH-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(encode(gen_random_bytes(3),'hex'),1,6));
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
  v_subtotal numeric(14,2) := 0;
  v_line numeric(14,2);
begin
  if coalesce(trim(p_order->>'customer_name'),'') = '' or coalesce(trim(p_order->>'customer_phone'),'') = '' then
    raise exception 'Nama dan nomor telepon wajib diisi';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Pilih minimal satu produk';
  end if;

  insert into public.orders (
    id, order_code, customer_name, customer_phone, customer_address,
    fulfillment, notes, status, payment_method, payment_status, source, subtotal, total
  ) values (
    v_order_id, v_code, trim(p_order->>'customer_name'), trim(p_order->>'customer_phone'),
    coalesce(p_order->>'customer_address',''),
    case when p_order->>'fulfillment' = 'pickup' then 'pickup' else 'delivery' end,
    coalesce(p_order->>'notes',''), 'Baru', coalesce(p_order->>'payment_method','COD'), coalesce(p_order->>'payment_status','Belum Dibayar'), 'online', 0, 0
  );

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(1, least(100, coalesce((v_item->>'quantity')::integer, 1)));
    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and active = true;
    if not found then raise exception 'Produk tidak tersedia'; end if;
    v_line := v_product.price * v_qty;
    v_subtotal := v_subtotal + v_line;
    insert into public.order_items(order_id, product_id, product_name, quantity, unit, price, line_total)
    values(v_order_id, v_product.id, v_product.name, v_qty, v_product.unit, v_product.price, v_line);
  end loop;

  update public.orders set subtotal = v_subtotal, total = v_subtotal where id = v_order_id;

  insert into public.customers(name, phone, address)
  values(trim(p_order->>'customer_name'), trim(p_order->>'customer_phone'), coalesce(p_order->>'customer_address',''))
  on conflict(phone) do update set name = excluded.name, address = excluded.address;

  return jsonb_build_object('id', v_order_id, 'order_code', v_code, 'total', v_subtotal);
end;
$$;

revoke all on function public.create_public_order(jsonb,jsonb) from public;
grant execute on function public.create_public_order(jsonb,jsonb) to anon, authenticated;


-- Extend payment methods for ecommerce checkout (safe for existing installations).
alter table public.orders drop constraint if exists orders_payment_method_check;
alter table public.orders add constraint orders_payment_method_check check (payment_method in ('Tunai','Transfer','Belum dibayar','QRIS','COD'));
alter table public.orders drop constraint if exists orders_payment_status_check;
alter table public.orders add constraint orders_payment_status_check check (payment_status in ('Belum Dibayar','Lunas','Menunggu Pembayaran','Bayar Saat Diterima'));

-- Public catalog images; only authenticated depot staff can upload or modify files.
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images" on storage.objects
for select using (bucket_id = 'product-images');

drop policy if exists "Staff upload product images" on storage.objects;
create policy "Staff upload product images" on storage.objects
for insert to authenticated
with check (bucket_id = 'product-images' and exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')
));

drop policy if exists "Staff update product images" on storage.objects;
create policy "Staff update product images" on storage.objects
for update to authenticated
using (bucket_id = 'product-images' and exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')
))
with check (bucket_id = 'product-images' and exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')
));

drop policy if exists "Staff delete product images" on storage.objects;
create policy "Staff delete product images" on storage.objects
for delete to authenticated
using (bucket_id = 'product-images' and exists (
  select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','cashier')
));
