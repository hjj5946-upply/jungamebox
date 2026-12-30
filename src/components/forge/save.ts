import { MAX_LEVEL, START_GOLD, type Outcome } from "./weapons";

/** 기기에 남기는 진행 상황. 창을 닫았다가 다시 열어도 이어서 할 수 있다 */

export const FORGE_KEY = "jgb-forge-save";

const EMPTY_STATS = { success: 0, fail: 0, destroy: 0, protected: 0, spent: 0, earned: 0 };

export type ForgeSave = {
  level: number;
  best: number;
  gold: number;
  streak: number;
  /** 무기가 부서져 되살릴지 정해야 하는 상태 */
  broken: boolean;
  stats: typeof EMPTY_STATS;
};

export const NEW_FORGE: ForgeSave = {
  level: 0, best: 0, gold: START_GOLD, streak: 0, broken: false, stats: EMPTY_STATS,
};

/** 강화 결과를 반영한 다음 상태 */
export function settle(save: ForgeSave, outcome: Outcome): ForgeSave {
  const { level, best, streak, stats } = save;
  if (outcome === "success") {
    return {
      ...save, level: level + 1, best: Math.max(best, level + 1), streak: streak + 1,
      stats: { ...stats, success: stats.success + 1 },
    };
  }
  if (outcome === "destroy") {
    return { ...save, streak: 0, broken: true, stats: { ...stats, destroy: stats.destroy + 1 } };
  }
  return {
    ...save, level: outcome === "drop" ? level - 1 : level, streak: 0,
    stats: { ...stats, fail: stats.fail + 1 },
  };
}

const count = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;

export function readForge(): ForgeSave {
  try {
    const saved = JSON.parse(localStorage.getItem(FORGE_KEY) ?? "null") as Partial<ForgeSave> | null;
    if (!saved) return NEW_FORGE;
    const level = Math.min(MAX_LEVEL, count(saved.level));
    const stats = saved.stats;
    return {
      level,
      best: Math.min(MAX_LEVEL, Math.max(level, count(saved.best))),
      gold: count(saved.gold, START_GOLD),
      streak: count(saved.streak),
      broken: saved.broken === true,
      stats: {
        success: count(stats?.success),
        fail: count(stats?.fail),
        destroy: count(stats?.destroy),
        protected: count(stats?.protected),
        spent: count(stats?.spent),
        earned: count(stats?.earned),
      },
    };
  } catch {
    return NEW_FORGE;
  }
}

export function writeForge(save: ForgeSave) {
  try {
    localStorage.setItem(FORGE_KEY, JSON.stringify(save));
  } catch {
    // 저장소를 못 쓰는 환경에서는 이번 방문 동안만 유지된다
  }
}
