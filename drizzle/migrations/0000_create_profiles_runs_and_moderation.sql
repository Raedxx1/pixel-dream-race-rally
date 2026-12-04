create type public.app_role as enum ('admin', 'moderator', 'user');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'لاعب',
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint display_name_length check (char_length(btrim(display_name)) between 2 and 24)
);
grant select on public.profiles to anon, authenticated;
grant update (display_name, avatar_path, updated_at) on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;
create policy "Public player profiles are visible" on public.profiles for select to anon, authenticated using (true);
create policy "Players update their own profile" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);
grant select on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;
create policy "Users read their own roles" on public.user_roles for select to authenticated
  using ((select auth.uid()) = user_id);

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and role = _role
  )
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create table public.speedruns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'recording' check (status in ('recording', 'pending', 'approved', 'rejected', 'superseded')),
  total_frames integer,
  deaths integer,
  video_path text,
  game_version text not null default '1',
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete set null,
  review_note text,
  constraint valid_finished_run check (
    (status = 'recording' and total_frames is null)
    or (status <> 'recording' and total_frames > 0 and deaths >= 0 and video_path is not null and submitted_at is not null)
  )
);
grant select on public.speedruns to anon, authenticated;
grant all on public.speedruns to service_role;
alter table public.speedruns enable row level security;
create policy "Approved runs are public" on public.speedruns for select to anon using (status = 'approved');
create policy "Owners and moderators read runs" on public.speedruns for select to authenticated
  using ((select auth.uid()) = user_id or (select public.has_role((select auth.uid()), 'admin')) or (select public.has_role((select auth.uid()), 'moderator')));
create unique index speedruns_one_approved_per_user on public.speedruns(user_id) where status = 'approved';
create index speedruns_leaderboard_idx on public.speedruns(status, total_frames asc);
create index speedruns_owner_idx on public.speedruns(user_id, created_at desc);
create index speedruns_review_queue_idx on public.speedruns(status, submitted_at asc);

create table public.run_segments (
  run_id uuid not null references public.speedruns(id) on delete cascade,
  level_index integer not null,
  level_id text not null,
  input_rle jsonb not null,
  finish_frame integer not null check (finish_frame > 0),
  deaths integer not null check (deaths >= 0),
  final_hash text not null,
  primary key (run_id, level_index)
);
grant select on public.run_segments to authenticated;
grant all on public.run_segments to service_role;
alter table public.run_segments enable row level security;
create policy "Owners and moderators read replay segments" on public.run_segments for select to authenticated
  using (exists (
    select 1 from public.speedruns r
    where r.id = run_id and (
      r.user_id = (select auth.uid())
      or (select public.has_role((select auth.uid()), 'admin'))
      or (select public.has_role((select auth.uid()), 'moderator'))
    )
  ));

create table public.run_reviews (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.speedruns(id) on delete cascade,
  reviewer_id uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in ('approved', 'rejected')),
  note text,
  created_at timestamptz not null default now()
);
grant select on public.run_reviews to authenticated;
grant all on public.run_reviews to service_role;
alter table public.run_reviews enable row level security;
create policy "Moderators read review history" on public.run_reviews for select to authenticated
  using ((select public.has_role((select auth.uid()), 'admin')) or (select public.has_role((select auth.uid()), 'moderator')));
create index run_reviews_run_idx on public.run_reviews(run_id, created_at desc);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(new.email, 'لاعب'), '@', 1), 'لاعب'), 24)
  );
  return new;
end;
$$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create policy "Players upload their run videos" on storage.objects for insert to authenticated
  with check (bucket_id = 'run-videos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Owners and moderators read run videos" on storage.objects for select to authenticated
  using (bucket_id = 'run-videos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select public.has_role((select auth.uid()), 'admin'))
    or (select public.has_role((select auth.uid()), 'moderator'))
  ));
create policy "Players upload their avatars" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Players update their avatars" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Players delete their avatars" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);