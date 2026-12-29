create table parties (
  code text primary key,
  year int not null,
  started boolean not null default false,
  recap jsonb, -- built from everyone's imports, and gone as soon as any of them is
  version int not null default 0,
  building_at timestamptz,
  created_at timestamptz not null default now()
);

-- The host is whoever joined first, so the role passes on by itself.
create table party_members (
  code text not null references parties on delete cascade,
  user_id bigint not null references users on delete cascade,
  bib int not null check (bib between 1 and 10),
  consented_at timestamptz not null default clock_timestamp(),
  import_failed boolean not null default false,
  primary key (code, user_id),
  unique (code, bib)
);
create index on party_members (user_id);

-- However someone's data goes away, no team recap may keep it. The version stops a recap that was being built from being saved.
create function drop_party_recap() returns trigger language plpgsql set search_path = public as $$
begin
  if tg_table_name = 'party_members' then
    update parties set recap = null, version = version + 1 where code = old.code;
  else
    update parties set recap = null, version = version + 1 where code in (select code from party_members where user_id = old.user_id);
  end if;
  return null;
end $$;
create trigger member_left after delete on party_members for each row execute function drop_party_recap();
create trigger import_replaced after delete or update on imports for each row execute function drop_party_recap();

alter table parties enable row level security;
alter table party_members enable row level security;
