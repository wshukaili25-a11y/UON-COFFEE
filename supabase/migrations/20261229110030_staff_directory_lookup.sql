-- Public, narrow lookup over the official university staff directory.
-- The table stays closed to anon: callers must search (2+ characters) and get at most 20 rows.
create or replace function public.uon_staff_lookup(p_query text)
returns table (full_name text, job_title text, department text, college text, email text, extension text, office_location text)
language sql
stable
security definer
set search_path = ''
as $$
  with q as (
    select replace(replace(replace(btrim(left(coalesce(p_query, ''), 60)), '\', '\\'), '%', '\%'), '_', '\_') as term
  )
  select s.full_name, s.job_title, s.department, s.college, s.email, s.extension, s.office_location
  from public.uon_staff_directory s, q
  where s.active and s.official
    and char_length(q.term) >= 2
    and (s.full_name ilike '%' || q.term || '%' or s.department ilike '%' || q.term || '%')
  order by (s.full_name ilike '%' || q.term || '%') desc, s.full_name
  limit 20
$$;

revoke all on function public.uon_staff_lookup(text) from public;
grant execute on function public.uon_staff_lookup(text) to anon, authenticated;
