import { supabase } from "./supabase";

export type TowerRank = {
  id: number;
  floors: number;
  perfects: number;
  nickname: string;
  created_at: string;
};

// ranked: 10위 안에 듦, lower: 같은 닉네임의 더 좋은 기록이 있음, out: 순위 밖, failed: 저장 실패
export type TowerSaveResult = { status: "ranked"; rank: number } | { status: "lower" | "out" | "failed" };

const RANKS = 10;

// 기록 저장: 값 검증과 상위 10개 관리는 DB 함수가 한다 (supabase/tower_scores.sql)
export async function recordTowerScore(floors: number, perfects: number, nickname: string): Promise<TowerSaveResult> {
  if (!supabase) return { status: "failed" };
  const { data, error } = await supabase.rpc("submit_tower_score", {
    p_floors: floors,
    p_perfects: perfects,
    p_nickname: nickname,
  });
  if (error) {
    console.error("[Tower] submit_tower_score error", error);
    return { status: "failed" };
  }
  if (typeof data !== "number") return { status: "out" };
  return data > 0 ? { status: "ranked", rank: data } : { status: "lower" };
}

/** 랭킹 조회: 높은 순 10개. 불러오지 못하면 null (기록이 없는 것과 구분한다) */
export async function fetchTowerLeaderboard(): Promise<TowerRank[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("tower_scores")
    .select("id, floors, perfects, nickname, created_at")
    .order("floors", { ascending: false })
    .order("perfects", { ascending: false })
    .order("created_at", { ascending: true })
    .limit(RANKS);

  if (error) {
    console.error("[Tower] fetchTowerLeaderboard error", error);
    return null;
  }
  return data ?? [];
}

/** 지금 랭킹에 올리면 10위 안에 드는지 */
export function isRanked(rows: TowerRank[], floors: number, perfects: number) {
  const last = rows[RANKS - 1];
  if (floors < 1) return false;
  return !last || floors > last.floors || (floors === last.floors && perfects > last.perfects);
}
