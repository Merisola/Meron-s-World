-- Contact messages and DB-backed rate limits.
--
-- Both tables are service-role only. RLS is enabled and no anon/authenticated
-- policies exist, so the publishable key cannot read or write either table
-- directly. Edge Functions use the admin client (secret key) instead.

create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null,
  email text not null,
  subject text not null default '',
  message text not null,
  ip_hash text,
  user_agent text,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'failed')),
  resend_id text,
  error text
);

comment on table public.contact_messages is
  'Messages submitted through the portfolio contact form. Service-role only.';

create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);

-- Used by the per-IP rate limit.
create index if not exists contact_messages_ip_rate_idx
  on public.contact_messages (ip_hash, created_at desc);

-- Used by the per-email rate limit.
create index if not exists contact_messages_email_rate_idx
  on public.contact_messages (lower(email), created_at desc);

alter table public.contact_messages enable row level security;
revoke all on table public.contact_messages from anon, authenticated;
grant all on table public.contact_messages to service_role;

-- Fixed-window counters. The Edge Functions call consume_rate_limit() and
-- rate_limit_peek(); neither function is executable by anon/authenticated.
create table if not exists public.rate_limits (
  bucket text not null,
  window_start timestamptz not null,
  hits integer not null default 0 check (hits >= 0),
  primary key (bucket, window_start)
);

comment on table public.rate_limits is
  'Fixed-window rate-limit counters. Service-role only; cleaned up hourly.';

create index if not exists rate_limits_window_idx
  on public.rate_limits (window_start);

alter table public.rate_limits enable row level security;
revoke all on table public.rate_limits from anon, authenticated;
grant all on table public.rate_limits to service_role;

create or replace function public.consume_rate_limit(
  p_bucket text,
  p_window_seconds integer,
  p_limit integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window_start timestamptz;
  v_hits integer;
begin
  if p_bucket is null or length(p_bucket) = 0
     or p_window_seconds < 1 or p_limit < 1 then
    return false;
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds
  );

  insert into public.rate_limits (bucket, window_start, hits)
  values (p_bucket, v_window_start, 1)
  on conflict (bucket, window_start)
  do update set hits = public.rate_limits.hits + 1
  returning hits into v_hits;

  return v_hits <= p_limit;
end;
$$;

create or replace function public.rate_limit_peek(
  p_bucket text,
  p_window_seconds integer
)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(max(hits), 0)::integer
  from public.rate_limits
  where bucket = p_bucket
    and window_start = to_timestamp(
      floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds
    );
$$;

revoke all on function public.consume_rate_limit(text, integer, integer)
  from public, anon, authenticated;
revoke all on function public.rate_limit_peek(text, integer)
  from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer)
  to service_role;
grant execute on function public.rate_limit_peek(text, integer)
  to service_role;

-- Cleanup. pg_cron is available on Supabase, but keep the migration usable in
-- environments where it is not installed.
do $$
begin
  create extension if not exists pg_cron with schema extensions;
exception when others then
  raise notice 'pg_cron unavailable; scheduled cleanup was not installed: %', sqlerrm;
end;
$$;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'cleanup-rate-limits',
      '17 * * * *',
      $job$delete from public.rate_limits where window_start < now() - interval '1 day'$job$
    );
    perform cron.schedule(
      'cleanup-contact-messages',
      '23 3 * * *',
      $job$delete from public.contact_messages where created_at < now() - interval '365 days'$job$
    );
  end if;
exception when others then
  raise notice 'pg_cron scheduling skipped: %', sqlerrm;
end;
$$;
