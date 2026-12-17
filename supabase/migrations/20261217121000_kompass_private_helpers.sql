-- Hilfsfunktionen der Zugriffsregeln in ein nicht über die API erreichbares Schema verschieben.
-- Die Regeln (Policies) verweisen intern auf die Funktion selbst und funktionieren weiter.

create schema if not exists kompass_private;
revoke all on schema kompass_private from public, anon;
grant usage on schema kompass_private to authenticated;

alter function public.kompass_is_admin() set schema kompass_private;
alter function public.kompass_permissions() set schema kompass_private;
alter function public.kompass_can(text) set schema kompass_private;
alter function public.kompass_person_id() set schema kompass_private;
alter function public.kompass_response_allowed(text, text) set schema kompass_private;

create or replace function kompass_private.kompass_is_admin()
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

create or replace function kompass_private.kompass_permissions()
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

create or replace function kompass_private.kompass_can(p text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select kompass_private.kompass_is_admin() or p = any (kompass_private.kompass_permissions());
$$;

create or replace function kompass_private.kompass_person_id()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select person_id from public.kompass_members
  where user_id = (select auth.uid()) and active;
$$;

create or replace function kompass_private.kompass_response_allowed(k text, t text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case k
    when 'rsvp' then kompass_private.kompass_can('konzert.proben') and exists (
      select 1 from public.kompass_shared s
      where s.key = 'konzert.proben' and s.data -> 'rehearsals' @> jsonb_build_array(jsonb_build_object('id', t))
    )
    when 'task' then kompass_private.kompass_can('konzert.aufgaben') and exists (
      select 1 from public.kompass_shared_personal p
      where p.person_id = kompass_private.kompass_person_id() and p.key = 'konzert.aufgaben'
        and p.data -> 'tasks' @> jsonb_build_array(jsonb_build_object('id', t))
    )
    else false
  end;
$$;

revoke all on all functions in schema kompass_private from public, anon;
grant execute on all functions in schema kompass_private to authenticated;
