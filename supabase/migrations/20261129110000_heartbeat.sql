-- Lease used to avoid two simulator generations at the same time.
create or replace function public.try_acquire_lock(lock_name text, ttl_seconds int)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  acquired boolean;
begin
  insert into public.job_locks (name, locked_until)
  values (lock_name, now() + make_interval(secs => ttl_seconds))
  on conflict (name) do update
    set locked_until = excluded.locked_until
    where public.job_locks.locked_until < now()
  returning true into acquired;
  return coalesce(acquired, false);
end;
$$;

create or replace function public.release_lock(lock_name text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.job_locks set locked_until = now() - interval '1 second' where name = lock_name;
$$;

revoke all on function public.try_acquire_lock(text, int), public.release_lock(text) from public, anon, authenticated;
grant execute on function public.try_acquire_lock(text, int), public.release_lock(text) to service_role;

-- 5-minute heartbeat: pg_cron calls the Vercel app through pg_net.
-- URL and secret are read from Supabase Vault at run time (secrets
-- "app_url" and "cron_secret"); nothing sensitive is stored in this file.
-- See README → "Desplegar en 15 minutos" for how to create them.
create or replace function public.call_simulate()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_url text;
  secret   text;
begin
  select decrypted_secret into base_url from vault.decrypted_secrets where name = 'app_url';
  select decrypted_secret into secret   from vault.decrypted_secrets where name = 'cron_secret';
  if base_url is null or secret is null then
    raise warning 'call_simulate: vault secrets app_url / cron_secret are missing';
    return null;
  end if;
  return net.http_post(
    url := rtrim(base_url, '/') || '/api/simulate',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 9000
  );
end;
$$;
revoke all on function public.call_simulate() from public, anon, authenticated;

-- cron.schedule with an existing job name updates it, so this is re-runnable.
select cron.schedule('simulate-every-5-min', '*/5 * * * *', 'select public.call_simulate();');

-- Housekeeping: keep 90 days of readings and a week of pg_net responses.
select cron.schedule(
  'prune-old-readings', '17 3 * * *',
  $$delete from public.zone_readings where ts < now() - interval '90 days';
    delete from net._http_response where created < now() - interval '7 days';$$
);
