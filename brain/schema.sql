-- Paste into the Supabase SQL editor once. Ids are assigned by the brain server.
create table characters (
  id text primary key,
  name text not null,
  profile text not null,
  mood text not null default 'calm'
);
create table rumours (
  id bigint primary key,
  player text not null,
  text text not null,
  headline text,
  created_at timestamptz not null
);
create table memories (
  id bigint primary key,
  character_id text not null references characters,
  rumour_id bigint references rumours, -- null = ordinary small talk
  text text not null,
  from_name text not null,
  believe int not null check (believe between 0 and 10),
  created_at timestamptz not null
);
-- One row per first hearing: powers the heatmap, the who-told-whom tree and the headline.
create table spread (
  id bigint primary key,
  rumour_id bigint not null references rumours,
  from_id text references characters, -- null = whispered by the player
  to_id text not null references characters,
  text text not null,
  x real,
  y real,
  created_at timestamptz not null
);
create table player_trust (
  player text,
  character_id text references characters,
  trust int not null check (trust between 0 and 10),
  primary key (player, character_id)
);

-- RLS with no policies: only the server's secret key can touch these tables.
alter table characters enable row level security;
alter table rumours enable row level security;
alter table memories enable row level security;
alter table spread enable row level security;
alter table player_trust enable row level security;
grant select, insert, update on characters, rumours, memories, spread, player_trust to service_role;
