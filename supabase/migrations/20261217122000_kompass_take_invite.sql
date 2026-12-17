-- Einladung atomar einlösen (nur für die Edge Function mit Service-Rolle)
create or replace function public.kompass_take_invite(invite_id uuid)
returns boolean
language sql
security definer
set search_path = ''
as $$
  with u as (
    update public.kompass_invites
    set uses = uses + 1
    where id = invite_id
      and not revoked
      and (expires_at is null or expires_at > now())
      and (max_uses is null or uses < max_uses)
    returning 1
  )
  select exists (select 1 from u);
$$;

revoke all on function public.kompass_take_invite(uuid) from public, anon, authenticated;
grant execute on function public.kompass_take_invite(uuid) to service_role;
