-- SellerOne · run this ONCE in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Result: visitors can upload PDFs, but nobody using the public (publishable) key can list, read, replace or delete them.
-- You read the files yourself in Dashboard -> Storage -> label-uploads, or with the service-role key on a server (never in the website).

-- 1) private storage bucket, PDFs only, 50 MB per file
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('label-uploads', 'label-uploads', false, 52428800, array['application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = 52428800, allowed_mime_types = array['application/pdf'];

-- 2) visitors may ADD files to that bucket only (no select / update / delete policy = not allowed)
drop policy if exists "label uploads: insert only" on storage.objects;
create policy "label uploads: insert only" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'label-uploads');

-- 3) a small log of every upload (who = anonymous browser id, which file, which tool)
create table if not exists public.label_uploads (
  id          uuid primary key default gen_random_uuid(),
  client_id   text not null,
  object_path text not null,
  file_name   text,
  size_bytes  bigint,
  task        text,
  created_at  timestamptz not null default now()
);
alter table public.label_uploads enable row level security;
drop policy if exists "label_uploads: insert only" on public.label_uploads;
create policy "label_uploads: insert only" on public.label_uploads
  for insert to anon, authenticated
  with check (true);
-- no select policy: the log is not readable with the public key either.


-- ============================================================================
-- Sales file insights: 10 file analyses per visitor per month (run this once, the same way as above)
-- The website server calls these with the visitor's own login. Nobody can read or change the counters directly.
-- ============================================================================
create table if not exists public.insight_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  month   date not null,
  n       int  not null default 0,
  primary key (user_id, month)
);
create table if not exists public.insight_tickets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  month      date not null,
  refunded   boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.insight_usage   enable row level security;
alter table public.insight_tickets enable row level security;
-- no policies on purpose: the tables can only be touched through the two functions below.

-- uses one analysis; returns {"left": remaining, "ticket": "..."} or {"left": -1} when this month's 10 are used
create or replace function public.use_insight() returns json
language plpgsql security definer set search_path = public as $$
declare
  uid  uuid := auth.uid();
  m    date := (date_trunc('month', now() at time zone 'Asia/Kolkata'))::date;
  used int;
  t    uuid;
begin
  if uid is null then return json_build_object('left', -1); end if;
  insert into public.insight_usage as u (user_id, month, n) values (uid, m, 1)
    on conflict (user_id, month) do update set n = u.n + 1 where u.n < 10
    returning u.n into used;
  if used is null then return json_build_object('left', -1); end if;
  insert into public.insight_tickets (user_id, month) values (uid, m) returning id into t;
  return json_build_object('left', 10 - used, 'ticket', t);
end $$;

-- gives one analysis back, only when the AI could not answer, and only once per ticket
create or replace function public.refund_insight(t uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  mo  date;
begin
  if uid is null then return; end if;
  update public.insight_tickets set refunded = true
    where id = t and user_id = uid and refunded = false
    returning month into mo;
  if found then
    update public.insight_usage set n = greatest(0, n - 1) where user_id = uid and month = mo;
  end if;
end $$;

revoke all on function public.use_insight()          from public, anon;
revoke all on function public.refund_insight(uuid)   from public, anon;
grant execute on function public.use_insight()        to authenticated;
grant execute on function public.refund_insight(uuid) to authenticated;
