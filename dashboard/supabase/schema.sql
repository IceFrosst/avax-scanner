-- ============================================================
-- avax-scanner-dashboard schema
-- Run this in Supabase SQL Editor (Dashboard → SQL Editor)
-- ============================================================

create table if not exists public.detections (
  id             uuid primary key default gen_random_uuid(),
  symbol         text not null,
  address        text not null unique,
  chain          text not null default 'avalanche',
  source         text not null,
  block_number   bigint,
  tx_hash        text,
  liquidity_usd  numeric,
  dexscreener_url text,
  watchlisted    boolean not null default false,
  detected_at    timestamptz not null default now()
);

create index if not exists detections_symbol_idx      on public.detections (symbol);
create index if not exists detections_detected_at_idx on public.detections (detected_at desc);

create table if not exists public.watchlist (
  id         uuid primary key default gen_random_uuid(),
  symbol     text not null unique,
  created_at timestamptz not null default now()
);

alter table public.detections enable row level security;
alter table public.watchlist  enable row level security;

create policy "anon_read_detections" on public.detections
  for select using (true);

create policy "anon_read_watchlist" on public.watchlist
  for select using (true);

alter publication supabase_realtime add table public.detections;
alter publication supabase_realtime add table public.watchlist;
