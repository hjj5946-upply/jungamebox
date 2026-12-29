export type Phase = "idle" | "showing" | "input" | "fail" | "clear";
export type PadCount = 4 | 6 | 8;
export const PAD_COUNTS: PadCount[] = [4, 6, 8];

/* 난이도 곡선 — 지수 감쇠로 하한까지 계속 조여든다 */
const curve = (base: number, floor: number, decay: number, round: number) =>
  Math.round(floor + (base - floor) * Math.pow(decay, Math.max(1, round) - 1));

/** 순서를 보여줄 때 한 마리가 뛰는 시간과 다음까지 쉬는 시간(ms) */
export const showMs = (round: number) => curve(400, 130, 0.9, round);
export const pauseMs = (round: number) => curve(110, 35, 0.88, round);
/** 입력 제한시간(ms). 한 번 누를 때마다 다시 시작한다 */
export const limitMs = (round: number) => curve(2200, 800, 0.94, round);

export const READY_MS = 320; // 순서를 보여주기 직전 준비 시간
export const ADVANCE_MS = 380; // 라운드 성공 후 다음 라운드까지
export const MILESTONE = 5; // 크게 축하하는 라운드 간격
export const GROWTH_STEP_ROUND = 12; // 이 라운드부터 한 번에 2개씩 늘어난다
export const growth = (round: number) => (round >= GROWTH_STEP_ROUND ? 2 : 1);

export const randomPad = (count: PadCount) => Math.floor(Math.random() * count);

const bestKey = (count: PadCount) => `jgb-memory-best-${count}`;

export function readBest(count: PadCount): number {
  try {
    return Number(localStorage.getItem(bestKey(count))) || 0;
  } catch {
    return 0; // 시크릿 모드 등에서 접근이 막힐 수 있다
  }
}

export function saveBest(count: PadCount, round: number) {
  try {
    localStorage.setItem(bestKey(count), String(round));
  } catch {
    // 저장하지 못하면 이번 방문에만 반영된다
  }
}
