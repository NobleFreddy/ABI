-- Mitglieder melden sich mit Benutzernamen statt E-Mail an.
-- Intern bekommt jedes Mitgliedskonto eine nie benutzte Adresse <benutzername>@mitglieder.noblefreddy.github.io
-- (es werden keine Mails verschickt). Der Admin meldet sich weiter mit seiner E-Mail an.

alter table public.kompass_members add column username text
  check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,29}$');
create unique index kompass_members_username_key on public.kompass_members (username) where username is not null;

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
    'username', m.username,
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

-- Ersatzweg, falls Supabase Auth die interne Adresse beim normalen Anlegen ablehnt:
-- legt das Konto direkt an (Passwort mit bcrypt wie Supabase Auth). Nur für die Edge Function (Service-Rolle).
create or replace function public.kompass_create_member_user(p_email text, p_password text, p_name text, p_username text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := gen_random_uuid();
  mail text := lower(trim(p_email));
begin
  if mail !~ '^[a-z0-9._-]+@mitglieder\.noblefreddy\.github\.io$' then
    raise exception 'nur interne Mitgliedsadressen';
  end if;
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'created_by', 'kompass'),
    jsonb_build_object('name', p_name, 'username', p_username), now(), now(),
    '', '', '', ''
  );
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (uid::text, uid, jsonb_build_object('sub', uid::text, 'email', mail, 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now());
  return uid;
end;
$$;

revoke all on function public.kompass_create_member_user(text, text, text, text) from public, anon, authenticated;
grant execute on function public.kompass_create_member_user(text, text, text, text) to service_role;
