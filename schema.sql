-- Tahap 1: Schema Supabase untuk Kasir Simpel
create extension if not exists pgcrypto;

create table if not exists public.menus (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  harga integer not null check (harga >= 0),
  kategori text not null default 'Minuman',
  foto_url text,
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id bigserial primary key,
  items jsonb not null default '[]'::jsonb,
  total integer not null check (total >= 0),
  bayar integer not null check (bayar >= 0),
  kembalian integer not null check (kembalian >= 0),
  created_at timestamptz not null default now()
);

insert into storage.buckets (id, name, public)
values ('menu', 'menu', true)
on conflict (id) do nothing;

alter table public.menus enable row level security;
alter table public.orders enable row level security;

drop policy if exists "menus_auth_all" on public.menus;
create policy "menus_auth_all" on public.menus
  for all to authenticated using (true) with check (true);

drop policy if exists "orders_auth_all" on public.orders;
create policy "orders_auth_all" on public.orders
  for all to authenticated using (true) with check (true);

drop policy if exists "menu_bucket_public_read" on storage.objects;
create policy "menu_bucket_public_read" on storage.objects
  for select using (bucket_id = 'menu');

drop policy if exists "menu_bucket_auth_insert" on storage.objects;
create policy "menu_bucket_auth_insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'menu');

drop policy if exists "menu_bucket_auth_update" on storage.objects;
create policy "menu_bucket_auth_update" on storage.objects
  for update to authenticated using (bucket_id = 'menu');

drop policy if exists "menu_bucket_auth_delete" on storage.objects;
create policy "menu_bucket_auth_delete" on storage.objects
  for delete to authenticated using (bucket_id = 'menu');
