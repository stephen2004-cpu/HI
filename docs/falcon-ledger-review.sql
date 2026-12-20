-- Optional server-side integrity check for review, outside auto-applied migrations.
-- Verifies ledger arithmetic within the existing workspace revision transaction.
-- Does not attest that a client actually worked. Keep the workspace RLS policies.
create or replace function public.lbd_check_falcon()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  game jsonb := new.preferences->'falcon';
  entries jsonb;
  earned bigint;
  balance bigint;
  unique_count bigint;
  valid boolean;
begin
  if game is null then return new; end if;
  if tg_op='UPDATE' and game=old.preferences->'falcon' then return new; end if;
  entries := game->'log';
  if jsonb_typeof(entries) is distinct from 'array' then
    raise exception 'Missing Falcon ledger' using errcode='23514';
  end if;
  select sum((e->>'xp')::integer),sum((e->>'coins')::integer),
         count(distinct e->>'id'),
         bool_and(coalesce(
           length(e->>'id')>0 and (e->>'xp')::integer>=0 and
           case
             when e->>'id'='start' then e->>'coins'='50' and e->>'xp'='0'
             when e->>'id'='welcome' then e->>'coins'='0' and e->>'xp'='25'
             when left(e->>'id',2)='c:' then e->>'coins'='1' and e->>'xp'='1'
             when left(e->>'id',2) in ('t:','h:') then e->>'coins'='5' and e->>'xp'='5'
             when left(e->>'id',2) in ('w:','s:') then e->>'coins'='50' and e->>'xp'='25'
             when left(e->>'id',2)='f:' then (e->>'coins')::integer between 0 and (e->>'xp')::integer
             else e->>'xp'='0' and (e->>'coins')::integer in (0,-5,-20,-50,-80,-150,-250,-800,-400,-1000,-1500,-3000)
           end,false))
    into earned,balance,unique_count,valid from jsonb_array_elements(entries) e;
  if valid is not true or unique_count<>jsonb_array_length(entries)
    or not (entries @> '[{"id":"start"}]'::jsonb)
    or balance<0 or balance is distinct from (game->>'coins')::bigint
    or earned is distinct from (game->>'total')::bigint then
    raise exception 'Invalid Falcon ledger' using errcode='23514';
  end if;
  return new;
end;
$$;
create or replace trigger lbd_falcon_integrity before insert or update of preferences
on public.lbd_workspaces for each row execute function public.lbd_check_falcon();
