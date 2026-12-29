create table users (
  id bigint primary key, -- Strava athlete id
  name text not null,
  access_token text not null, -- encrypted, see src/lib/server/secrets.ts
  refresh_token text not null, -- encrypted
  token_expires_at timestamptz not null,
  last_seen_at timestamptz not null default now()
);

create table imports (
  user_id bigint not null references users on delete cascade,
  year int not null,
  activities jsonb not null,
  fetched_at timestamptz not null default now(),
  primary key (user_id, year)
);

create table rate_limits (
  key text primary key,
  hits int not null,
  resets_at timestamptz not null
);

-- No policies on purpose: Supabase's public API can read nothing, only our server can.
alter table users enable row level security;
alter table imports enable row level security;
alter table rate_limits enable row level security;
