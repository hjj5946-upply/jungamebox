import { supabase } from "./supabase";

export type SpeedRank = {
  id: number;
  elapsed_ms: number;
  nickname: string;
  created_at: string;
};

// 저장 결과. ranked: 10위 안에 듦, out: 순위 밖, failed: 저장 실패, unknown: 저장은 했지만 순위 확인 실패
export type SpeedSaveResult =
  | { status: "ranked"; rank: number }
  | { status: "out" | "failed" | "unknown" };

// 기록 저장: 상위 10개 관리 + 값 검증을 DB 함수 쪽에서 한다.
// DB 함수는 순위 밖이거나 걸러진 기록도 오류 없이 끝나므로, 저장 후 랭킹을 다시 읽어 확인한다.
export async function recordSpeedScore(
  elapsedMs: number,
  nickname: string
): Promise<SpeedSaveResult> {
  if (!supabase) return { status: "failed" };
  const { error } = await supabase.rpc("submit_speed_score", {
    p_elapsed: elapsedMs,
    p_nickname: nickname,
  });
  if (error) {
    console.error("[Speed] submit_speed_score error", error);
    return { status: "failed" };
  }

  const rows = await fetchSpeedLeaderboard();
  if (!rows?.length) return { status: "unknown" };

  const index = rows.findIndex(
    (row) => row.elapsed_ms === elapsedMs && row.nickname === nickname
  );
  return index === -1 ? { status: "out" } : { status: "ranked", rank: index + 1 };
}

// 랭킹 조회: 가장 빠른 10개. 불러오지 못하면 null (기록이 없는 것과 구분한다)
export async function fetchSpeedLeaderboard(): Promise<SpeedRank[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("speed_scores")
    .select("id, elapsed_ms, nickname, created_at")
    .order("elapsed_ms", { ascending: true })
    .order("created_at", { ascending: true })
    .limit(10);

  if (error) {
    console.error("[Speed] fetchSpeedLeaderboard error", error);
    return null;
  }
  return data ?? [];
}
