-- 운동 목표(오운완) 저장 테이블과 RLS 정책 (Supabase SQL Editor에서 실행, 기존 schema에 추가)

create table workout_goals (
  id uuid primary key default gen_random_uuid(),
  exercise_name text not null,
  goal_date date not null default current_date,
  is_done boolean not null default false,
  created_at timestamptz not null default now()
);

alter table workout_goals enable row level security;

create policy "누구나 읽기 가능"
on workout_goals for select
to anon
using (true);

create policy "누구나 쓰기 가능"
on workout_goals for insert
to anon
with check (true);

create policy "누구나 수정 가능"
on workout_goals for update
to anon
using (true)
with check (true);
