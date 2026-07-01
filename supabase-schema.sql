-- 운동 기록 저장 테이블과 RLS 정책 (Supabase SQL Editor에서 실행)

create table workout_logs (
  id uuid primary key default gen_random_uuid(),
  exercise_name text not null,
  weight numeric not null,
  reps integer not null,
  sets integer not null,
  created_at timestamptz not null default now()
);

alter table workout_logs enable row level security;

create policy "누구나 읽기 가능"
on workout_logs for select
to anon
using (true);

create policy "누구나 쓰기 가능"
on workout_logs for insert
to anon
with check (true);
