create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  _name text;
begin
  _name := left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), nullif(btrim(new.raw_user_meta_data ->> 'name'), ''), split_part(coalesce(new.email, ''), '@', 1), 'لاعب'), 24);
  if char_length(btrim(_name)) < 2 then _name := 'لاعب'; end if;
  insert into public.profiles (id, display_name) values (new.id, _name);
  return new;
end;
$$;