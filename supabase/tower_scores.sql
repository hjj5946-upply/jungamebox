-- ============================================================
-- 탑 쌓기 (/games/tower) 랭킹 — Supabase SQL Editor 에서 통째로 실행
-- 여러 번 실행해도 기록은 지워지지 않는다.
--
-- 코드 쪽 대응: src/lib/tower.ts
--   저장 → rpc("submit_tower_score", { p_floors, p_perfects, p_nickname })
--   조회 → from("tower_scores").select(...).order(floors desc, perfects desc).limit(10)
--
-- 설계 원칙은 speed_scores.sql 과 같다. anon 키는 누구나 볼 수 있으므로
-- 값 검증은 반드시 이 함수 안에 있어야 한다.
-- ============================================================

-- ── 1) 테이블. 닉네임마다 최고 기록 하나만 남긴다 ─────────────
create table if not exists public.tower_scores (
  id         bigint generated always as identity primary key,
  nickname   text        not null unique,
  floors     integer     not null,
  perfects   integer     not null,
  created_at timestamptz not null default now(),

  -- 사람이 1000층을 쌓는 것은 사실상 불가능하다. 완벽 횟수는 층수를 넘을 수 없다
  constraint tower_scores_floors_range check (floors between 1 and 1000),
  constraint tower_scores_perfects_range check (perfects between 0 and floors),
  constraint tower_scores_nickname_len check (char_length(nickname) between 1 and 10)
);

create index if not exists tower_scores_rank_idx
  on public.tower_scores (floors desc, perfects desc, created_at asc);

-- ── 2) RLS. 조회만 허용하고 직접 쓰기는 모두 막는다 ───────────
alter table public.tower_scores enable row level security;

drop policy if exists tower_scores_select_anon on public.tower_scores;
create policy tower_scores_select_anon
  on public.tower_scores
  for select
  to anon, authenticated
  using (true);

revoke all on table public.tower_scores from anon, authenticated;
grant select on table public.tower_scores to anon, authenticated;

-- ── 3) 저장 함수 (상위 10개만 유지) ──────────────────────────
-- 반환값: 1~10 = 이번 기록의 순위, 0 = 같은 닉네임의 더 좋은 기록이 있음, null = 순위 밖이거나 걸러짐
create or replace function public.submit_tower_score(
  p_floors   integer,
  p_perfects integer,
  p_nickname text
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_nick text := btrim(coalesce(p_nickname, ''));
  v_id   bigint;
  v_rank integer;
begin
  -- 잘못된 값은 조용히 무시한다. DB 실패가 게임 진행을 막아서는 안 된다.
  if p_floors is null or p_floors < 1 or p_floors > 1000
     or p_perfects is null or p_perfects < 0 or p_perfects > p_floors then
    return null;
  end if;

  -- 한글/영문/숫자/_ 10자 이하 (src/lib/nickname.ts 와 같은 규칙)
  if v_nick !~ '^[가-힣ㄱ-ㅎa-zA-Z0-9_]{1,10}$' then
    return null;
  end if;

  insert into public.tower_scores as t (nickname, floors, perfects)
  values (v_nick, p_floors, p_perfects)
  on conflict (nickname) do update
    set floors = excluded.floors, perfects = excluded.perfects, created_at = now()
    where (excluded.floors, excluded.perfects) > (t.floors, t.perfects)
  returning t.id into v_id;

  if v_id is null then
    return 0;
  end if;

  -- 11위 이하는 즉시 정리 → 테이블에 항상 10행만 남는다
  delete from public.tower_scores
  where id in (
    select id
    from public.tower_scores
    order by floors desc, perfects desc, created_at asc, id asc
    offset 10
  );

  select r.rank into v_rank
  from (
    select id, row_number() over (order by floors desc, perfects desc, created_at asc, id asc) as rank
    from public.tower_scores
  ) r
  where r.id = v_id;
  return v_rank;
end;
$$;

revoke all on function public.submit_tower_score(integer, integer, text) from public;
grant execute on function public.submit_tower_score(integer, integer, text) to anon, authenticated;
