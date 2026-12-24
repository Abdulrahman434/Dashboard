-- CareInn patient feedback — run once in the Supabase SQL editor, after service_requests.sql and meals.sql.
-- Safe to run again: it only adds what is missing and replaces the functions.
--
-- patient_feedback keeps what patients send from the Feedback button of their screen: answers to a survey, a thank-you
-- card or a complaint. The same survey can be sent once every few hours from one bed (3 unless the hospital changes it in
-- Survey Manager); cards have no limit. A new patient in the bed starts fresh.
-- It also keeps what a patient says about a delivered request or meal: a face, or "not delivered" (rating).
--
-- Devices (anon key) cannot touch the tables. They call functions with their site key and serial, and only a device
-- marked Registered in admin → Device Inventory is answered. Questions, answers and topics are taken from the site's own
-- published list, never from the device. A screen never receives an MRN.

create table if not exists public.patient_feedback (
  id uuid primary key,
  no bigint generated always as identity (start with 1001),
  site text not null,
  place text not null,
  room text not null default '',
  bed text not null default '',
  mrn text not null default '',
  source text not null check (source in ('bedside', 'tv')),
  by_phone boolean not null default false,
  serial text not null,
  kind text not null check (kind in ('survey', 'thanks', 'complaint')),
  option_id text not null default '',  -- a survey: its id in the published list. A card: the topic.
  name_en text not null default '',    -- the survey's or the topic's name, as it was then
  name_ar text not null default '',
  answers jsonb not null default '[]'::jsonb,  -- [{ q_en, q_ar, a_en, a_ar, n, of }]: answer n of "of", the lowest first
  score numeric(3, 2),                 -- 1 (lowest) to 5, the average of the answers
  note text not null default '',
  status text not null default 'New' check (status in ('New', 'In progress', 'Closed')),
  status_at timestamptz not null default now(),
  status_by text,
  created_at timestamptz not null default now()
);
create index if not exists patient_feedback_site_time on public.patient_feedback (site, created_at desc);
create index if not exists patient_feedback_bed on public.patient_feedback (site, place, kind, created_at desc);
alter table public.patient_feedback enable row level security;
revoke all on public.patient_feedback from anon, authenticated;
grant select, update (status) on public.patient_feedback to authenticated;
drop policy if exists "patient feedback read" on public.patient_feedback;
drop policy if exists "patient feedback update" on public.patient_feedback;
create policy "patient feedback read" on public.patient_feedback for select to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());
create policy "patient feedback update" on public.patient_feedback for update to authenticated
  using (public.dashboard_role() = 'super-admin' or site = public.dashboard_org())
  with check (public.dashboard_role() = 'super-admin' or site = public.dashboard_org());

/** When and by whom a card was handled is written here, not by the browser. */
create or replace function public.patient_feedback_changed() returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status then new.status_at := now(); new.status_by := auth.jwt() ->> 'email'; end if;
  return new;
end $$;
drop trigger if exists patient_feedback_changed on public.patient_feedback;
create trigger patient_feedback_changed before update on public.patient_feedback
  for each row execute function public.patient_feedback_changed();

/** Learning only now who was in the bed is not a new patient (as meal_bed_known, meals.sql). */
create or replace function public.feedback_bed_known() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.patient_feedback set mrn = new.mrn where site = new.site and place = new.place and mrn = ''
    and created_at >= greatest(old.since, now() - interval '1 hour');
  return null;
end $$;
drop trigger if exists feedback_bed_known on public.service_beds;
create trigger feedback_bed_known after update on public.service_beds for each row
  when (not old.known and new.known and new.mrn <> '') execute function public.feedback_bed_known();

-- ── What each site asks ──────────────────────────────────────────────────────
/** What a site asks until it changes anything. Made by scripts/feedback-default-sql.mjs from the dashboard's own code. */
create or replace function public.feedback_default() returns jsonb language sql immutable as
$fb$ select '{"updated_at":"","options":[{"id":"fo-stay","type":"survey","name":{"en":"How Was Your Day?","ar":"كيف كان يومك؟"},"subtitle":{"en":"3 quick questions","ar":"3 أسئلة سريعة"},"icon":"preset:smile","survey":{"welcome":null,"questions":[{"en":"How clean is your room today?","ar":"كيف تقيّم نظافة غرفتك اليوم؟","emoji":false,"scale":"quality","options":{"en":["Poor","Fair","Good","Very good","Excellent"],"ar":["ضعيف","مقبول","جيد","جيد جداً","ممتاز"]}},{"en":"How well did our team explain your care?","ar":"كيف تقيّم شرح الفريق لخطة علاجك؟","emoji":false,"scale":"quality","options":{"en":["Poor","Fair","Good","Very good","Excellent"],"ar":["ضعيف","مقبول","جيد","جيد جداً","ممتاز"]}},{"en":"How was your food today?","ar":"كيف تقيّم وجباتك اليوم؟","emoji":false,"scale":"quality","options":{"en":["Poor","Fair","Good","Very good","Excellent"],"ar":["ضعيف","مقبول","جيد","جيد جداً","ممتاز"]}}],"thanks":{"title":{"en":"Thank You","ar":"شكراً لك"},"message":{"en":"Your answers go to the patient experience team.","ar":"تصل إجاباتك إلى فريق تجربة المريض."}}}},{"id":"fo-patient-experience","type":"survey","name":{"en":"Patient Experience Survey","ar":"استبيان تجربة المريض"},"subtitle":{"en":"Takes about 3 minutes","ar":"يستغرق حوالي 3 دقائق"},"icon":"preset:clipboard","survey":{"welcome":{"title":{"en":"Share Your Experience","ar":"شاركنا تجربتك"},"message":{"en":"Your feedback helps us improve the quality of care we provide. This survey will take approximately 3 minutes to complete.","ar":"ملاحظاتك تساعدنا في تحسين جودة الرعاية التي نقدمها. سيستغرق هذا الاستبيان حوالي 3 دقائق لإكماله."}},"questions":[{"en":"How satisfied are you with the overall quality of care you received?","ar":"ما مدى رضاك عن جودة الرعاية الشاملة التي تلقيتها؟","emoji":false,"scale":"satisfaction","options":{"en":["Extremely Dissatisfied","Dissatisfied","Neutral","Satisfied","Extremely Satisfied"],"ar":["غير راضٍ تماماً","غير راضٍ","محايد","راضٍ","راضٍ تماماً"]}},{"en":"How would you rate the responsiveness of our nursing staff?","ar":"كيف تقيّم سرعة استجابة طاقم التمريض لدينا؟","emoji":false,"scale":"quality","options":{"en":["Very Poor","Poor","Average","Good","Excellent"],"ar":["سيء جداً","سيء","متوسط","جيد","ممتاز"]}},{"en":"The cleanliness of my room was maintained to a high standard.","ar":"تم الحفاظ على نظافة غرفتي بمعيار عالٍ.","emoji":false,"scale":"agreement","options":{"en":["Strongly Disagree","Disagree","Neutral","Agree","Strongly Agree"],"ar":["أعارض بشدة","أعارض","محايد","أوافق","أوافق بشدة"]}},{"en":"How would you rate the quality of food and meals provided?","ar":"كيف تقيم جودة الطعام والوجبات المقدمة؟","emoji":false,"scale":"quality","options":{"en":["Very Poor","Poor","Average","Good","Excellent"],"ar":["سيء جداً","سيء","متوسط","جيد","ممتاز"]}},{"en":"The medical staff communicated clearly about my treatment and medications.","ar":"تواصل الطاقم الطبي بوضوح بشأن علاجي والأدوية.","emoji":false,"scale":"agreement","options":{"en":["Strongly Disagree","Disagree","Neutral","Agree","Strongly Agree"],"ar":["أعارض بشدة","أعارض","محايد","أوافق","أوافق بشدة"]}},{"en":"How satisfied were you with the pain management during your stay?","ar":"ما مدى رضاك عن إدارة الألم أثناء إقامتك؟","emoji":false,"scale":"satisfaction","options":{"en":["Extremely Dissatisfied","Dissatisfied","Neutral","Satisfied","Extremely Satisfied"],"ar":["غير راضٍ تماماً","غير راضٍ","محايد","راضٍ","راضٍ تماماً"]}},{"en":"Overall, how was your experience with us?","ar":"بشكل عام، كيف كانت تجربتك معنا؟","emoji":true,"scale":"emoji","options":{"en":["😞","🙁","😐","🙂","😊"],"ar":["😞","🙁","😐","🙂","😊"]}}],"thanks":{"title":{"en":"Thank You!","ar":"شكراً لك!"},"message":{"en":"We appreciate you taking the time to share your feedback. Your responses will help us continue to improve our services and patient care.","ar":"نقدر وقتك في مشاركة ملاحظاتك. ستساعدنا إجاباتك في الاستمرار في تحسين خدماتنا ورعاية المرضى."}}}}],"every_hours":3,"thanks":{"on":true,"topics":[{"id":"nursing","en":"Nursing team","ar":"فريق التمريض"},{"id":"doctor","en":"My doctor","ar":"الطبيب المعالج"},{"id":"food","en":"Food service","ar":"خدمة الطعام"},{"id":"room","en":"Room & cleaning","ar":"الغرفة والنظافة"},{"id":"hospital","en":"The whole hospital","ar":"المستشفى كله"}]},"complaints":{"on":true,"topics":[{"id":"nursing","en":"Nursing care","ar":"الرعاية التمريضية"},{"id":"medical","en":"Medical staff","ar":"الكادر الطبي"},{"id":"food","en":"Food service","ar":"خدمة الطعام"},{"id":"room","en":"Room & cleaning","ar":"الغرفة والنظافة"},{"id":"wait","en":"Wait time","ar":"وقت الانتظار"},{"id":"other","en":"Other","ar":"أخرى"}]}}'::jsonb $fb$;

/** What the site asks now: its published list (Survey Manager), with the defaults for what it has not set. */
create or replace function public.feedback_config(p_site text) returns jsonb
language sql stable security definer set search_path = public as $$
  select public.feedback_default() || coalesce((select m.payload -> 'settings' -> 'feedback' from public.moments_published m
    where m.site = p_site and coalesce(m.payload -> 'settings' -> 'feedback' ->> 'updated_at', '') <> ''), '{}'::jsonb)
$$;

/** Until when each survey waits before this bed may answer it again: { survey id: time }. Nothing listed: it can now. */
create or replace function public.feedback_waits(p_site text, b public.service_beds) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(x.option_id, x.again), '{}'::jsonb) from (
    select f.option_id, max(f.created_at) + make_interval(mins => (coalesce((public.feedback_config(p_site) ->> 'every_hours')::numeric, 3) * 60)::int) as again
    from public.patient_feedback f
    where f.site = p_site and f.kind = 'survey' and f.created_at > now() - interval '8 days'
      and ((f.place = b.place and f.created_at >= b.since) or (b.mrn <> '' and f.mrn = b.mrn))
    group by f.option_id) x
  where x.again > now()
$$;

revoke all on function public.patient_feedback_changed(), public.feedback_bed_known(), public.feedback_default(),
  public.feedback_config(text), public.feedback_waits(text, public.service_beds) from public, anon, authenticated;

-- ── Device calls ─────────────────────────────────────────────────────────────
/** What this screen may send now. p_mrn, p_room, p_bed: as in service_requests_list. */
create or replace function public.feedback_state(p_key text, p_serial text, p_mrn text default null,
  p_room text default null, p_bed text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; b public.service_beds;
begin
  select * into d from public.service_device(p_key, p_serial, p_room, p_bed);
  b := public.service_bed(d.site, d.place, p_mrn);
  return jsonb_build_object('site', d.site, 'now', now(), 'wait', public.feedback_waits(d.site, b));
end $$;

/** Sends one survey, thank-you card or complaint. p_id is made on the device, so sending again after a lost answer never
 *  makes a second one. p_answers: for each question, which answer, from 1. Returns feedback_state. */
create or replace function public.feedback_send(p_key text, p_serial text, p_id uuid, p_kind text, p_option text, p_source text,
  p_answers int[] default null, p_note text default '', p_by_phone boolean default false, p_mrn text default null,
  p_room text default null, p_bed text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d record; b public.service_beds; c jsonb; o jsonb; q jsonb; given jsonb := '[]'::jsonb; total numeric := 0; n int; k int; card jsonb;
  words text := left(btrim(coalesce(p_note, '')), 1000);
begin
  select * into d from public.service_device(p_key, p_serial, p_room, p_bed);
  b := public.service_bed(d.site, d.place, p_mrn); -- also keeps two screens of one bed from sending at the same moment
  if exists (select 1 from public.patient_feedback where id = p_id) then
    return jsonb_build_object('site', d.site, 'now', now(), 'wait', public.feedback_waits(d.site, b));
  end if;
  if (select count(*) from public.patient_feedback where serial = p_serial and created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'Too much feedback from this device' using errcode = '54000';
  end if;
  c := public.feedback_config(d.site);
  if p_kind = 'survey' then
    select x into o from jsonb_array_elements(c -> 'options') x where x ->> 'id' = p_option and x ->> 'type' = 'survey';
    n := coalesce(jsonb_array_length(o -> 'survey' -> 'questions'), 0);
    if n = 0 or n is distinct from array_length(p_answers, 1) then
      raise exception 'This survey is no longer available' using errcode = 'P0002';
    end if;
    if public.feedback_waits(d.site, b) ? p_option then
      raise exception 'This survey was answered a short while ago' using errcode = 'P0001', hint = 'wait';
    end if;
    for i in 1 .. n loop
      q := o -> 'survey' -> 'questions' -> (i - 1);
      k := jsonb_array_length(q -> 'options' -> 'en');
      if p_answers[i] is null or p_answers[i] < 1 or p_answers[i] > k then raise exception 'Unknown answer' using errcode = 'P0002'; end if;
      given := given || jsonb_build_object('q_en', q ->> 'en', 'q_ar', q ->> 'ar', 'a_en', q -> 'options' -> 'en' ->> (p_answers[i] - 1),
        'a_ar', q -> 'options' -> 'ar' ->> (p_answers[i] - 1), 'n', p_answers[i], 'of', k);
      total := total + case when k > 1 then 1 + 4.0 * (p_answers[i] - 1) / (k - 1) else 5 end;
    end loop;
    insert into public.patient_feedback (id, site, place, room, bed, mrn, source, by_phone, serial, kind, option_id, name_en, name_ar, answers, score, note)
    values (p_id, d.site, d.place, d.room, d.bed, b.mrn, p_source, coalesce(p_by_phone, false), p_serial, 'survey', p_option,
      o -> 'name' ->> 'en', o -> 'name' ->> 'ar', given, total / n, words) on conflict (id) do nothing;
  elsif p_kind in ('thanks', 'complaint') then
    card := c -> case p_kind when 'thanks' then 'thanks' else 'complaints' end;
    if card ->> 'on' is distinct from 'true' then raise exception 'This is switched off' using errcode = 'P0002'; end if;
    select x into o from jsonb_array_elements(card -> 'topics') x where x ->> 'id' = p_option;
    if o is null then raise exception 'This topic is no longer available' using errcode = 'P0002'; end if;
    insert into public.patient_feedback (id, site, place, room, bed, mrn, source, by_phone, serial, kind, option_id, name_en, name_ar, note)
    values (p_id, d.site, d.place, d.room, d.bed, b.mrn, p_source, coalesce(p_by_phone, false), p_serial, p_kind, p_option,
      o ->> 'en', o ->> 'ar', words) on conflict (id) do nothing;
  else
    raise exception 'Unknown feedback' using errcode = 'P0002';
  end if;
  return jsonb_build_object('site', d.site, 'now', now(), 'wait', public.feedback_waits(d.site, b));
end $$;

/** What the patient says about a delivered request (p_kind 'service') or meal ('meal'): p_score 1 (sad) to 5 (happy), or
 *  p_received false. Once per delivery; staff who send it again (a new status) get a new answer. */
create or replace function public.delivery_rate(p_key text, p_serial text, p_kind text, p_id uuid, p_received boolean, p_score int,
  p_source text, p_mrn text default null, p_room text default null, p_bed text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare d record; b public.service_beds; r jsonb; n int;
begin
  select * into d from public.service_device(p_key, p_serial, p_room, p_bed);
  if coalesce(p_received, true) and coalesce(p_score, 0) not between 1 and 5 then raise exception 'Unknown answer' using errcode = 'P0002'; end if;
  b := public.service_bed(d.site, d.place, p_mrn);
  r := jsonb_strip_nulls(jsonb_build_object('received', coalesce(p_received, true), 'score', case when coalesce(p_received, true) then p_score end, 'at', now(), 'source', p_source));
  if p_kind = 'service' then
    update public.service_requests q set rating = r where q.id = p_id and q.site = d.site and q.rating is null
      and (q.place = d.place or (b.mrn <> '' and q.mrn = b.mrn))
      and q.status = (select menu -> 'workflow' -> -1 ->> 'status' from public.services_published where site = d.site);
  else
    update public.meal_orders q set rating = r where q.id = p_id and q.site = d.site and q.rating is null
      and (q.place = d.place or (b.mrn <> '' and q.mrn = b.mrn)) and q.status = 'Delivered';
  end if;
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.feedback_state(text, text, text, text, text),
  public.feedback_send(text, text, uuid, text, text, text, int[], text, boolean, text, text, text),
  public.delivery_rate(text, text, text, uuid, boolean, int, text, text, text, text) from public;
grant execute on function public.feedback_state(text, text, text, text, text),
  public.feedback_send(text, text, uuid, text, text, text, int[], text, boolean, text, text, text),
  public.delivery_rate(text, text, text, uuid, boolean, int, text, text, text, text) to anon, authenticated;

-- Live for the dashboard.
do $$ begin alter publication supabase_realtime add table public.patient_feedback; exception when duplicate_object then null; end $$;
