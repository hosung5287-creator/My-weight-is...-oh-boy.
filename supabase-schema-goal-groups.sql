-- 오늘의 목표를 "묶음(제목) + 운동 여러 개" 구조로 저장하는 테이블과 RLS 정책 (SQL Editor에서 실행)
-- 기존 workout_goals 테이블은 이제 앱에서 사용하지 않습니다 (지우지 않아도 무방).

create table workout_goal_groups (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  goal_date date not null default current_date,
  is_done boolean not null default false,
  created_at timestamptz not null default now()
);

create table workout_goal_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references workout_goal_groups(id) on delete cascade,
  exercise_name text not null,
  created_at timestamptz not null default now()
);

alter table workout_goal_groups enable row level security;
alter table workout_goal_items enable row level security;

create policy "누구나 읽기 가능"
on workout_goal_groups for select
to anon
using (true);

create policy "누구나 쓰기 가능"
on workout_goal_groups for insert
to anon
with check (true);

create policy "누구나 수정 가능"
on workout_goal_groups for update
to anon
using (true)
with check (true);

create policy "누구나 읽기 가능"
on workout_goal_items for select
to anon
using (true);

create policy "누구나 쓰기 가능"
on workout_goal_items for insert
to anon
with check (true);
