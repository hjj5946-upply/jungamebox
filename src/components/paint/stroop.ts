export type ColorOption = { name: string; hex: string };

export const COLORS: ColorOption[] = [
  { name: "빨강", hex: "#ef4444" },
  { name: "파랑", hex: "#3b82f6" },
  { name: "초록", hex: "#22c55e" },
  { name: "노랑", hex: "#facc15" },
  { name: "보라", hex: "#a855f7" },
  { name: "검정", hex: "#111111" },
  { name: "하양", hex: "#ffffff" },
];

export type Question = {
  id: number;
  /** 글자 내용 */
  text: string;
  /** 실제로 칠한 색 */
  color: ColorOption;
  isMatch: boolean;
  tilt: number; // 기울기(라디안)
  scale: number;
  sway: number; // 흔들리는 정도 0~1
};

export const GAME_SEC = 45;
export const READY_MS = 900;
export const PENALTY_MS = 500; // 틀렸을 때 멈추는 시간
export const TAP_GUARD_MS = 150; // 문제가 바뀌자마자 들어온 입력은 앞 문제를 두 번 누른 것으로 본다
export const FEVER_COMBO = 10; // 이만큼 연속으로 맞힐 때마다 피버
export const FEVER_MS = 5000;

const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];

/** progress 는 판이 얼마나 지났는지 0~1. 뒤로 갈수록 기울고 크기가 들쭉날쭉해진다 */
export function makeQuestion(prev: Question | null, progress: number): Question {
  const matchRate = 0.4 + Math.random() * 0.05;
  const isMatch = Math.random() < matchRate;
  let text: ColorOption;
  let color: ColorOption;
  do {
    text = pick(COLORS);
    color = isMatch ? text : pick(COLORS.filter((c) => c !== text));
  } while (prev && prev.text === text.name && prev.color === color); // 똑같은 문제가 이어지면 바뀐 줄 모른다
  const side = Math.random() < 0.5 ? -1 : 1;
  return {
    id: (prev?.id ?? 0) + 1,
    text: text.name,
    color,
    isMatch,
    tilt: side * Math.random() * (0.05 + progress * 0.35),
    scale: 1 + (Math.random() * 2 - 1) * (0.04 + progress * 0.24),
    sway: Math.max(0, (progress - 0.35) / 0.65),
  };
}

/** 콤보 20까지 점수가 오른다. 피버에는 2배 */
export const pointsFor = (combo: number, fever: boolean) => (100 + Math.min(combo - 1, 20) * 10) * (fever ? 2 : 1);

const BEST_KEY = "jgb-stroop-best";

export function readBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0; // 시크릿 모드 등에서 접근이 막힐 수 있다
  }
}

export function saveBest(score: number) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    // 저장하지 못하면 이번 방문에만 반영된다
  }
}
