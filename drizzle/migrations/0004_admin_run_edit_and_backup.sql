alter table public.speedruns add column deleted_at timestamptz, add column deleted_by uuid references public.profiles(id) on delete set null, add column deleted_from_status text;
create index speedruns_deleted_by_idx on public.speedruns (deleted_by);
alter table public.speedruns drop constraint speedruns_status_check;
alter table public.speedruns add constraint speedruns_status_check check (status in ('recording','pending','approved','rejected','superseded','deleted'));
alter table public.run_reviews drop constraint run_reviews_action_check;
alter table public.run_reviews add constraint run_reviews_action_check check (action in ('approved','rejected','edited','deleted','restored'));

create or replace function public.admin_edit_speedrun(_run_id uuid, _status text, _total_frames integer, _deaths integer, _note text default null)
returns void language plpgsql security definer set search_path = public as $$
declare _run public.speedruns%rowtype;
begin
  if not ((select public.has_role((select auth.uid()), 'admin')) or (select public.has_role((select auth.uid()), 'moderator'))) then
    raise exception 'not authorized';
  end if;
  if _status not in ('pending','approved','rejected','superseded') then raise exception 'invalid status'; end if;
  if _total_frames is null or _total_frames <= 0 or _deaths is null or _deaths < 0 then raise exception 'invalid values'; end if;
  select * into _run from public.speedruns where id = _run_id for update;
  if not found or _run.status in ('recording','deleted') then raise exception 'run not editable'; end if;
  if _status = 'approved' then
    update public.speedruns set status = 'superseded', review_note = 'استُبدلت بتعديل من المشرف'
      where user_id = _run.user_id and status = 'approved' and id <> _run.id;
  end if;
  update public.speedruns set status = _status, total_frames = _total_frames, deaths = _deaths,
    review_note = nullif(btrim(_note), ''), reviewed_at = now(), reviewed_by = (select auth.uid())
    where id = _run.id;
  insert into public.run_reviews (run_id, reviewer_id, action, note)
    values (_run.id, (select auth.uid()), 'edited', nullif(btrim(_note), ''));
end; $$;

create or replace function public.admin_delete_speedrun(_run_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare _run public.speedruns%rowtype;
begin
  if not ((select public.has_role((select auth.uid()), 'admin')) or (select public.has_role((select auth.uid()), 'moderator'))) then
    raise exception 'not authorized';
  end if;
  select * into _run from public.speedruns where id = _run_id for update;
  if not found or _run.status in ('recording','deleted') then raise exception 'run not deletable'; end if;
  update public.speedruns set status = 'deleted', deleted_from_status = _run.status, deleted_at = now(), deleted_by = (select auth.uid())
    where id = _run.id;
  insert into public.run_reviews (run_id, reviewer_id, action) values (_run.id, (select auth.uid()), 'deleted');
end; $$;

create or replace function public.admin_restore_speedrun(_run_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare _run public.speedruns%rowtype; _target text;
begin
  if not ((select public.has_role((select auth.uid()), 'admin')) or (select public.has_role((select auth.uid()), 'moderator'))) then
    raise exception 'not authorized';
  end if;
  select * into _run from public.speedruns where id = _run_id for update;
  if not found or _run.status <> 'deleted' then raise exception 'run not in backup'; end if;
  _target := coalesce(_run.deleted_from_status, 'pending');
  if _target = 'approved' and exists (select 1 from public.speedruns where user_id = _run.user_id and status = 'approved' and id <> _run.id) then
    _target := 'superseded';
  end if;
  update public.speedruns set status = _target, deleted_from_status = null, deleted_at = null, deleted_by = null where id = _run.id;
  insert into public.run_reviews (run_id, reviewer_id, action) values (_run.id, (select auth.uid()), 'restored');
end; $$;

create or replace function public.admin_purge_speedrun(_run_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare _path text;
begin
  if not (select public.has_role((select auth.uid()), 'admin')) then raise exception 'not authorized'; end if;
  delete from public.speedruns where id = _run_id and status = 'deleted' returning video_path into _path;
  if not found then raise exception 'run not in backup'; end if;
  return _path;
end; $$;

revoke execute on function public.admin_edit_speedrun(uuid,text,integer,integer,text), public.admin_delete_speedrun(uuid), public.admin_restore_speedrun(uuid), public.admin_purge_speedrun(uuid) from public, anon;
grant execute on function public.admin_edit_speedrun(uuid,text,integer,integer,text), public.admin_delete_speedrun(uuid), public.admin_restore_speedrun(uuid), public.admin_purge_speedrun(uuid) to authenticated;