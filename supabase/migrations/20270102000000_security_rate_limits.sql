-- Security audit 2027-01-02: overall caps that a visitor cannot reset.

-- 1) Schedule image parser: its per-client limit is keyed by a value the visitor chooses,
--    so add an hourly and a daily cap across all callers.
create or replace function public.uon_public_rate_allow(p_action text, p_target_key text, p_limit integer, p_window_seconds integer)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_action text:=lower(trim(coalesce(p_action,'')));
  v_target text:=nullif(left(trim(coalesce(p_target_key,'')),200),'');
  v_limit integer:=greatest(1,least(coalesce(p_limit,1),1000));
  v_window integer:=greatest(1,least(coalesce(p_window_seconds,60),604800));
  v_hash text:=public.uon_request_client_hash();
  v_count integer;
  v_hour integer;
  v_day integer;
begin
  if v_action !~ '^[a-z0-9_:-]{2,80}$' then raise exception 'invalid_rate_action'; end if;

  if v_action='schedule_image_parse' then
    perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('global|'||v_action,0));
    select count(*) filter (where created_at>now()-interval '1 hour'), count(*)
      into v_hour, v_day
    from public.public_rpc_rate_limits
    where action=v_action and created_at>now()-interval '1 day';
    if v_hour>=60 or v_day>=400 then return false; end if;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_hash||'|'||v_action||'|'||coalesce(v_target,''),0)
  );

  select count(*) into v_count
  from public.public_rpc_rate_limits
  where client_hash=v_hash
    and action=v_action
    and (v_target is null or target_key=v_target)
    and created_at>now()-make_interval(secs=>v_window);

  if v_count>=v_limit then return false; end if;

  insert into public.public_rpc_rate_limits(client_hash,action,target_key)
  values(v_hash,v_action,v_target);

  delete from public.public_rpc_rate_limits
  where created_at<now()-interval '7 days';

  return true;
end;
$function$;

-- 2) Admin password attempts: they are counted per calling server address, so add a
--    cap across all addresses.
create or replace function public.uon_admin_authorized(p_password text)
 returns boolean
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
 v_headers jsonb:=coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
 v_ip text;
 v_hash text;
 v_failures integer;
 v_all_failures integer;
 v_ok boolean;
begin
 v_ip:=split_part(coalesce(v_headers->>'x-forwarded-for',v_headers->>'cf-connecting-ip',v_headers->>'x-real-ip','unknown'),',',1);
 v_hash:=encode(extensions.digest(convert_to(trim(v_ip),'UTF8'),'sha256'),'hex');

 select count(*) filter (where client_hash=v_hash), count(*)
   into v_failures, v_all_failures
 from public.admin_login_attempts
 where success=false and attempted_at>now()-interval '15 minutes';
 if v_failures>=8 or v_all_failures>=40 then return false; end if;

 select exists(
  select 1 from public.admin_passwords
  where coalesce(role,'editor') in ('owner','admin','editor','moderator')
    and (
      (password_sha256 is not null and password_sha256=encode(extensions.digest(convert_to(p_password,'UTF8'),'sha256'),'hex'))
      or (password_hash is not null and password_hash=extensions.crypt(p_password,password_hash))
    )
 ) into v_ok;

 if v_ok then
  delete from public.admin_login_attempts where client_hash=v_hash and success=false;
 else
  insert into public.admin_login_attempts(client_hash,success) values(v_hash,false);
 end if;
 delete from public.admin_login_attempts where attempted_at<now()-interval '7 days';
 return v_ok;
end;
$function$;
