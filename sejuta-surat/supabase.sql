-- Jalankan di Supabase: SQL Editor > New query > Run
create table plots (
  id bigint generated always as identity primary key,
  cell int not null,                       -- q*1600+c+1 (ID petak di front-end)
  c int not null check (c between 0 and 1599),
  q int not null check (q between 0 and 624),
  w int not null check (w >= 1),
  h int not null check (h >= 1),
  check (c + w <= 1600 and q + h <= 625),
  city text not null, msg text not null,
  author text not null default '', anon boolean not null default false,
  price bigint not null,
  order_id text not null unique,
  claim text not null,                     -- rahasia milik pembeli untuk cek/batal order
  status text not null default 'pending'
    check (status in ('pending','moderasi','terbit','ditolak','kedaluwarsa','perlu_refund')),
  flag text not null default '',
  likes int not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  paid_at timestamptz, published_at timestamptz,
  area box generated always as (box(point(c, q), point(c + w - 1, q + h - 1))) stored
);
-- Mustahil ada dua area yang bertumpuk, walau dua orang klik bersamaan:
alter table plots add constraint no_overlap
  exclude using gist (area with &&) where (status in ('pending','moderasi','terbit'));
create index on plots (status, expires_at);
alter table plots enable row level security;   -- tanpa policy: hanya service key (server) yang bisa akses

create function bump_like(p_cell int, p_delta int) returns int
language sql security definer as $$
  update plots set likes = greatest(0, likes + p_delta)
  where cell = p_cell and status = 'terbit' returning likes $$;

create function admin_stats() returns json language sql security definer as $$
  select json_build_object(
    'gross', coalesce(sum(price) filter (where status in ('moderasi','terbit','perlu_refund')), 0),
    'published', count(*) filter (where status = 'terbit')) from plots $$;
revoke all on function bump_like(int,int), admin_stats() from public, anon, authenticated;

create index on plots (cell) where status = 'terbit';   -- pencarian surat per petak

-- Data ringan untuk dinding (dipakai /api/plots di versi Cloudflare): tanpa isi surat,
-- kota & penulis hanya untuk surat yang sudah terbit. Aman dijalankan ulang.
create or replace view public_plots as
select p.cell as id, p.c, p.q, p.w, p.h,
  case when p.status = 'terbit' then 'terbit' else 'moderasi' end as status,
  case when p.status = 'terbit' then p.city else '' end as city,
  case when p.status = 'terbit' then p.author else '' end as author,
  p.anon, p.likes, coalesce(p.published_at, p.created_at) as date, p.id as _seq
from plots p where p.status in ('pending', 'moderasi', 'terbit');
revoke all on public_plots from public, anon, authenticated;
