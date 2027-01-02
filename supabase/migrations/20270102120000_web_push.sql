-- UON Hub Web Push: subscriptions store, Vault-backed VAPID config, broadcast helper,
-- triggers for new summaries / WhatsApp groups, and a daily academic-calendar reminder.

-- 1) Storage: one row per device, keyed by a hash of its push endpoint.
create table if not exists public.push_subscriptions(
  endpoint_hash text primary key,
  endpoint      text not null,
  p256dh        text not null,
  auth          text not null,
  session_id    text,
  topics        jsonb not null default '[]'::jsonb,
  college       text,
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);
alter table public.push_subscriptions enable row level security; -- no policies: only the service role (which bypasses RLS) may touch it
create index if not exists push_subscriptions_topics_idx on public.push_subscriptions using gin(topics);

-- Dedupe table so a calendar event is announced once per reminder kind.
create table if not exists public.push_calendar_sent(
  event_id uuid not null,
  kind     text not null,
  sent_at  timestamptz not null default now(),
  primary key(event_id, kind)
);
alter table public.push_calendar_sent enable row level security;

-- 2) Vault helpers. The private key and broadcast secret live in Vault, never in env or the repo.
create or replace function public.uon_web_push_put_secret(p_name text, p_val text)
returns void language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = p_name;
  if v_id is null then perform vault.create_secret(p_val, p_name, 'UON Hub web push');
  else perform vault.update_secret(v_id, p_val, p_name, 'UON Hub web push'); end if;
end; $$;

create or replace function public.uon_web_push_store_config(p_public text, p_private text, p_secret text)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform public.uon_web_push_put_secret('uon_web_push_public_key', p_public);
  perform public.uon_web_push_put_secret('uon_web_push_private_jwk', p_private);
  perform public.uon_web_push_put_secret('uon_web_push_broadcast_secret', p_secret);
end; $$;

create or replace function public.uon_web_push_config()
returns jsonb language sql security definer set search_path='' as $$
  select jsonb_build_object(
    'public_key',      (select decrypted_secret from vault.decrypted_secrets where name='uon_web_push_public_key'),
    'private_jwk',     (select decrypted_secret from vault.decrypted_secrets where name='uon_web_push_private_jwk'),
    'broadcast_secret',(select decrypted_secret from vault.decrypted_secrets where name='uon_web_push_broadcast_secret')
  );
$$;

-- 3) Broadcast helper used by triggers and cron: reads the secret from Vault and calls the edge function.
create or replace function public.uon_web_push_broadcast(p_title text, p_body text, p_url text, p_topic text default null, p_college text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name='uon_web_push_broadcast_secret';
  if v_secret is null or v_secret='' then return; end if;
  perform net.http_post(
    url := 'https://irkhvydgxpseflggbeqq.supabase.co/functions/v1/uon-web-push-v1',
    headers := jsonb_build_object('Content-Type','application/json'),
    body := jsonb_build_object('action','broadcast','secret',v_secret,'title',p_title,'body',p_body,'url',p_url,'topic',p_topic,'college',p_college),
    timeout_milliseconds := 8000
  );
exception when others then return; -- never block the underlying write
end; $$;

-- 4) Triggers: announce a new approved summary / WhatsApp group.
create or replace function public.uon_push_on_summary()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if coalesce(NEW.approved,false) and (TG_OP='INSERT' or not coalesce(OLD.approved,false)) then
    perform public.uon_web_push_broadcast('ملخص جديد في UON Hub', coalesce(NEW.title, NEW.subject, 'أُضيف ملخص جديد'),
      'https://www.uonhub.space/summaries.html', 'summaries', NEW.college);
  end if;
  return NEW;
end; $$;
drop trigger if exists trg_uon_push_summary on public.summaries;
create trigger trg_uon_push_summary after insert or update of approved on public.summaries for each row execute function public.uon_push_on_summary();

create or replace function public.uon_push_on_group()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if coalesce(NEW.approved,false) and (TG_OP='INSERT' or not coalesce(OLD.approved,false)) then
    perform public.uon_web_push_broadcast('مجموعة واتساب جديدة', coalesce(NEW.subject, NEW.course_code, 'أُضيفت مجموعة جديدة'),
      'https://www.uonhub.space/groups.html', 'groups', NEW.college);
  end if;
  return NEW;
end; $$;
drop trigger if exists trg_uon_push_group on public.whatsapp_groups;
create trigger trg_uon_push_group after insert or update of approved on public.whatsapp_groups for each row execute function public.uon_push_on_group();

-- 5) Daily academic-calendar reminder: events starting within 3 days, once each.
create or replace function public.uon_web_push_calendar_run()
returns void language plpgsql security definer set search_path='' as $$
declare r record;
begin
  for r in
    select e.* from public.academic_calendar_events e
    where coalesce(e.active,true)
      and e.start_date between current_date and current_date + 3
      and not exists(select 1 from public.push_calendar_sent s where s.event_id=e.id and s.kind='start-3d')
  loop
    perform public.uon_web_push_broadcast('تذكير: '||coalesce(r.title,'موعد أكاديمي'),
      'يبدأ '||to_char(r.start_date,'YYYY-MM-DD')||coalesce(' — '||nullif(r.description,''),''),
      'https://www.uonhub.space/academic-calendar.html', 'calendar', r.college);
    insert into public.push_calendar_sent(event_id,kind) values(r.id,'start-3d') on conflict do nothing;
  end loop;
end; $$;

-- 6) Lock down: these functions are internal / service-role only, never reachable by anon.
revoke all on function public.uon_web_push_put_secret(text,text) from public, anon, authenticated;
revoke all on function public.uon_web_push_store_config(text,text,text) from public, anon, authenticated;
revoke all on function public.uon_web_push_config() from public, anon, authenticated;
revoke all on function public.uon_web_push_broadcast(text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.uon_web_push_calendar_run() from public, anon, authenticated;
grant execute on function public.uon_web_push_store_config(text,text,text) to service_role;
grant execute on function public.uon_web_push_config() to service_role;

-- 7) Schedule the daily reminder (10:00 Oman = 06:00 UTC).
do $$
begin
  if exists(select 1 from cron.job where jobname='uon_web_push_calendar_daily') then
    perform cron.unschedule('uon_web_push_calendar_daily');
  end if;
  perform cron.schedule('uon_web_push_calendar_daily','0 6 * * *', $cmd$select public.uon_web_push_calendar_run()$cmd$);
end $$;
