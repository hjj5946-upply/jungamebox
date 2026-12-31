/** 탑 쌓기 규칙. 화면을 모르는 계산만 둔다. 첫 층의 너비가 1 이다 */

export type Axis = "x" | "z";
export type Floor = { x: number; z: number; w: number; d: number };

export type Tower = {
  floors: Floor[];
  /** 지금 움직이는 층의 방향과 출발하는 쪽 */
  axis: Axis;
  from: 1 | -1;
  /** 끝에서 느려지는 움직임. 높이 올라가면 섞여 나온다 */
  swing: boolean;
  streak: number;
  perfects: number;
  bestStreak: number;
  over: boolean;
};

const RANGE = 1.35;
/** 이만큼 어긋난 것까지는 완벽으로 쳐서 딱 맞춰 준다 */
const PERFECT = 0.045;
/** 완벽을 이만큼 이어 가면 그때부터 층이 다시 넓어진다 */
export const GROW_STREAK = 4;
const GROW = 0.06;

export const newTower = (): Tower => ({
  floors: [{ x: 0, z: 0, w: 1, d: 1 }], axis: "x", from: -1, swing: false,
  streak: 0, perfects: 0, bestStreak: 0, over: false,
});

/** 쌓은 층수. 받침은 세지 않는다 */
export const heightOf = (tower: Tower) => tower.floors.length - 1;

const speedAt = (height: number) => 1.25 + 1.35 * (1 - Math.exp(-height / 45));

/** 움직이기 시작하고 ms 가 지났을 때, 바로 아래층에서 벗어난 거리 */
export function offsetAt(tower: Tower, ms: number) {
  const turn = ((ms / 1000) * speedAt(heightOf(tower))) / (RANGE * 2);
  const phase = turn % 2;
  const line = phase < 1 ? phase * 2 - 1 : 3 - phase * 2;
  return tower.from * -1 * RANGE * (tower.swing ? Math.sin((line * Math.PI) / 2) : line);
}

export type Drop = {
  result: "perfect" | "cut" | "miss";
  tower: Tower;
  /** 떨어져 나가는 조각 */
  piece: Floor | null;
  grown: boolean;
};

export function drop(tower: Tower, ms: number): Drop {
  const top = tower.floors[tower.floors.length - 1];
  const { axis } = tower;
  const offset = offsetAt(tower, ms);
  const size = axis === "x" ? top.w : top.d;
  const placed = (shift: number, length: number): Floor =>
    axis === "x" ? { ...top, x: top.x + shift, w: length } : { ...top, z: top.z + shift, d: length };

  if (Math.abs(offset) >= size) {
    return { result: "miss", tower: { ...tower, over: true, streak: 0 }, piece: placed(offset, size), grown: false };
  }
  const height = heightOf(tower) + 1;
  const next = {
    ...tower,
    axis: axis === "x" ? "z" as const : "x" as const,
    from: Math.random() < 0.5 ? 1 as const : -1 as const,
    swing: height >= 20 && Math.random() < 0.35,
  };
  if (Math.abs(offset) <= PERFECT) {
    const streak = tower.streak + 1;
    const grown = streak >= GROW_STREAK && Math.min(top.w, top.d) < 1;
    const floor = { ...top };
    // 더 좁은 쪽부터 넓힌다
    if (grown && top.w <= top.d) floor.w = Math.min(1, top.w + GROW);
    else if (grown) floor.d = Math.min(1, top.d + GROW);
    return {
      result: "perfect", piece: null, grown,
      tower: {
        ...next, floors: [...tower.floors, floor], streak,
        perfects: tower.perfects + 1, bestStreak: Math.max(tower.bestStreak, streak),
      },
    };
  }
  const side = Math.sign(offset);
  const cut = Math.abs(offset);
  return {
    result: "cut", grown: false,
    piece: placed(side * (size / 2 + cut / 2), cut),
    tower: { ...next, floors: [...tower.floors, placed(offset / 2, size - cut)], streak: 0 },
  };
}

/** 이 층에 닿으면 알려 준다 */
export const MILESTONES: [number, string][] = [
  [10, "10층 돌파!"], [15, "노을이 져요!"], [25, "밤하늘 도착!"], [40, "우주 도착!"], [55, "달 도착!"], [63, "63빌딩만큼!"],
  [80, "토성 도착!"], [100, "100층 돌파!"], [123, "롯데월드타워만큼!"], [150, "은하수 도착!"], [200, "우주의 끝 도착!"],
];

const BEST_KEY = "jgb-tower-best";

export function readBest() {
  try {
    const best = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(best) && best > 0 ? Math.floor(best) : 0;
  } catch {
    return 0;
  }
}

/** 다른 탭에서 세운 더 좋은 기록은 덮지 않는다 */
export function writeBest(best: number) {
  if (best <= readBest()) return;
  try {
    localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // 저장할 수 없는 환경에서도 게임은 계속한다
  }
}
