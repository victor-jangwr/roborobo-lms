-- ════════════════════════════════════════════════════════════════
-- 로보로보 LMS · 보안 강화 (2026-12 추가)
-- setup.sql 을 실행한 뒤 이 파일 전체를 SQL Editor 에 붙여 넣고 Run. 여러 번 실행해도 괜찮아요.
--
--  1. 설정(권한·결제 키)·강사 정보·학기·상품은 원장만 바꿀 수 있어요   → 선생님이 스스로 권한을 올리는 것 차단
--  2. 출결 태블릿은 출결에 필요한 것만 읽고, 출결·보강·문자만 쓸 수 있어요 → 태블릿을 누가 가져가도 상담·결제 정보 안전
--  3. '원장만 보기' 상담은 서버에서도 원장·작성자·열람 권한 받은 선생님만 → 화면을 우회해도 못 봄
--  4. 1:1·그룹 대화는 그 대화방 사람만 읽을 수 있어요
--  5. 학원 코드 무차별 대입 차단 (5번 틀리면 1시간 잠김), 새 코드는 더 길고 예측 불가능하게
--  6. 학생 PIN 대입 차단 강화 (틀릴수록 더 오래 잠김 + 학원 전체 시도 횟수 제한)
--  7. 학생 저장 데이터 크기·반 검사, 한 항목 최대 크기 제한 (서버를 데이터로 가득 채우는 공격 방지)
-- ════════════════════════════════════════════════════════════════

-- ── 도우미 함수 ───────────────────────────────────────────
create or replace function lms_my_teacher() returns text language sql stable security definer set search_path = public as
$$ select teacher_id from lms_members where user_id = auth.uid() $$;

-- 선생님 권한 계산 (화면의 perms.ts 와 같은 규칙: 개별 조정 > 역할 묶음)
create or replace function lms_teacher_can(p text) returns boolean language plpgsql stable security definer set search_path = public as $$
declare tid text := lms_my_teacher(); t jsonb; ov text; r text; preset jsonb;
begin
  if tid is null then return false; end if;
  select data into t from lms_records where branch_id = lms_my_branch() and kind = 'teachers' and id = tid;
  if t is null then return false; end if;
  ov := t->'permOverrides'->>p;
  if ov is not null then return ov = 'true'; end if;
  r := coalesce(t->>'permRole', 'teacher');
  select data->'permPresets'->r into preset from lms_records where branch_id = lms_my_branch() and kind = 'settings' and id = 'main';
  if preset is null or jsonb_typeof(preset) <> 'array' then
    preset := case r
      when 'lead'  then '["students.view","classes.all","attendance.all","makeup.all","consult.all","stats"]'::jsonb
      when 'staff' then '["students.view","students.edit","contacts.all","classes.all","classes.enroll","attendance.all","makeup.all","consult.all","notice"]'::jsonb
      else '[]'::jsonb end;
  end if;
  return preset ? p;
end $$;

-- 대화방 멤버인지
create or replace function lms_in_channel(ch jsonb) returns boolean language sql stable security definer set search_path = public as
$$ select ch is not null and (ch->'members' = '"all"'::jsonb or coalesce(ch->'members' ? lms_my_teacher(), false)) $$;

-- 읽을 수 있는 항목
create or replace function lms_rec_visible(k text, d jsonb) returns boolean language plpgsql stable security definer set search_path = public as $$
declare r text := lms_my_role();
begin
  if r = 'owner' then return true; end if;
  if r = 'kiosk' then
    return k in ('students', 'classes', 'enrollments', 'attendances', 'makeups', 'terms', 'settings', 'teachers', 'sms');
  end if;
  if r = 'teacher' then
    if k in ('payments', 'discountRules', 'studentDiscounts') then return false; end if;
    if k = 'consults' and coalesce(d->>'ownerOnly', 'false') = 'true' then
      return d->>'teacherId' = lms_my_teacher() or lms_teacher_can('consult.private');
    end if;
    if k = 'channels' then return lms_in_channel(d); end if;
    if k = 'messages' then
      return lms_in_channel((select c.data from lms_records c where c.branch_id = lms_my_branch() and c.kind = 'channels' and c.id = d->>'channelId'));
    end if;
    return true;
  end if;
  return false;
end $$;

-- 쓸 수 있는 항목
create or replace function lms_rec_writable(k text, d jsonb) returns boolean language plpgsql stable security definer set search_path = public as $$
declare r text := lms_my_role();
begin
  if pg_column_size(d) > 6000000 then return false; end if;              -- 한 항목 최대 약 6MB
  if r = 'owner' then return true; end if;
  if r = 'kiosk' then return k in ('attendances', 'makeups', 'sms', 'reads'); end if;
  if r = 'teacher' then
    if k in ('payments', 'discountRules', 'studentDiscounts', 'settings', 'teachers', 'terms', 'products') then return false; end if;
    if k = 'consults' and coalesce(d->>'ownerOnly', 'false') = 'true' then
      return d->>'teacherId' = lms_my_teacher() or lms_teacher_can('consult.private');
    end if;
    if k = 'messages' then
      return lms_in_channel((select c.data from lms_records c where c.branch_id = lms_my_branch() and c.kind = 'channels' and c.id = d->>'channelId'));
    end if;
    return true;
  end if;
  return false;
end $$;

-- ── lms_records 권한 다시 만들기 ─────────────────────────────
drop policy if exists rc_all on lms_records;
drop policy if exists rc_sel on lms_records;
drop policy if exists rc_ins on lms_records;
drop policy if exists rc_upd on lms_records;
drop policy if exists rc_del on lms_records;
create policy rc_sel on lms_records for select
  using (branch_id = lms_my_branch() and lms_rec_visible(kind, data));
create policy rc_ins on lms_records for insert
  with check (branch_id = lms_my_branch() and lms_rec_writable(kind, data));
create policy rc_upd on lms_records for update
  using (branch_id = lms_my_branch() and lms_rec_visible(kind, data) and lms_rec_writable(kind, data))
  with check (branch_id = lms_my_branch() and lms_rec_writable(kind, data));
create policy rc_del on lms_records for delete
  using (branch_id = lms_my_branch() and (
    lms_my_role() = 'owner'
    or (lms_my_role() = 'kiosk' and kind in ('attendances', 'makeups'))
    or (lms_my_role() = 'teacher' and kind not in ('students', 'classes', 'payments', 'discountRules', 'studentDiscounts', 'invoices', 'settings', 'teachers', 'terms', 'products')
        and lms_rec_visible(kind, data) and lms_rec_writable(kind, data))));

-- ── 학원 코드: 새 코드는 길고 예측 불가능하게, 틀린 시도는 잠금 ─────────────
-- Supabase 는 pgcrypto(gen_random_bytes)를 extensions 구역에 둬요 → 그 구역도 찾아보게
create or replace function lms_new_code(n int) returns text language sql volatile set search_path = public, extensions as $$
  select string_agg(substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', (get_byte(b, i) % 32) + 1, 1), '')
    from (select gen_random_bytes(n) b) x, generate_series(0, n - 1) i
$$;
alter table lms_branches alter column join_code set default lms_new_code(8);

create table if not exists lms_join_fails (
  user_id uuid primary key, n int not null default 0, until timestamptz, updated_at timestamptz not null default now()
);
alter table lms_join_fails enable row level security;   -- 정책 없음: 함수로만 접근

-- 실패도 기록되게 예외(raise) 대신 {error} 로 돌려줘요 (화면이 error 를 오류로 보여줌)
create or replace function lms_join_branch(p_code text, p_name text, p_role text default 'teacher') returns json language plpgsql security definer set search_path = public as $$
declare bid uuid; f lms_join_fails; code text := upper(trim(coalesce(p_code, '')));
begin
  if auth.uid() is null then return json_build_object('error', '로그인이 필요해요'); end if;
  if exists (select 1 from lms_members where user_id = auth.uid()) then return json_build_object('error', '이미 학원에 속한 계정이에요'); end if;
  select * into f from lms_join_fails where user_id = auth.uid();
  if f.until is not null and f.until > now() then
    return json_build_object('error', '코드를 여러 번 틀려서 잠시 잠겼어요. 1시간 뒤에 다시 시도하거나 원장님께 코드를 다시 받아 주세요.');
  end if;
  if p_role = 'owner' then
    select id into bid from lms_branches where owner_code = code;
    if bid is not null and exists (select 1 from lms_members where branch_id = bid and role = 'owner') then
      return json_build_object('error', '이미 점주가 등록된 지점이에요');
    end if;
  elsif p_role in ('teacher', 'kiosk') then
    select id into bid from lms_branches where join_code = code;
  else
    return json_build_object('error', '역할이 올바르지 않아요');
  end if;
  if bid is null then
    insert into lms_join_fails (user_id, n) values (auth.uid(), 1)
      on conflict (user_id) do update set n = lms_join_fails.n + 1, updated_at = now(),
        until = case when lms_join_fails.n + 1 >= 5 then now() + interval '1 hour' else null end;
    return json_build_object('error', '코드를 찾을 수 없어요. 대소문자·숫자를 다시 확인해 주세요.');
  end if;
  delete from lms_join_fails where user_id = auth.uid();
  insert into lms_members (user_id, branch_id, role, email, name) values (auth.uid(), bid, p_role, auth.jwt()->>'email', p_name);
  return lms_me();
end $$;

-- 원장: 학원 코드 새로 만들기 (코드가 밖으로 새었을 때)
create or replace function lms_rotate_join_code() returns text language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if lms_my_role() <> 'owner' then raise exception '원장만 바꿀 수 있어요'; end if;
  c := lms_new_code(8);
  update lms_branches set join_code = c where id = lms_my_branch();
  return c;
end $$;

-- 본사: 점주 초대 코드도 같은 방식으로
create or replace function lms_hq_create_branch(p_name text, p_region text, p_contract jsonb) returns json language plpgsql security definer set search_path = public as $$
declare oid uuid; b lms_branches;
begin
  select org_id into oid from lms_hq_members where user_id = auth.uid() limit 1;
  if oid is null then raise exception '본사 관리자만 지점을 만들 수 있어요'; end if;
  insert into lms_branches (name, org_id, kind, region, owner_code)
  values (p_name, oid, 'franchise', p_region, lms_new_code(10)) returning * into b;
  insert into lms_contracts (branch_id, org_id, data) values (b.id, oid, p_contract);
  return json_build_object('id', b.id, 'name', b.name, 'owner_code', b.owner_code);
end $$;

-- ── 학생 접속: PIN 대입 차단 강화 ─────────────────────────────
create table if not exists lms_learn_branch_fails (
  branch_id uuid primary key, n int not null default 0, window_start timestamptz not null default now(), locked_until timestamptz
);
alter table lms_learn_branch_fails enable row level security;   -- 정책 없음: 함수로만 접근
-- 이름별: 5번 틀리면 10분, 10번 1시간, 15번 이상 하루 잠김 (맞히면 초기화)
-- 학원 전체: 10분 동안 80번 넘게 틀리면 5분 동안 새 시도를 받지 않음 (이름 바꿔 가며 대입하는 것 차단)
create or replace function lms_learn_login(p_branch uuid, p_name text, p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare f lms_learn_fails; g lms_learn_branch_fails; sid text; t uuid; nm text := left(trim(coalesce(p_name, '')), 40);
begin
  select * into g from lms_learn_branch_fails where branch_id = p_branch;
  if g.locked_until is not null and g.locked_until > now() then
    return json_build_object('ok', false, 'msg', '지금 로그인 시도가 너무 많아요. 5분 뒤에 다시 해 주세요.');
  end if;
  select * into f from lms_learn_fails where branch_id = p_branch and name = nm;
  if f.until is not null and f.until > now() then
    return json_build_object('ok', false, 'msg', 'PIN을 여러 번 틀려서 잠시 잠겼어요. 선생님께 말씀해 주세요.');
  end if;
  select id into sid from lms_records where branch_id = p_branch and kind = 'students'
    and data->>'name' = nm and data->>'code' = trim(coalesce(p_pin, '')) and coalesce(data->>'status', '') <> 'left' limit 1;
  if sid is null then
    -- 학원 전체 실패 수 (10분 창)
    insert into lms_learn_branch_fails (branch_id, n, window_start) values (p_branch, 1, now())
      on conflict (branch_id) do update set
        n = case when lms_learn_branch_fails.window_start < now() - interval '10 minutes' then 1 else lms_learn_branch_fails.n + 1 end,
        window_start = case when lms_learn_branch_fails.window_start < now() - interval '10 minutes' then now() else lms_learn_branch_fails.window_start end,
        locked_until = case when lms_learn_branch_fails.window_start >= now() - interval '10 minutes' and lms_learn_branch_fails.n + 1 >= 80
                            then now() + interval '5 minutes' else lms_learn_branch_fails.locked_until end;
    if not exists (select 1 from lms_records where branch_id = p_branch and kind = 'students' and data->>'name' = nm and coalesce(data->>'status', '') <> 'left') then
      return json_build_object('ok', false, 'msg', '이 이름의 학생을 찾지 못했어요. 이름을 다시 확인해 주세요.');
    end if;
    insert into lms_learn_fails (branch_id, name, n) values (p_branch, nm, 1)
      on conflict (branch_id, name) do update set n = lms_learn_fails.n + 1,
        until = case when lms_learn_fails.n + 1 >= 15 then now() + interval '1 day'
                     when lms_learn_fails.n + 1 >= 10 then now() + interval '1 hour'
                     when lms_learn_fails.n + 1 >= 5 then now() + interval '10 minutes' else null end;
    return json_build_object('ok', false, 'msg', 'PIN이 맞지 않아요.');
  end if;
  delete from lms_learn_fails where branch_id = p_branch and name = nm;
  delete from lms_learn_tokens where expires_at < now();
  insert into lms_learn_tokens (branch_id, student_id) values (p_branch, sid) returning token into t;
  return json_build_object('ok', true, 'token', t, 'student_id', sid);
end $$;

-- 학생 저장: 자기 것만 + 크기 제한 + 진도는 자기 반으로만
create or replace function lms_learn_save(p_token uuid, p_kind text, p_id text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare tk lms_learn_tokens;
begin
  select * into tk from lms_learn_tokens where token = p_token and expires_at > now();
  if tk.token is null then return false; end if;
  if pg_column_size(p_data) > 400000 then return false; end if;           -- 진도 한 차시 최대 약 400KB (사진 1장 포함)
  if p_kind = 'learners' then
    if p_id <> tk.student_id or p_data->>'id' <> tk.student_id then return false; end if;
  elsif p_kind = 'progress' then
    if p_data->>'studentId' <> tk.student_id or p_id <> tk.student_id || '__' || (p_data->>'lessonId') or p_data->>'id' <> p_id then return false; end if;
    if p_data ? 'classId' and coalesce(p_data->>'classId', '') <> '' and not exists (
      select 1 from lms_records where branch_id = tk.branch_id and kind = 'enrollments'
        and data->>'studentId' = tk.student_id and data->>'classId' = p_data->>'classId') then return false; end if;
  else return false; end if;
  insert into lms_records (branch_id, kind, id, data, updated_at) values (tk.branch_id, p_kind, p_id, p_data, now())
    on conflict (branch_id, kind, id) do update set data = excluded.data, updated_at = now();
  return true;
end $$;

-- 학생 화면에 학부모 연락처·메모는 보내지 않음 (자기 기록이라도 필요한 것만)
create or replace function lms_learn_state(p_token uuid) returns json
language plpgsql stable security definer set search_path = public as $$
declare tk lms_learn_tokens; cls text[];
begin
  select * into tk from lms_learn_tokens where token = p_token and expires_at > now();
  if tk.token is null then return null; end if;
  select coalesce(array_agg(data->>'classId'), '{}') into cls from lms_records
    where branch_id = tk.branch_id and kind = 'enrollments' and data->>'studentId' = tk.student_id;
  return json_build_object(
    'studentId', tk.student_id,
    'students', (select coalesce(json_agg(data - 'parentPhone' - 'parentName' - 'memo' - 'note' - 'notes' - 'address'), '[]') from lms_records where branch_id = tk.branch_id and kind = 'students' and id = tk.student_id),
    'enrollments', (select coalesce(json_agg(jsonb_build_object('id', id, 'studentId', data->'studentId', 'classId', data->'classId', 'start', data->'start', 'end', data->'end')), '[]')
                    from lms_records where branch_id = tk.branch_id and kind = 'enrollments' and data->>'classId' = any(cls)),
    'classes', (select coalesce(json_agg(data), '[]') from lms_records where branch_id = tk.branch_id and kind = 'classes' and id = any(cls)),
    'teachers', (select coalesce(json_agg(jsonb_build_object('id', id, 'name', data->'name')), '[]') from lms_records where branch_id = tk.branch_id and kind = 'teachers'),
    'classCourses', (select coalesce(json_agg(data), '[]') from lms_records where branch_id = tk.branch_id and kind = 'classCourses' and data->>'classId' = any(cls)),
    'courses', (select coalesce(json_agg(data), '[]') from lms_records where branch_id = tk.branch_id and kind = 'courses'),
    'progress', (select coalesce(json_agg(case when data->>'studentId' = tk.student_id then data else
                   data - 'steps' || jsonb_build_object('steps', coalesce((select jsonb_object_agg(k, jsonb_build_object('done', v->'done', 'correct', v->'correct')) from jsonb_each(data->'steps') t(k, v)), '{}'::jsonb)) end), '[]')
                 from lms_records where branch_id = tk.branch_id and kind = 'progress' and data->>'classId' = any(cls)),
    'learners', (select coalesce(json_agg(data), '[]') from lms_records where branch_id = tk.branch_id and kind = 'learners' and id = tk.student_id),
    'academyName', (select data->>'academyName' from lms_records where branch_id = tk.branch_id and kind = 'settings' and id = 'main')
  );
end $$;

grant execute on function lms_learn_login(uuid, text, text) to anon, authenticated;
grant execute on function lms_learn_state(uuid) to anon, authenticated;
grant execute on function lms_learn_save(uuid, text, text, jsonb) to anon, authenticated;
-- 내부 도우미는 로그인 안 한 사람이 직접 부르지 못하게
revoke execute on function lms_teacher_can(text) from anon;
revoke execute on function lms_rec_visible(text, jsonb) from anon;
revoke execute on function lms_rec_writable(text, jsonb) from anon;
revoke execute on function lms_new_code(int) from anon, authenticated;
