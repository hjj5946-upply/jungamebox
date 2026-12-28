/** 타이밍캐치의 규칙. 화면을 모른다. */

export type Mode = "number" | "bar";
/** 3 = 퍼펙트, 2 = 아주 가까움, 1 = 가까움, 0 = 빗나감 */
export type Tier = 0 | 1 | 2 | 3;
export type Run = { id: number; mode: Mode; startAt: number; phase0: number };
export type Outcome = { elapsed: number; score: number; tier: Tier; detail: string; at: number };

/** 등급마다 멈춘 뒤 숨을 참는 시간(초). 잘 맞출수록 오래 멈췄다가 크게 터진다 */
export const HOLD = [0.1, 0.2, 0.35, 0.55] as const;
export const TARGET_SECONDS = 10;
/** 이 시간이 지나면 어차피 0점이라 저절로 끝낸다 */
export const LIMIT_SECONDS = 12;

/* 막대 왕복 주기(ms). 화면 주사율과 상관없이 같은 속도가 되도록 시간으로 정한다. */
const BAR_PERIOD_MS = 1333;
const BAR_PERFECT = 1; // 중앙에서 이만큼(%) 안이면 퍼펙트

/** 경과 시간에서 막대 위치(0~100)를 구한다 — 0↔100 을 왕복하는 삼각파 */
export function barPositionAt(elapsedMs: number, phase0: number) {
  const phase = (elapsedMs / BAR_PERIOD_MS + phase0) % 1;
  return phase < 0.5 ? phase * 200 : (1 - phase) * 200;
}

const tierOf = (perfect: boolean, score: number): Tier => (perfect ? 3 : score >= 95 ? 2 : score >= 80 ? 1 : 0);

/** elapsedMs 는 화면에 그린 값이 아니라 누른 시각으로 구한 값이어야 한다 */
export function judge(run: Run, elapsedMs: number, at: number): Outcome {
  if (run.mode === "bar") {
    const offset = barPositionAt(elapsedMs, run.phase0) - 50;
    const distance = Math.abs(offset);
    const score = Math.max(0, 100 - Math.round(distance * 3));
    const perfect = distance <= BAR_PERFECT;
    return {
      elapsed: elapsedMs, score, at, tier: tierOf(perfect, score),
      detail: perfect ? "정중앙!" : `${offset < 0 ? "왼쪽" : "오른쪽"}으로 ${distance.toFixed(1)}% 벗어났어요`,
    };
  }
  const seconds = elapsedMs / 1000;
  const diff = seconds - TARGET_SECONDS;
  const score = Math.max(0, 100 - Math.round(Math.abs(diff) * 50));
  // 화면에 10.00 으로 보이면 퍼펙트
  const perfect = seconds.toFixed(2) === TARGET_SECONDS.toFixed(2);
  return {
    elapsed: elapsedMs, score, at, tier: tierOf(perfect, score),
    detail: perfect ? "정확히 10.00초!" : `${Math.abs(diff).toFixed(2)}초 ${diff < 0 ? "빨랐어요" : "늦었어요"}`,
  };
}
