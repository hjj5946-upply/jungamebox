type Op = "+" | "-" | "×";

export type Question = { id: number; a: number; b: number; op: Op; answer: number };

export const GAME_SEC = 60;
export const REVEAL_MS = 600; // 틀렸을 때 정답을 보여주며 멈추는 시간
export const TAP_GUARD_MS = 120; // 문제가 바뀌자마자 들어온 입력은 앞 문제를 두 번 누른 것으로 본다
export const CHARGE_COMBO = 5; // 이만큼 연속으로 맞힐 때마다 다음 한 방에 기합이 실린다
const CHARGE_TILES = 5;

const roll = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

/** 맞힌 개수에 따라 어려워진다. 0~5 쉬움(~20), 6~15 보통(~50, 곱셈 조금), 16~ 어려움(~100, 곱셈 자주) */
export function makeQuestion(prev: Question | null, correct: number): Question {
  const [max, multiply] = correct >= 16 ? [100, 0.4] : correct >= 6 ? [50, 0.2] : [20, 0];
  let a: number;
  let b: number;
  let op: Op;
  do {
    if (Math.random() < multiply) {
      op = "×";
      a = roll(2, 10);
      b = roll(2, 10);
    } else {
      op = Math.random() < 0.5 ? "+" : "-";
      a = roll(1, max);
      b = roll(1, max);
      if (op === "-" && b > a) [a, b] = [b, a]; // 음수가 나오지 않게 한다
    }
  } while (prev && prev.a === a && prev.b === b && prev.op === op);
  return { id: (prev?.id ?? 0) + 1, a, b, op, answer: op === "+" ? a + b : op === "-" ? a - b : a * b };
}

/** 한 번에 부수는 기와 수. 3콤보마다 한 장씩 늘어 5장까지, 기합이 실리면 5장 더 */
export const tilesFor = (combo: number, charged: boolean) =>
  Math.min(5, 1 + Math.floor((combo - 1) / 3)) + (charged ? CHARGE_TILES : 0);

export const BELTS = [
  { name: "흰띠", color: "#f8fafc", need: 0 },
  { name: "노란띠", color: "#facc15", need: 8 },
  { name: "초록띠", color: "#22c55e", need: 20 },
  { name: "파란띠", color: "#3b82f6", need: 40 },
  { name: "빨간띠", color: "#ef4444", need: 70 },
  { name: "검은띠", color: "#18181b", need: 110 },
];

/** 부순 기와 수로 딴 띠의 순번 */
export const beltOf = (tiles: number) => BELTS.reduce((best, belt, i) => (tiles >= belt.need ? i : best), 0);

const BEST_KEY = "jgb-math-best";

export function readBest(): number {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0; // 시크릿 모드 등에서 접근이 막힐 수 있다
  }
}

export function saveBest(tiles: number) {
  try {
    localStorage.setItem(BEST_KEY, String(tiles));
  } catch {
    // 저장하지 못하면 이번 방문에만 반영된다
  }
}
