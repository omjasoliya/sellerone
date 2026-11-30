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
