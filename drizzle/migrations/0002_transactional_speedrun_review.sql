create or replace function public.review_speedrun(_run_id uuid, _action text, _note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  _run public.speedruns%rowtype;
  _existing public.speedruns%rowtype;
begin
  if not (
    (select public.has_role((select auth.uid()), 'admin'))
    or (select public.has_role((select auth.uid()), 'moderator'))
  ) then
    raise exception 'not authorized';
  end if;
  if _action not in ('approved', 'rejected') then
    raise exception 'invalid review action';
  end if;
  select * into _run from public.speedruns where id = _run_id for update;
  if not found or _run.status <> 'pending' then
    raise exception 'run is not pending';
  end if;
  if _action = 'approved' then
    select * into _existing from public.speedruns
      where user_id = _run.user_id and status = 'approved' and id <> _run.id
      limit 1 for update;
    if found and _existing.total_frames <= _run.total_frames then
      raise exception 'player already has a faster approved run';
    end if;
    if found then
      update public.speedruns
        set status = 'superseded', reviewed_at = now(), reviewed_by = (select auth.uid()),
            review_note = 'استُبدلت بنتيجة أسرع معتمدة'
        where id = _existing.id;
    end if;
  end if;
  update public.speedruns
    set status = _action, reviewed_at = now(), reviewed_by = (select auth.uid()), review_note = nullif(btrim(_note), '')
    where id = _run.id;
  insert into public.run_reviews (run_id, reviewer_id, action, note)
    values (_run.id, (select auth.uid()), _action, nullif(btrim(_note), ''));
end;
$$;
revoke execute on function public.review_speedrun(uuid, text, text) from public, anon;
grant execute on function public.review_speedrun(uuid, text, text) to authenticated, service_role;