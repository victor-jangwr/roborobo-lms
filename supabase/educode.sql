-- ⚠ 이 파일을 다시 실행했다면 마지막에 security.sql 도 꼭 다시 실행하세요 (보안 규칙이 이전 것으로 돌아가요).
-- EduCode 학생 접속 기능 설치 (이 파일만 Supabase → SQL Editor에 붙여 넣고 Run)
-- 여러 번 실행해도 안전합니다. 기존 데이터는 건드리지 않아요.
-- ════════════════════════════════════════════════════════════════
-- EduCode 학생 접속 (2026-11 추가): 학생은 Supabase 계정 없이 이름 + PIN(출석 번호)으로 들어옵니다.
-- 학생은 아래 함수로만 자기 데이터를 읽고, 자기 진도(progress)·보상(learners)만 저장할 수 있어요.
-- ════════════════════════════════════════════════════════════════
create table if not exists lms_learn_tokens (
  token uuid primary key default gen_random_uuid(),
  branch_id uuid not null references lms_branches(id) on delete cascade,
  student_id text not null,
  expires_at timestamptz not null default now() + interval '14 days'
);
create table if not exists lms_learn_fails (
  branch_id uuid not null, name text not null, n int not null default 0, until timestamptz,
  primary key (branch_id, name)
);
alter table lms_learn_tokens enable row level security;   -- 정책 없음: 함수로만 접근
alter table lms_learn_fails enable row level security;

create or replace function lms_learn_login(p_branch uuid, p_name text, p_pin text) returns json
language plpgsql security definer set search_path = public as $$
declare f lms_learn_fails; sid text; t uuid;
begin
  select * into f from lms_learn_fails where branch_id = p_branch and name = trim(p_name);
  if f.until is not null and f.until > now() then
    return json_build_object('ok', false, 'msg', 'PIN을 5번 틀려서 잠시 잠겼어요. 선생님께 말씀해 주세요.');
  end if;
  if not exists (select 1 from lms_records where branch_id = p_branch and kind = 'students' and data->>'name' = trim(p_name) and coalesce(data->>'status', '') <> 'left') then
    return json_build_object('ok', false, 'msg', '이 이름의 학생을 찾지 못했어요. 이름을 다시 확인해 주세요.');
  end if;
  select id into sid from lms_records where branch_id = p_branch and kind = 'students'
    and data->>'name' = trim(p_name) and data->>'code' = trim(p_pin) and coalesce(data->>'status', '') <> 'left' limit 1;
  if sid is null then
    insert into lms_learn_fails (branch_id, name, n) values (p_branch, trim(p_name), 1)
      on conflict (branch_id, name) do update set n = lms_learn_fails.n + 1,
        until = case when lms_learn_fails.n + 1 >= 5 then now() + interval '10 minutes' else null end;
    return json_build_object('ok', false, 'msg', 'PIN이 맞지 않아요.');
  end if;
  delete from lms_learn_fails where branch_id = p_branch and name = trim(p_name);
  delete from lms_learn_tokens where expires_at < now();
  insert into lms_learn_tokens (branch_id, student_id) values (p_branch, sid) returning token into t;
  return json_build_object('ok', true, 'token', t, 'student_id', sid);
end $$;

-- 학생 화면에 필요한 것만: 내 정보·내 반·배정된 코스·내 진도/보상 + 반 친구 진도는 통과 여부만(협동 게이지용)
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
    'students', (select coalesce(json_agg(data), '[]') from lms_records where branch_id = tk.branch_id and kind = 'students' and id = tk.student_id),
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

-- 학생은 자기 진도·보상만 저장
create or replace function lms_learn_save(p_token uuid, p_kind text, p_id text, p_data jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare tk lms_learn_tokens;
begin
  select * into tk from lms_learn_tokens where token = p_token and expires_at > now();
  if tk.token is null then return false; end if;
  if p_kind = 'learners' then
    if p_id <> tk.student_id or p_data->>'id' <> tk.student_id then return false; end if;
  elsif p_kind = 'progress' then
    if p_data->>'studentId' <> tk.student_id or p_id <> tk.student_id || '__' || (p_data->>'lessonId') or p_data->>'id' <> p_id then return false; end if;
  else return false; end if;
  insert into lms_records (branch_id, kind, id, data, updated_at) values (tk.branch_id, p_kind, p_id, p_data, now())
    on conflict (branch_id, kind, id) do update set data = excluded.data, updated_at = now();
  return true;
end $$;
grant execute on function lms_learn_login(uuid, text, text) to anon, authenticated;
grant execute on function lms_learn_state(uuid) to anon, authenticated;
grant execute on function lms_learn_save(uuid, text, text, jsonb) to anon, authenticated;

-- 서버가 새 기능을 바로 알아보도록 새로고침
notify pgrst, 'reload schema';
