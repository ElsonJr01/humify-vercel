-- Cole no Supabase: SQL Editor > New query > Run
create table if not exists public.leituras (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  adc        integer,
  bruta      real,
  filtrada   real,
  temp       real,
  ar         real,
  estado     smallint,
  bomba      boolean
);
create index if not exists leituras_created_at_idx on public.leituras (created_at desc);
-- Segurança: RLS ligado e sem políticas = ninguém acessa pela chave pública.
-- Só o nosso servidor (chave secreta) lê e grava.
alter table public.leituras enable row level security;
