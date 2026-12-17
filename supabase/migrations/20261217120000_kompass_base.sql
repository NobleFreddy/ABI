-- Kompass: eigener, abgeschotteter Bereich im gemeinsam genutzten Supabase-Projekt.
-- Alle Objekte tragen das Präfix kompass_. Zugriff nur mit Eintrag in kompass_members;
-- Konten anderer Apps im selben Projekt sehen hier nichts.

-- ------------------------------------------------------------------ Tabellen

create table public.kompass_roles (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  description text not null default '' check (char_length(description) <= 300),
  permissions text[] not null default '{}',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.kompass_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  email text not null default '',
  is_admin boolean not null default false,
  role_id uuid references public.kompass_roles (id) on delete set null,
  extra_permissions text[] not null default '{}',
  person_id text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);
-- höchstens ein Admin
create unique index kompass_members_one_admin on public.kompass_members (is_admin) where is_admin;
create index kompass_members_role_idx on public.kompass_members (role_id);

create table public.kompass_invites (
  id uuid primary key default gen_random_uuid(),
  token text not null unique check (char_length(token) >= 20),
  label text not null default '' check (char_length(label) <= 80),
  role_id uuid references public.kompass_roles (id) on delete cascade,
  person_id text,
  max_uses int check (max_uses is null or max_uses > 0),
  uses int not null default 0,
  expires_at timestamptz,
  revoked boolean not null default false,
  created_at timestamptz not null default now()
);
create index kompass_invites_role_idx on public.kompass_invites (role_id);

-- nur für die Edge Function (Service-Rolle), z. B. Hash des Einrichtungscodes
create table public.kompass_secrets (
  key text primary key,
  value text not null
);

-- private Daten des Admins: ein JSON-Dokument je Bereich
create table public.kompass_documents (
  owner uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key in ('abi', 'core', 'stufe', 'konzert', 'schule', 'leben')),
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (owner, key)
);

-- vom Admin freigegebene Ansichten (z. B. Programm, Probenplan) – sichtbar mit passender Berechtigung
create table public.kompass_shared (
  key text primary key,
  permission text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- vom Admin freigegebene persönliche Daten (z. B. eigene Aufgaben) – nur für die zugeordnete Person
create table public.kompass_shared_personal (
  person_id text not null,
  key text not null,
  permission text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (person_id, key)
);

-- Rückmeldungen der Mitglieder (Zu-/Absage zu Proben, Aufgabe erledigt)
create table public.kompass_responses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('rsvp', 'task')),
  target text not null check (char_length(target) <= 80),
  value jsonb not null check (pg_column_size(value) < 2000),
  updated_at timestamptz not null default now(),
  unique (user_id, kind, target),
  check (kind <> 'rsvp' or (value ->> 'status' in ('ja', 'nein', 'vielleicht') and char_length(coalesce(value ->> 'note', '')) <= 300)),
  check (kind <> 'task' or jsonb_typeof(value -> 'done') = 'boolean')
);

-- ------------------------------------------------------------------ updated_at automatisch

create or replace function public.kompass_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger kompass_documents_touch before insert or update on public.kompass_documents
  for each row execute function public.kompass_touch();
create trigger kompass_shared_touch before insert or update on public.kompass_shared
  for each row execute function public.kompass_touch();
create trigger kompass_shared_personal_touch before insert or update on public.kompass_shared_personal
  for each row execute function public.kompass_touch();
create trigger kompass_responses_touch before insert or update on public.kompass_responses
  for each row execute function public.kompass_touch();

-- ------------------------------------------------------------------ Hilfsfunktionen für die Regeln

create or replace function public.kompass_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.kompass_members
    where user_id = (select auth.uid()) and is_admin and active
  );
$$;

create or replace function public.kompass_permissions()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select coalesce(r.permissions, '{}') || m.extra_permissions
    from public.kompass_members m
    left join public.kompass_roles r on r.id = m.role_id
    where m.user_id = (select auth.uid()) and m.active
  ), '{}');
$$;

create or replace function public.kompass_can(p text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.kompass_is_admin() or p = any (public.kompass_permissions());
$$;

create or replace function public.kompass_person_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select person_id from public.kompass_members
  where user_id = (select auth.uid()) and active;
$$;

-- darf das Mitglied zu diesem Ziel eine Rückmeldung geben?
create or replace function public.kompass_response_allowed(k text, t text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case k
    when 'rsvp' then public.kompass_can('konzert.proben') and exists (
      select 1 from public.kompass_shared s
      where s.key = 'konzert.proben' and s.data -> 'rehearsals' @> jsonb_build_array(jsonb_build_object('id', t))
    )
    when 'task' then public.kompass_can('konzert.aufgaben') and exists (
      select 1 from public.kompass_shared_personal p
      where p.person_id = public.kompass_person_id() and p.key = 'konzert.aufgaben'
        and p.data -> 'tasks' @> jsonb_build_array(jsonb_build_object('id', t))
    )
    else false
  end;
$$;

-- eigenes Profil inkl. Rechte (und „zuletzt gesehen“)
create or replace function public.kompass_me()
returns json
language plpgsql
security definer
set search_path = ''
as $$
declare
  result json;
begin
  update public.kompass_members set last_seen_at = now() where user_id = (select auth.uid());
  select json_build_object(
    'user_id', m.user_id,
    'display_name', m.display_name,
    'email', m.email,
    'is_admin', m.is_admin,
    'active', m.active,
    'person_id', m.person_id,
    'role', r.name,
    'permissions', coalesce(r.permissions, '{}') || m.extra_permissions
  ) into result
  from public.kompass_members m
  left join public.kompass_roles r on r.id = m.role_id
  where m.user_id = (select auth.uid());
  return result;
end;
$$;

-- eigenen Anzeigenamen ändern
create or replace function public.kompass_set_name(new_name text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.kompass_members
  set display_name = left(trim(new_name), 80)
  where user_id = (select auth.uid()) and char_length(trim(new_name)) > 0;
$$;

revoke all on function public.kompass_is_admin() from public, anon;
revoke all on function public.kompass_permissions() from public, anon;
revoke all on function public.kompass_can(text) from public, anon;
revoke all on function public.kompass_person_id() from public, anon;
revoke all on function public.kompass_response_allowed(text, text) from public, anon;
revoke all on function public.kompass_me() from public, anon;
revoke all on function public.kompass_set_name(text) from public, anon;
revoke all on function public.kompass_touch() from public, anon, authenticated;
grant execute on function public.kompass_is_admin() to authenticated;
grant execute on function public.kompass_permissions() to authenticated;
grant execute on function public.kompass_can(text) to authenticated;
grant execute on function public.kompass_person_id() to authenticated;
grant execute on function public.kompass_response_allowed(text, text) to authenticated;
grant execute on function public.kompass_me() to authenticated;
grant execute on function public.kompass_set_name(text) to authenticated;

-- ------------------------------------------------------------------ Zugriffsregeln (RLS)

alter table public.kompass_roles enable row level security;
alter table public.kompass_members enable row level security;
alter table public.kompass_invites enable row level security;
alter table public.kompass_secrets enable row level security;
alter table public.kompass_documents enable row level security;
alter table public.kompass_shared enable row level security;
alter table public.kompass_shared_personal enable row level security;
alter table public.kompass_responses enable row level security;

-- nur angemeldete Konten; anonyme Aufrufe sehen gar nichts
revoke all on public.kompass_roles, public.kompass_members, public.kompass_invites, public.kompass_secrets,
  public.kompass_documents, public.kompass_shared, public.kompass_shared_personal, public.kompass_responses from anon;
revoke all on public.kompass_secrets from authenticated;
grant select, insert, update, delete on public.kompass_roles, public.kompass_invites, public.kompass_documents,
  public.kompass_shared, public.kompass_shared_personal, public.kompass_responses to authenticated;
grant select, update, delete on public.kompass_members to authenticated;

-- Rollen: Admin verwaltet; Mitglieder sehen nur ihre eigene Rolle
create policy kompass_roles_select on public.kompass_roles for select to authenticated
  using ((select public.kompass_is_admin()) or id = (select role_id from public.kompass_members where user_id = (select auth.uid())));
create policy kompass_roles_insert on public.kompass_roles for insert to authenticated
  with check ((select public.kompass_is_admin()));
create policy kompass_roles_update on public.kompass_roles for update to authenticated
  using ((select public.kompass_is_admin())) with check ((select public.kompass_is_admin()));
create policy kompass_roles_delete on public.kompass_roles for delete to authenticated
  using ((select public.kompass_is_admin()));

-- Mitglieder: jeder sieht sich selbst, der Admin alle; ändern nur der Admin (Anlegen nur über die Edge Function)
create policy kompass_members_select on public.kompass_members for select to authenticated
  using (user_id = (select auth.uid()) or (select public.kompass_is_admin()));
create policy kompass_members_update on public.kompass_members for update to authenticated
  using ((select public.kompass_is_admin())) with check ((select public.kompass_is_admin()));
create policy kompass_members_delete on public.kompass_members for delete to authenticated
  using ((select public.kompass_is_admin()) and not is_admin);

-- Einladungen: nur der Admin
create policy kompass_invites_all on public.kompass_invites for all to authenticated
  using ((select public.kompass_is_admin())) with check ((select public.kompass_is_admin()));

-- Dokumente: nur der Admin, nur die eigenen
create policy kompass_documents_all on public.kompass_documents for all to authenticated
  using (owner = (select auth.uid()) and (select public.kompass_is_admin()))
  with check (owner = (select auth.uid()) and (select public.kompass_is_admin()));

-- Freigaben: lesen mit passender Berechtigung, schreiben nur der Admin
create policy kompass_shared_select on public.kompass_shared for select to authenticated
  using ((select public.kompass_can(permission)));
create policy kompass_shared_insert on public.kompass_shared for insert to authenticated
  with check ((select public.kompass_is_admin()));
create policy kompass_shared_update on public.kompass_shared for update to authenticated
  using ((select public.kompass_is_admin())) with check ((select public.kompass_is_admin()));
create policy kompass_shared_delete on public.kompass_shared for delete to authenticated
  using ((select public.kompass_is_admin()));

create policy kompass_shared_personal_select on public.kompass_shared_personal for select to authenticated
  using ((select public.kompass_is_admin()) or (person_id = (select public.kompass_person_id()) and (select public.kompass_can(permission))));
create policy kompass_shared_personal_insert on public.kompass_shared_personal for insert to authenticated
  with check ((select public.kompass_is_admin()));
create policy kompass_shared_personal_update on public.kompass_shared_personal for update to authenticated
  using ((select public.kompass_is_admin())) with check ((select public.kompass_is_admin()));
create policy kompass_shared_personal_delete on public.kompass_shared_personal for delete to authenticated
  using ((select public.kompass_is_admin()));

-- Rückmeldungen: eigene anlegen/ändern, wenn erlaubt; der Admin sieht alle
create policy kompass_responses_select on public.kompass_responses for select to authenticated
  using (user_id = (select auth.uid()) or (select public.kompass_is_admin()));
create policy kompass_responses_insert on public.kompass_responses for insert to authenticated
  with check (user_id = (select auth.uid()) and public.kompass_response_allowed(kind, target));
create policy kompass_responses_update on public.kompass_responses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and public.kompass_response_allowed(kind, target));
create policy kompass_responses_delete on public.kompass_responses for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.kompass_is_admin()));

-- ------------------------------------------------------------------ vorgefertigte Rollen

insert into public.kompass_roles (name, description, permissions, sort) values
  ('Mitwirkende', 'Programm und Probenplan sehen, zu Proben zu- oder absagen, eigene Aufgaben abhaken',
    '{konzert.programm,konzert.proben,konzert.aufgaben}', 1),
  ('Orga-Team', 'Wie Mitwirkende, dazu alle Konzert-Aufgaben und die Materialliste',
    '{konzert.programm,konzert.proben,konzert.aufgaben,konzert.team,konzert.material}', 2),
  ('Technik', 'Wie Mitwirkende, dazu die Materialliste',
    '{konzert.programm,konzert.proben,konzert.aufgaben,konzert.material}', 3),
  ('Nur Programm', 'Sieht nur das Programm mit Ablauf', '{konzert.programm}', 4);
