//src/pages/CatSudokuPage.tsx
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Cat, Lightbulb, RotateCcw, Shuffle, X } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import Confetti from "../components/Confetti";
import { vibrate } from "../lib/vibrate";
import catImg1 from "../assets/cat_1.webp";
import catImg2 from "../assets/cat_2.webp";

/* ────────────────────────────────────────────────────────────
   색상 스도쿠 (고양이 찾기)

   규칙
   - 판은 크기 N 만큼의 색 구역으로 나뉘고, 각 색에 고양이는 딱 한 마리.
   - 가로줄·세로줄에도 고양이는 각각 한 마리만.
   - 고양이끼리는 대각선을 포함한 8방향으로 붙을 수 없다.
   → 색 개수 = 행 개수 = 열 개수 = N 이라 고양이는 항상 N 마리.

   조작
   - X 는 전부 이용자가 직접 찍는다(자동 표시 없음).
   - 빈 칸을 한 번 탭 → X, X 를 다시 탭 → 해제(빈 칸).
   - 같은 칸을 연속으로 두 번 탭 → 고양이(X 가 찍혀 있어도 바로). 고양이를 탭하면 지워진다.
   - 판 위를 쓸면(드래그) 지나간 빈 칸에 X 가 이어서 찍힌다.
   - 고양이를 틀린 칸에 놓으면 기회가 1 줄고, 3번 다 쓰면 판이 초기화된다.
   ──────────────────────────────────────────────────────────── */

type BoardSize = 7 | 8 | 10;

// 0 = 빈칸, 1 = X, 2 = 고양이
type Mark = 0 | 1 | 2;

type Puzzle = {
  size: number;
  /** 칸 인덱스 → 색 구역 번호(0 ~ size-1) */
  region: number[];
  /** solution[r] = 행 r 의 고양이가 있는 열 */
  solution: number[];
  /** 구역 번호 → 배경색 클래스. 판마다 팔레트에서 새로 뽑는다. */
  colors: string[];
};

const SIZE_OPTIONS: BoardSize[] = [7, 8, 10];

const SIZE_LABELS: Record<BoardSize, string> = {
  7: "쉬움",
  8: "보통",
  10: "어려움",
};

// 동적 클래스는 Tailwind 가 스캔하지 못하므로 완성된 클래스명으로 매핑해 둔다.
const GRID_COLS: Record<BoardSize, string> = {
  7: "grid-cols-7",
  8: "grid-cols-8",
  10: "grid-cols-10",
};

// 행도 함께 고정한다. 행 트랙을 auto 로 두면 아이콘이 놓인 줄만 콘텐츠 높이만큼
// 더 커져서 칸이 늘어나 보인다(gap 만 뺀 뒤 1fr 로 균등 분배해야 정사각형이 유지됨).
const GRID_ROWS: Record<BoardSize, string> = {
  7: "grid-rows-[repeat(7,minmax(0,1fr))]",
  8: "grid-rows-[repeat(8,minmax(0,1fr))]",
  10: "grid-rows-[repeat(10,minmax(0,1fr))]",
};

/** 고양이를 잘못 짚을 수 있는 횟수. 다 쓰면 판이 새 문제로 바뀐다. */
const MAX_MISTAKES = 3;

/** 판마다 쓸 수 있는 힌트 횟수 */
const MAX_HINTS = 1;

/** 이 시간 안에 같은 칸을 다시 탭하면 "두 번 탭"으로 본다(ms). */
const DOUBLE_TAP_MS = 400;

/** 틀린 자리를 빨갛게 보여 주는 시간(ms). */
const WRONG_FLASH_MS = 700;

/** 기회를 다 쓴 뒤 새 판으로 넘어가기까지 두는 시간(ms). 무슨 일이 났는지 보여 줄 틈. */
const FAIL_DELAY_MS = 1300;

/** 고양이들이 차례로 뛰고 나서 결과 창이 뜨기까지 */
const CLEAR_DELAY_MS = 1700;
const HOP_STEP_MS = 90;

/** 마지막 탭 기록 (두 번 탭 판정용) */
type TapMemo = { idx: number; at: number };

type TapAction = "toggleX" | "clearCat" | "tryCat";

/**
 * 탭 한 번이 어떤 동작인지 결정한다.
 * - 고양이가 있는 칸 → 지우기
 * - 같은 칸 연속 탭(DOUBLE_TAP_MS 이내) → 고양이 놓기 시도
 * - 그 밖 → X 켜기/끄기
 *
 * X 가 찍힌 칸에서도 두 번 탭이면 바로 고양이로 간다. 첫 탭이 X 를 잠깐
 * 지우지만 어차피 고양이/빈 칸으로 덮이므로 결과는 같다.
 */
function resolveTap(
  current: Mark,
  idx: number,
  now: number,
  last: TapMemo | null
): TapAction {
  if (current === 2) return "clearCat";
  if (last !== null && last.idx === idx && now - last.at < DOUBLE_TAP_MS) {
    return "tryCat";
  }
  return "toggleX";
}

// 구역 색 후보. slate 는 표면 토큰이라 테마에 따라 뒤집히므로 장식용으로 쓰지 않는다.
// 원래 검정 아이콘 대비 4.5:1 이상인 명도만 남긴 목록이다. 지금은 X 가 흰색이고
// 고양이는 사진이라 색 자체로는 대비를 보장할 수 없어, 둘 다 어두운 테두리 그림자를
// 깔아서 밝은 칸 위에서도 읽히게 한다(CAT_SHADOW / X_SHADOW).
//
// 클래스명은 Tailwind 가 스캔할 수 있게 완성형으로 적어 둔다(동적 조합 금지). hex 는
// 색끼리 얼마나 달라 보이는지 재는 데만 쓰고, 화면은 항상 클래스로 칠한다.
const COLOR_POOL: { cls: string; hex: string }[] = [
  { cls: "bg-red-300", hex: "#fca5a5" }, { cls: "bg-red-400", hex: "#f87171" }, { cls: "bg-red-500", hex: "#ef4444" },
  { cls: "bg-orange-300", hex: "#fdba74" }, { cls: "bg-orange-400", hex: "#fb923c" }, { cls: "bg-orange-500", hex: "#f97316" }, { cls: "bg-orange-600", hex: "#ea580c" },
  { cls: "bg-amber-200", hex: "#fde68a" }, { cls: "bg-amber-300", hex: "#fcd34d" }, { cls: "bg-amber-400", hex: "#fbbf24" }, { cls: "bg-amber-500", hex: "#f59e0b" },
  { cls: "bg-yellow-200", hex: "#fef08a" }, { cls: "bg-yellow-300", hex: "#fde047" }, { cls: "bg-yellow-400", hex: "#facc15" }, { cls: "bg-yellow-500", hex: "#eab308" },
  { cls: "bg-lime-200", hex: "#d9f99d" }, { cls: "bg-lime-300", hex: "#bef264" }, { cls: "bg-lime-400", hex: "#a3e635" }, { cls: "bg-lime-500", hex: "#84cc16" },
  { cls: "bg-green-300", hex: "#86efac" }, { cls: "bg-green-400", hex: "#4ade80" }, { cls: "bg-green-500", hex: "#22c55e" }, { cls: "bg-green-600", hex: "#16a34a" },
  { cls: "bg-emerald-300", hex: "#6ee7b7" }, { cls: "bg-emerald-400", hex: "#34d399" }, { cls: "bg-emerald-500", hex: "#10b981" }, { cls: "bg-emerald-600", hex: "#059669" },
  { cls: "bg-teal-200", hex: "#99f6e4" }, { cls: "bg-teal-300", hex: "#5eead4" }, { cls: "bg-teal-400", hex: "#2dd4bf" }, { cls: "bg-teal-500", hex: "#14b8a6" },
  { cls: "bg-cyan-300", hex: "#67e8f9" }, { cls: "bg-cyan-400", hex: "#22d3ee" }, { cls: "bg-cyan-500", hex: "#06b6d4" },
  { cls: "bg-sky-300", hex: "#7dd3fc" }, { cls: "bg-sky-400", hex: "#38bdf8" }, { cls: "bg-sky-500", hex: "#0ea5e9" },
  { cls: "bg-blue-300", hex: "#93c5fd" }, { cls: "bg-blue-400", hex: "#60a5fa" }, { cls: "bg-blue-500", hex: "#3b82f6" },
  { cls: "bg-indigo-300", hex: "#a5b4fc" }, { cls: "bg-indigo-400", hex: "#818cf8" }, { cls: "bg-indigo-500", hex: "#6366f1" },
  { cls: "bg-violet-300", hex: "#c4b5fd" }, { cls: "bg-violet-400", hex: "#a78bfa" }, { cls: "bg-violet-500", hex: "#8b5cf6" },
  { cls: "bg-purple-300", hex: "#d8b4fe" }, { cls: "bg-purple-400", hex: "#c084fc" }, { cls: "bg-purple-500", hex: "#a855f7" },
  { cls: "bg-fuchsia-300", hex: "#f0abfc" }, { cls: "bg-fuchsia-400", hex: "#e879f9" }, { cls: "bg-fuchsia-500", hex: "#d946ef" },
  { cls: "bg-pink-300", hex: "#f9a8d4" }, { cls: "bg-pink-400", hex: "#f472b6" }, { cls: "bg-pink-500", hex: "#ec4899" },
  { cls: "bg-rose-300", hex: "#fda4af" }, { cls: "bg-rose-400", hex: "#fb7185" }, { cls: "bg-rose-500", hex: "#f43f5e" },
  { cls: "bg-stone-200", hex: "#e7e5e4" }, { cls: "bg-stone-300", hex: "#d6d3d1" }, { cls: "bg-stone-400", hex: "#a8a29e" },
  { cls: "bg-zinc-200", hex: "#e4e4e7" }, { cls: "bg-zinc-300", hex: "#d4d4d8" }, { cls: "bg-zinc-400", hex: "#a1a1aa" },
];

/**
 * 후보를 OKLab 좌표로 미리 바꿔 둔다.
 *
 * sRGB 값끼리 비교하면 "값은 다른데 눈으로는 같은" 조합을 못 걸러낸다(초록끼리는 차이를
 * 과대, 파랑끼리는 과소 평가한다). OKLab 은 좌표 거리가 사람이 느끼는 차이에 거의
 * 비례하므로, 판을 뽑을 때 이 좌표로 최소 거리와 색상환 간격을 함께 검사한다.
 */
type Swatch = {
  cls: string;
  /** red-300 / red-500 처럼 같은 계열은 한 판에 하나만. 무채색은 전부 한 계열로 묶는다. */
  family: string;
  lab: [number, number, number];
  /** 색상환 각도(0~360). 무채색은 의미가 없어 검사에서 빼준다. */
  hue: number;
  neutral: boolean;
};

function toOklab(hex: string): [number, number, number] {
  const channel = (at: number) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  const r = channel(1);
  const g = channel(3);
  const b = channel(5);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const SWATCHES: Swatch[] = COLOR_POOL.map(({ cls, hex }) => {
  const lab = toOklab(hex);
  const chroma = Math.hypot(lab[1], lab[2]);
  const neutral = chroma < 0.03;
  const deg = (Math.atan2(lab[2], lab[1]) * 180) / Math.PI;
  return {
    cls,
    family: neutral ? "neutral" : cls.slice(3, cls.lastIndexOf("-")),
    lab,
    hue: deg < 0 ? deg + 360 : deg,
    neutral,
  };
});

/** 두 색이 눈에 얼마나 다른지(OKLab 거리). */
function colorDistance(a: Swatch, b: Swatch): number {
  return Math.hypot(
    a.lab[0] - b.lab[0],
    a.lab[1] - b.lab[1],
    a.lab[2] - b.lab[2]
  );
}

/** 색상환에서 두 색이 떨어진 각도(0~180). */
function hueGap(a: Swatch, b: Swatch): number {
  const diff = Math.abs(a.hue - b.hue) % 360;
  return Math.min(diff, 360 - diff);
}

/* ── 문제 생성 ───────────────────────────────────────────────
   1) 규칙을 만족하는 정답 배치를 랜덤으로 하나 만든다.
   2) 고양이 칸을 씨앗으로 삼아 색 구역을 균등하게 키운다.
   3) 이 상태로는 해가 수십~수백 개라, 경계 칸을 옆 구역으로 옮기는
      국소 탐색으로 해의 개수를 1개까지 줄인다.
   4) 마지막으로 "찍지 않고 논리로만" 풀리는지 검사한다.
   n=10 기준 중간값 0.3초, 최악 1.6초 정도라 중간중간 제어를 넘겨준다.
   ──────────────────────────────────────────────────────────── */

const SOLUTION_CAP = 400; // 해 세기 상한(그 이상은 셀 필요가 없다)
const REFINE_STEPS = 3000; // 한 판당 국소 탐색 횟수
// 판을 만드는 동안 이 시간(ms)마다 브라우저에 차례를 넘긴다 → 로딩 표시와 뒤로가기가 멈추지 않는다
const YIELD_AFTER_MS = 12;

function shuffled<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** 색 고르기 기준. 위에서부터 시도하고, 다 실패하면 한 단계 느슨하게 내려간다. */
const COLOR_TIERS: { dist: number; hue: number }[] = [
  { dist: 0.22, hue: 40 },
  { dist: 0.2, hue: 36 },
  { dist: 0.18, hue: 32 },
  { dist: 0.16, hue: 28 },
  { dist: 0.14, hue: 23 },
  { dist: 0.12, hue: 18 },
];

/** 한 기준에서 다시 뽑아 볼 횟수. 한 번이 0.03ms 수준이라 넉넉히 잡는다. */
const COLOR_TRIES = 60;

/**
 * 무작위 순서로 훑으며 기준을 통과하는 색만 담는다. count 개를 못 채우면 null.
 * 순서만 섞으므로(최적 조합을 찾는 게 아니므로) 판마다 색 조합이 달라진다.
 */
function tryPickColors(
  count: number,
  minDist: number,
  minHue: number
): Swatch[] | null {
  const chosen: Swatch[] = [];
  for (const cand of shuffled(SWATCHES)) {
    if (chosen.length === count) break;
    const ok = chosen.every(
      (picked) =>
        picked.family !== cand.family &&
        colorDistance(picked, cand) >= minDist &&
        (picked.neutral || cand.neutral || hueGap(picked, cand) >= minHue)
    );
    if (ok) chosen.push(cand);
  }
  return chosen.length === count ? chosen : null;
}

/** 한 조합에서 가장 비슷한 두 색의 거리. 클수록 판 전체가 또렷하다. */
function weakestPair(set: Swatch[]): number {
  let worst = Infinity;
  for (let i = 0; i < set.length; i += 1) {
    for (let j = i + 1; j < set.length; j += 1) {
      worst = Math.min(worst, colorDistance(set[i], set[j]));
    }
  }
  return worst;
}

/**
 * 판마다 서로 확실히 달라 보이는 색을 count 개 뽑는다.
 *
 * 계열만 겹치지 않게 뽑던 방식으로는 red-300 / rose-300(OKLab 거리 0.015),
 * stone-300 / zinc-300(0.009)처럼 "값은 다른데 육안으로는 같은" 판이 종종 나왔다.
 * 지금은 기준을 통과한 조합 중에서도 가장 비슷한 쌍이 제일 멀리 떨어진 것을 골라,
 * 7·8 칸은 거리 0.18 / 색상 32도, 10 칸도 0.14 / 24도 이상 벌어진다.
 */
function pickRegionColors(count: number): string[] {
  for (const tier of COLOR_TIERS) {
    let best: Swatch[] | null = null;
    let bestScore = -1;
    for (let i = 0; i < COLOR_TRIES; i += 1) {
      const chosen = tryPickColors(count, tier.dist, tier.hue);
      if (!chosen) continue;
      const score = weakestPair(chosen);
      if (score > bestScore) {
        bestScore = score;
        best = chosen;
      }
    }
    if (best) return best.map((s) => s.cls);
  }
  // 안전망: 계열만 겹치지 않게. 계열이 18 개라 10 개는 항상 채워진다.
  const fallback = tryPickColors(count, 0, 0) ?? SWATCHES.slice(0, count);
  return fallback.map((s) => s.cls);
}

/** 행/열 유일 + 8방향 인접 금지를 만족하는 배치. 인접 행끼리 열 차이가 2 이상이면 된다. */
function randomSolution(size: number): number[] | null {
  const cols = new Array<number>(size).fill(-1);
  const used = new Array<boolean>(size).fill(false);

  const go = (row: number): boolean => {
    if (row === size) return true;
    for (const c of shuffled([...Array(size).keys()])) {
      if (used[c]) continue;
      if (row > 0 && Math.abs(c - cols[row - 1]) < 2) continue;
      cols[row] = c;
      used[c] = true;
      if (go(row + 1)) return true;
      used[c] = false;
      cols[row] = -1;
    }
    return false;
  };

  return go(0) ? cols : null;
}

/** 고양이 칸에서 시작해 크기가 비슷하게 자라도록 구역을 넓힌다. */
function growRegions(size: number, solution: number[]): number[] | null {
  const total = size * size;
  const region = new Array<number>(total).fill(-1);
  const frontier: number[][] = [];
  const grown = new Array<number>(size).fill(1);

  for (let r = 0; r < size; r += 1) {
    const idx = r * size + solution[r];
    region[idx] = r;
    frontier.push([idx]);
  }

  let assigned = size;
  while (assigned < total) {
    // 가장 작은 구역부터 키운다(동률이면 랜덤)
    let candidates: number[] = [];
    let smallest = Infinity;
    for (let g = 0; g < size; g += 1) {
      if (!frontier[g].length) continue;
      if (grown[g] < smallest) {
        smallest = grown[g];
        candidates = [g];
      } else if (grown[g] === smallest) {
        candidates.push(g);
      }
    }
    if (!candidates.length) break;

    const g = candidates[Math.floor(Math.random() * candidates.length)];
    const edge = frontier[g];
    let grew = false;
    while (edge.length && !grew) {
      const pick = Math.floor(Math.random() * edge.length);
      const idx = edge[pick];
      const r = Math.floor(idx / size);
      const c = idx % size;
      for (const [nr, nc] of shuffled([
        [r - 1, c],
        [r + 1, c],
        [r, c - 1],
        [r, c + 1],
      ])) {
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        const ni = nr * size + nc;
        if (region[ni] !== -1) continue;
        region[ni] = g;
        grown[g] += 1;
        assigned += 1;
        edge.push(ni);
        grew = true;
        break;
      }
      if (!grew) edge.splice(pick, 1); // 더 자랄 곳이 없는 칸은 경계에서 빼준다
    }
    if (!grew) frontier[g] = [];
  }

  return assigned < total ? null : region;
}

/** 구역마다 한 칸씩 고르는 배치가 몇 가지인지 센다(limit 에서 조기 종료). */
function countSolutions(size: number, region: number[], limit: number): number {
  const total = size * size;
  const cells: number[][] = Array.from({ length: size }, () => []);
  for (let i = 0; i < total; i += 1) cells[region[i]].push(i);
  // 후보가 적은 구역부터 → 가지치기가 빨라진다
  const order = [...Array(size).keys()].sort(
    (a, b) => cells[a].length - cells[b].length
  );

  const rowUsed = new Array<boolean>(size).fill(false);
  const colUsed = new Array<boolean>(size).fill(false);
  const rows: number[] = [];
  const cols: number[] = [];
  let count = 0;

  const go = (k: number) => {
    if (count >= limit) return;
    if (k === size) {
      count += 1;
      return;
    }
    for (const idx of cells[order[k]]) {
      const r = Math.floor(idx / size);
      const c = idx % size;
      if (rowUsed[r] || colUsed[c]) continue;
      let ok = true;
      for (let i = 0; i < rows.length; i += 1) {
        if (Math.abs(rows[i] - r) <= 1 && Math.abs(cols[i] - c) <= 1) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      rowUsed[r] = true;
      colUsed[c] = true;
      rows.push(r);
      cols.push(c);
      go(k + 1);
      rows.pop();
      cols.pop();
      rowUsed[r] = false;
      colUsed[c] = false;
      if (count >= limit) return;
    }
  };

  go(0);
  return count;
}

/** removed 칸을 뺀 뒤에도 구역 g 가 한 덩어리로 남는지 (구역은 항상 연결되어 있어야 한다) */
function staysConnected(
  size: number,
  region: number[],
  g: number,
  seed: number,
  removed: number
): boolean {
  const total = size * size;
  let expected = 0;
  for (let i = 0; i < total; i += 1) {
    if (region[i] === g && i !== removed) expected += 1;
  }

  const stack = [seed];
  const seen = new Set<number>([seed]);
  while (stack.length) {
    const idx = stack.pop() as number;
    const r = Math.floor(idx / size);
    const c = idx % size;
    for (const [nr, nc] of [
      [r - 1, c],
      [r + 1, c],
      [r, c - 1],
      [r, c + 1],
    ]) {
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const ni = nr * size + nc;
      if (ni === removed || region[ni] !== g || seen.has(ni)) continue;
      seen.add(ni);
      stack.push(ni);
    }
  }
  return seen.size === expected;
}

/**
 * 사람이 쓰는 추론만으로 끝까지 풀리는지 검사한다.
 * 해가 하나뿐이어도 찍어야만 진행되는 판은 재미가 없으므로 걸러낸다.
 */
function solvableByLogic(size: number, region: number[]): boolean {
  const total = size * size;
  const cand = new Array<boolean>(total).fill(true);
  const isCat = new Array<boolean>(total).fill(false);
  const rowDone = new Array<boolean>(size).fill(false);
  const colDone = new Array<boolean>(size).fill(false);
  const regionDone = new Array<boolean>(size).fill(false);
  let placed = 0;

  const place = (idx: number) => {
    const r = Math.floor(idx / size);
    const c = idx % size;
    const g = region[idx];
    isCat[idx] = true;
    placed += 1;
    rowDone[r] = true;
    colDone[c] = true;
    regionDone[g] = true;
    for (let i = 0; i < total; i += 1) {
      if (!cand[i] || i === idx) continue;
      const ir = Math.floor(i / size);
      const ic = i % size;
      if (
        ir === r ||
        ic === c ||
        region[i] === g ||
        (Math.abs(ir - r) <= 1 && Math.abs(ic - c) <= 1)
      ) {
        cand[i] = false;
      }
    }
  };

  const collect = (pred: (i: number) => boolean): number[] => {
    const out: number[] = [];
    for (let i = 0; i < total; i += 1) {
      if (cand[i] && !isCat[i] && pred(i)) out.push(i);
    }
    return out;
  };
  const hasCand = (pred: (i: number) => boolean): boolean => {
    for (let i = 0; i < total; i += 1) {
      if (cand[i] && !isCat[i] && pred(i)) return true;
    }
    return false;
  };

  let guard = 0;
  while (placed < size && guard < 400) {
    guard += 1;
    let changed = false;

    // 규칙 1 — 색/행/열에 후보가 한 칸뿐이면 거기가 고양이
    for (let g = 0; g < size && !changed; g += 1) {
      if (regionDone[g]) continue;
      const cs = collect((i) => region[i] === g);
      if (!cs.length) return false;
      if (cs.length === 1) {
        place(cs[0]);
        changed = true;
      }
    }
    if (changed) continue;

    for (let r = 0; r < size && !changed; r += 1) {
      if (rowDone[r]) continue;
      const cs = collect((i) => Math.floor(i / size) === r);
      if (!cs.length) return false;
      if (cs.length === 1) {
        place(cs[0]);
        changed = true;
      }
    }
    if (changed) continue;

    for (let c = 0; c < size && !changed; c += 1) {
      if (colDone[c]) continue;
      const cs = collect((i) => i % size === c);
      if (!cs.length) return false;
      if (cs.length === 1) {
        place(cs[0]);
        changed = true;
      }
    }
    if (changed) continue;

    // 규칙 2 — 한 색의 후보가 모두 같은 행(열)에 있으면 그 행(열)의 다른 색은 탈락
    for (let g = 0; g < size; g += 1) {
      if (regionDone[g]) continue;
      const cs = collect((i) => region[i] === g);
      const rows = new Set(cs.map((i) => Math.floor(i / size)));
      const cols = new Set(cs.map((i) => i % size));
      if (rows.size === 1) {
        const r = [...rows][0];
        for (let c = 0; c < size; c += 1) {
          const i = r * size + c;
          if (cand[i] && region[i] !== g) {
            cand[i] = false;
            changed = true;
          }
        }
      }
      if (cols.size === 1) {
        const c = [...cols][0];
        for (let r = 0; r < size; r += 1) {
          const i = r * size + c;
          if (cand[i] && region[i] !== g) {
            cand[i] = false;
            changed = true;
          }
        }
      }
    }
    if (changed) continue;

    // 규칙 3 — 한 행(열)의 후보가 모두 같은 색이면 그 색의 다른 칸은 탈락
    for (let r = 0; r < size; r += 1) {
      if (rowDone[r]) continue;
      const gs = new Set(
        collect((i) => Math.floor(i / size) === r).map((i) => region[i])
      );
      if (gs.size === 1) {
        const g = [...gs][0];
        for (let i = 0; i < total; i += 1) {
          if (cand[i] && region[i] === g && Math.floor(i / size) !== r) {
            cand[i] = false;
            changed = true;
          }
        }
      }
    }
    for (let c = 0; c < size; c += 1) {
      if (colDone[c]) continue;
      const gs = new Set(collect((i) => i % size === c).map((i) => region[i]));
      if (gs.size === 1) {
        const g = [...gs][0];
        for (let i = 0; i < total; i += 1) {
          if (cand[i] && region[i] === g && i % size !== c) {
            cand[i] = false;
            changed = true;
          }
        }
      }
    }
    if (changed) continue;

    // 규칙 4 — "여기에 두면 어떤 색/행/열이 갈 곳을 잃는다" 한 수 앞보기
    for (let i = 0; i < total && !changed; i += 1) {
      if (!cand[i] || isCat[i]) continue;
      const r = Math.floor(i / size);
      const c = i % size;
      const g = region[i];
      const killed = new Array<boolean>(total).fill(false);
      for (let j = 0; j < total; j += 1) {
        if (!cand[j] || j === i) continue;
        const jr = Math.floor(j / size);
        const jc = j % size;
        if (
          jr === r ||
          jc === c ||
          region[j] === g ||
          (Math.abs(jr - r) <= 1 && Math.abs(jc - c) <= 1)
        ) {
          killed[j] = true;
        }
      }

      let broken = false;
      for (let g2 = 0; g2 < size && !broken; g2 += 1) {
        if (regionDone[g2] || g2 === g) continue;
        if (!hasCand((j) => region[j] === g2 && !killed[j])) broken = true;
      }
      for (let r2 = 0; r2 < size && !broken; r2 += 1) {
        if (rowDone[r2] || r2 === r) continue;
        if (!hasCand((j) => Math.floor(j / size) === r2 && !killed[j])) {
          broken = true;
        }
      }
      for (let c2 = 0; c2 < size && !broken; c2 += 1) {
        if (colDone[c2] || c2 === c) continue;
        if (!hasCand((j) => j % size === c2 && !killed[j])) broken = true;
      }

      if (broken) {
        cand[i] = false;
        changed = true;
      }
    }

    if (!changed) return false; // 더 이상 논리로 못 나감 → 찍어야 하는 판
  }

  return placed === size;
}

const yieldToBrowser = () =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0);
  });

async function generatePuzzle(
  size: number,
  isCancelled: () => boolean
): Promise<Puzzle | null> {
  // 단계마다 걸리는 시간이 크게 달라서 횟수가 아니라 흐른 시간으로 판단한다
  let sliceStart = performance.now();
  const breathe = async () => {
    if (performance.now() - sliceStart < YIELD_AFTER_MS) return;
    await yieldToBrowser();
    sliceStart = performance.now();
  };

  while (!isCancelled()) {
    await breathe();
    const solution = randomSolution(size);
    if (!solution) return null;
    const region = growRegions(size, solution);
    if (!region) continue;

    const catCells = solution.map((c, r) => r * size + c);
    const grown = new Array<number>(size).fill(0);
    region.forEach((g) => {
      grown[g] += 1;
    });
    let score = countSolutions(size, region, SOLUTION_CAP);

    for (let step = 0; step < REFINE_STEPS; step += 1) {
      // 아래에 continue 가 많으므로 반드시 맨 앞에서 검사한다
      await breathe();
      if (isCancelled()) return null;

      if (score === 1 && solvableByLogic(size, region)) {
        return { size, region, solution, colors: pickRegionColors(size) };
      }

      // 경계 칸 하나를 이웃 구역으로 넘겨 보고, 해가 줄거나 유지되면 채택
      const idx = Math.floor(Math.random() * size * size);
      const from = region[idx];
      if (catCells[from] === idx || grown[from] <= 1) continue;

      const r = Math.floor(idx / size);
      const c = idx % size;
      const options: number[] = [];
      for (const [nr, nc] of [
        [r - 1, c],
        [r + 1, c],
        [r, c - 1],
        [r, c + 1],
      ]) {
        if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
        const g = region[nr * size + nc];
        if (g !== from && !options.includes(g)) options.push(g);
      }
      if (!options.length) continue;
      if (!staysConnected(size, region, from, catCells[from], idx)) continue;

      const to = options[Math.floor(Math.random() * options.length)];
      region[idx] = to;
      const next = countSolutions(size, region, SOLUTION_CAP);
      if (next <= score) {
        score = next;
        grown[from] -= 1;
        grown[to] += 1;
      } else {
        region[idx] = from;
      }
    }
    // 여기까지 오면 이 판은 실패 → 처음부터 다시
  }
  return null;
}

/* 판 크기별 가장 빠른 기록(초). 힌트를 쓴 판은 넣지 않는다 */
const BEST_KEY = "jgb-catsudoku-best";
type Bests = Partial<Record<BoardSize, number>>;

function readBests(): Bests {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(BEST_KEY) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    // 0초는 예전 버전의 오류로 남은 값이라 버린다
    return Object.fromEntries(Object.entries(saved).filter(([, sec]) => Number.isFinite(sec) && sec > 0)) as Bests;
  } catch {
    return {};
  }
}

function saveBests(bests: Bests) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(bests));
  } catch {
    // 저장하지 못하면 이번 방문에만 반영된다
  }
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 클리어 화면에 쓰는 "3분 12초" 표기 (1분 미만이면 초만) */
function formatTimeKo(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}분 ${s}초` : `${s}초`;
}

/* ── 시작 화면 규칙 그림 ──────────────────────────────────────
   글로만 적어 두면 "대각선 이웃 금지"가 잘 안 와닿아서,
   고양이를 실제로 얹은 작은 판 3개로 규칙을 보여 준다.
   ─────────────────────────────────────────────────────────── */

/* ── 칸에 얹는 표시 ────────────────────────────────────────
   고양이는 아이콘이 아니라 사진 두 종을 번갈아 쓴다(행 번호 짝/홀 → 반반).
   사진도 X 도 밝은 색 칸 위에서는 묻히기 쉬워서, 둘 다 어두운 그림자를
   테두리처럼 깔아 어떤 구역 색 위에서도 형태가 보이게 한다.
   ─────────────────────────────────────────────────────── */

/** 고양이 사진 2종. 행 번호로 갈라서 판마다 반반씩 나온다. */
const CAT_IMAGES = [catImg1, catImg2];
const catImageForRow = (row: number) => CAT_IMAGES[row % CAT_IMAGES.length];

const CAT_SHADOW = "[filter:drop-shadow(0_0_1.5px_rgba(0,0,0,0.55))]";
const X_SHADOW = "[filter:drop-shadow(0_0_1.5px_rgba(0,0,0,0.85))]";

/** 칸 안에 놓는 고양이 사진. row 로 어느 사진을 쓸지 정한다. */
function CatMark({
  row,
  className = "",
  delay = 0,
}: {
  row: number;
  className?: string;
  /** 애니메이션을 늦출 시간(ms) */
  delay?: number;
}) {
  return (
    <img
      src={catImageForRow(row)}
      alt=""
      draggable={false}
      className={`pointer-events-none h-[86%] w-[86%] select-none object-contain ${CAT_SHADOW} ${className}`}
      style={delay > 0 ? { animationDelay: `${delay}ms` } : undefined}
    />
  );
}

type MiniMark = "cat" | "x" | null;
type MiniCell = { color: string; mark: MiniMark };

/** 예시용 미니 판. colsClass 는 Tailwind 스캔을 위해 완성된 클래스로 받는다. */
function MiniBoard({
  colsClass,
  cells,
  cols,
}: {
  colsClass: string;
  cells: MiniCell[];
  cols: number;
}) {
  return (
    <div className={`grid w-full gap-[2px] ${colsClass}`}>
      {cells.map((cell, i) => (
        <div
          key={i}
          className={`flex aspect-square items-center justify-center rounded-[2px] ${cell.color}`}
        >
          {cell.mark === "cat" ? (
            <CatMark row={Math.floor(i / cols)} />
          ) : cell.mark === "x" ? (
            <X
              strokeWidth={3}
              className={`h-[60%] w-[60%] text-white ${X_SHADOW}`}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}

// 예시 1·2 가 공유하는 4x4 색 배치 (사분면 4색)
const EX_A = "bg-rose-400";
const EX_B = "bg-sky-400";
const EX_C = "bg-amber-300";
const EX_D = "bg-emerald-400";
const EX_QUAD: string[] = [
  EX_A, EX_A, EX_B, EX_B,
  EX_A, EX_A, EX_B, EX_B,
  EX_C, EX_C, EX_D, EX_D,
  EX_C, EX_C, EX_D, EX_D,
];

const buildEx = (marks: Record<number, MiniMark>, colors: string[]): MiniCell[] =>
  colors.map((color, i) => ({ color, mark: marks[i] ?? null }));

// 1) 색마다 딱 한 마리 — 네 색에 고양이 하나씩 (행·열 규칙도 함께 지킨 배치)
const EX_REGION = buildEx({ 1: "cat", 7: "cat", 8: "cat", 14: "cat" }, EX_QUAD);

// 2) 가로·세로에도 한 마리 — 고양이가 선 줄과 열은 전부 X
const EX_LINE = buildEx(
  { 1: "cat", 0: "x", 2: "x", 3: "x", 5: "x", 9: "x", 13: "x" },
  EX_QUAD
);

// 3) 대각선 포함 8방향 금지 — 고양이를 둘러싼 여덟 칸이 전부 X
const EX_NEAR = buildEx(
  { 5: "cat", 0: "x", 1: "x", 2: "x", 4: "x", 6: "x", 8: "x", 9: "x", 10: "x" },
  new Array<string>(16).fill("bg-violet-300")
);

const RULE_EXAMPLES: { cells: MiniCell[]; caption: string }[] = [
  { cells: EX_REGION, caption: "색마다 한 마리" },
  { cells: EX_LINE, caption: "가로·세로도 한 마리" },
  { cells: EX_NEAR, caption: "옆·대각선은 금지" },
];

export default function CatSudokuPage() {
  const [size, setSize] = useState<BoardSize | null>(null);
  const [round, setRound] = useState(0);
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [mistakes, setMistakes] = useState(0);
  const [wrong, setWrong] = useState<{ idx: number; seq: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [hints, setHints] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [confetti, setConfetti] = useState(false);
  // 방금 찾은 고양이. "냥!" 을 띄운다
  const [found, setFound] = useState<{ idx: number; seq: number } | null>(null);
  const [cleared, setCleared] = useState(false); // 결과 창을 띄웠는지
  const [bests, setBests] = useState(readBests);
  const [isRecord, setIsRecord] = useState(false);
  const elapsedMsRef = useRef(0);

  // 두 번 탭 판정용. DOUBLE_TAP_MS 안에 같은 칸을 또 누르면 고양이 시도.
  const lastTapRef = useRef<TapMemo | null>(null);
  // 같은 칸을 연달아 틀려도 빨간 표시가 다시 뜨도록, 매번 새 객체를 만들기 위한 카운터
  const wrongSeqRef = useRef(0);
  // 드래그로 X 를 이어 찍거나 지우는 중의 상태. moved 는 시작 칸을 벗어났는지.
  // mode 는 시작 칸이 X 였는지로 정해진다 — X 에서 시작하면 지나가는 X 를 쭉 지운다.
  const dragRef = useRef<{
    moved: boolean;
    last: number;
    mode: "paint" | "erase";
  } | null>(null);
  // 드래그로 끝난 제스처가 마지막에 click 까지 발생시키는 경우가 있어 한 번 무시한다.
  const skipClickRef = useRef(false);
  // marks 의 최신값 사본. 드래그 중에는 리렌더보다 pointermove 가 빨라 state 를 못 믿는다.
  const marksRef = useRef<Mark[]>([]);

  // 판 생성. 생성 중에 난이도를 바꾸거나 새 문제를 누르면 이전 작업은 버린다.
  useEffect(() => {
    if (size === null) return;
    let cancelled = false;

    setPuzzle(null);
    setMarks([]);
    setMistakes(0);
    setWrong(null);
    setFailed(false);
    setHints(0);
    setElapsed(0);
    setConfetti(false);
    setFound(null);
    setCleared(false);
    setIsRecord(false);
    elapsedMsRef.current = 0;
    lastTapRef.current = null;

    (async () => {
      const next = await generatePuzzle(size, () => cancelled);
      if (cancelled || !next) return;
      setPuzzle(next);
      setMarks(new Array<Mark>(size * size).fill(0));
    })();

    return () => {
      cancelled = true;
    };
  }, [size, round]);

  // 판에 올라간 고양이는 전부 정답 자리다(틀린 시도는 즉시 지워지므로).
  const catCount = useMemo(
    () => marks.reduce<number>((acc, m) => (m === 2 ? acc + 1 : acc), 0),
    [marks]
  );

  const won = puzzle !== null && catCount === puzzle.size;

  // 타이머. 화면이 보일 때만 흐르고 클리어하면 멈춘다
  useEffect(() => {
    if (!puzzle || won) return;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      if (!document.hidden) elapsedMsRef.current += Math.min(now - last, 1500);
      last = now;
      setElapsed(Math.floor(elapsedMsRef.current / 1000));
    };
    const id = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [puzzle, won]);

  // 다 찾으면 기록을 남기고, 고양이들이 차례로 뛴 다음 결과 창을 띄운다
  useEffect(() => {
    if (!won || size === null) return;
    const sec = Math.floor(elapsedMsRef.current / 1000);
    setElapsed(sec);
    const saved = readBests();
    const best = saved[size];
    if (hints === 0 && (best === undefined || sec < best)) {
      const next = { ...saved, [size]: sec };
      saveBests(next);
      setBests(next);
      setIsRecord(best !== undefined);
    }
    const id = window.setTimeout(() => {
      setCleared(true);
      setConfetti(true);
      vibrate([30, 40, 30, 40, 90]);
    }, CLEAR_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [won, size, hints]);

  // 렌더될 때마다 사본을 맞춰 둔다. 드래그 중 연속 갱신은 paintX 가 직접 한다.
  useEffect(() => {
    marksRef.current = marks;
  }, [marks]);

  // 모바일 브라우저의 "위에서 아래로 당겨 새로고침"을 이 페이지에서만 끈다.
  // 판을 쓸어 X 를 찍다가 새로고침이 걸리면 풀던 판이 통째로 날아간다.
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overscrollBehaviorY;
    const prevBody = body.style.overscrollBehaviorY;
    html.style.overscrollBehaviorY = "none";
    body.style.overscrollBehaviorY = "none";
    return () => {
      html.style.overscrollBehaviorY = prevHtml;
      body.style.overscrollBehaviorY = prevBody;
    };
  }, []);

  // 틀린 자리 빨간 표시는 잠깐만
  useEffect(() => {
    if (!wrong) return;
    const id = window.setTimeout(() => setWrong(null), WRONG_FLASH_MS);
    return () => window.clearTimeout(id);
  }, [wrong]);

  // 기회를 다 쓰면 잠깐 보여 준 뒤 아예 새 판으로 넘어간다.
  // (round 가 바뀌면 위 생성 useEffect 가 돌면서 failed 도 함께 풀린다)
  useEffect(() => {
    if (!failed) return;
    const id = window.setTimeout(() => setRound((v) => v + 1), FAIL_DELAY_MS);
    return () => window.clearTimeout(id);
  }, [failed]);

  // "다시 풀기" — 같은 판의 표시만 모두 지운다. 시간, 기회, 힌트는 판 기준이므로 여기서 복구하지 않는다
  // (되돌려 주면 다시 풀기를 눌러 가며 정답을 찍어 보거나, 외운 답으로 기록을 줄일 수 있다).
  const resetBoard = (total: number) => {
    setMarks(new Array<Mark>(total).fill(0));
    setFound(null);
    lastTapRef.current = null;
  };

  // 판을 함께 비운다. 다 푼 판이 남아 있으면 크기를 고르는 순간 새 크기를 깬 것으로 처리된다
  const chooseSize = () => {
    setSize(null);
    setPuzzle(null);
    setMarks([]);
    setCleared(false);
    setConfetti(false);
  };

  const tryPlaceCat = (idx: number) => {
    if (!puzzle) return;
    const n = puzzle.size;
    const isCorrect = puzzle.solution[Math.floor(idx / n)] === idx % n;

    if (isCorrect) {
      vibrate([20, 40, 45]); // 고양이가 튀어나오는 순간
      setFound({ idx, seq: ++wrongSeqRef.current });
      setMarks((prev) => {
        const next = [...prev];
        next[idx] = 2;
        return next;
      });
      return;
    }

    // 틀렸으면 그 칸은 비워 두고 기회를 하나 쓴다
    setMarks((prev) => {
      const next = [...prev];
      next[idx] = 0;
      return next;
    });
    vibrate([60, 40, 60]);
    wrongSeqRef.current += 1;
    setWrong({ idx, seq: wrongSeqRef.current });

    const used = mistakes + 1;
    setMistakes(used);
    if (used >= MAX_MISTAKES) setFailed(true); // 잠시 뒤 새 판으로 교체된다
  };

  /**
   * 드래그가 지나간 칸을 mode 에 맞게 바꾼다. 고양이는 어느 쪽이든 건드리지 않는다.
   * paint = 빈 칸에만 X 를 찍고, erase = 이미 찍힌 X 만 지운다.
   */
  const applyDrag = (idx: number, mode: "paint" | "erase") => {
    const current = marksRef.current[idx] ?? 0;
    if (mode === "paint" ? current !== 0 : current !== 1) return;
    const next = [...marksRef.current];
    next[idx] = mode === "paint" ? 1 : 0;
    marksRef.current = next; // 다음 pointermove 가 이 값을 보게 한다
    setMarks(next);
    vibrate(8); // 한 칸씩 지나가는 감각. 탭(12)보다 약하게
  };

  /** 좌표 아래에 있는 칸 번호. 손가락이 옮겨간 칸을 찾는 용도. */
  const cellAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y);
    const raw = el?.closest<HTMLElement>("[data-cell]")?.dataset.cell;
    return raw === undefined ? null : Number(raw);
  };

  const handlePointerDown = (e: ReactPointerEvent) => {
    skipClickRef.current = false;
    if (!puzzle || won || failed) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const start = cellAt(e.clientX, e.clientY) ?? -1;
    // X 에서 시작하면 지우기, 그 외(빈 칸·고양이·판 밖)에서 시작하면 찍기
    const mode = (marksRef.current[start] ?? 0) === 1 ? "erase" : "paint";
    dragRef.current = { moved: false, last: start, mode };
  };

  const handlePointerMove = (e: ReactPointerEvent) => {
    const drag = dragRef.current;
    if (!drag || !puzzle || won || failed) return;
    // 판 밖에서 마우스를 놓으면 pointerup 이 오지 않는다. 버튼을 뗀 채 돌아왔으면 드래그를 끝낸다
    if (e.pointerType === "mouse" && e.buttons === 0) {
      dragRef.current = null;
      return;
    }
    const idx = cellAt(e.clientX, e.clientY);
    if (idx === null || idx === drag.last) return;

    // 시작 칸을 벗어난 순간부터 드래그로 본다 → 시작 칸도 같이 X 를 찍는다
    if (!drag.moved) {
      drag.moved = true;
      lastTapRef.current = null; // 두 번 탭 판정은 무효
      if (drag.last >= 0) applyDrag(drag.last, drag.mode);
    }
    drag.last = idx;
    applyDrag(idx, drag.mode);
  };

  const handlePointerEnd = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (drag?.moved) skipClickRef.current = true;
  };

  const handleCell = (idx: number) => {
    if (skipClickRef.current) {
      skipClickRef.current = false;
      return;
    }
    if (!puzzle || won || failed) return;
    const current = marks[idx] ?? 0;
    const now = performance.now();
    const action = resolveTap(current, idx, now, lastTapRef.current);

    // 고양이를 누르면 지운다
    if (action === "clearCat") {
      lastTapRef.current = null;
      setMarks((prev) => {
        const next = [...prev];
        next[idx] = 0;
        return next;
      });
      return;
    }

    if (action === "tryCat") {
      lastTapRef.current = null;
      tryPlaceCat(idx);
      return;
    }

    // 한 번 탭 = X 켜기/끄기
    vibrate(12); // 고양이(35)보다 약하게 — 표시만 바뀐다는 감각
    lastTapRef.current = { idx, at: now };
    setMarks((prev) => {
      const next = [...prev];
      next[idx] = current === 1 ? 0 : 1;
      return next;
    });
  };

  const handleHint = () => {
    if (!puzzle || won || failed || hints >= MAX_HINTS) return;
    const n = puzzle.size;
    const remaining = puzzle.solution
      .map((c, r) => r * n + c)
      .filter((i) => marks[i] !== 2);
    if (!remaining.length) return;
    const pick = remaining[Math.floor(Math.random() * remaining.length)];
    vibrate([20, 40, 45]);
    setFound({ idx: pick, seq: ++wrongSeqRef.current });
    setMarks((prev) => {
      const next = [...prev];
      next[pick] = 2;
      return next;
    });
    setHints((h) => h + 1);
  };

  // 1) 난이도 선택 화면
  if (size === null) {
    return (
      <GameLayout title="색상 스도쿠">
        <div className="flex flex-col gap-4 text-sm text-slate-100">
          <section className="rounded-lg border border-slate-700 bg-slate-800/80 p-4">
            <h2 className="mb-1 text-base font-semibold text-strong">
              판 크기 선택
            </h2>
            <p className="mb-3 text-[13px] leading-relaxed text-slate-300">
              고르면 그때마다 새로운 판이 만들어집니다. 모든 판은 답이 하나뿐이고
              찍지 않고 논리로만 풀 수 있습니다.
            </p>
            <div className="grid grid-cols-3 gap-2">
              {SIZE_OPTIONS.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setSize(n)}
                  className="rounded-md bg-slate-900 px-3 py-3 font-semibold text-slate-100 shadow-sm transition hover:bg-slate-700"
                >
                  <span className="block text-base">{SIZE_LABELS[n]}</span>
                  <span className="mt-0.5 block text-xs text-slate-400">
                    {n}×{n}
                  </span>
                  <span className="mt-1 block text-xs font-bold tabular-nums text-amber-500">
                    {bests[n] === undefined ? "기록 없음" : `최고 ${formatTime(bests[n])}`}
                  </span>
                </button>
              ))}
            </div>
          </section>

          {/* 규칙 그림 — 글보다 판을 보는 쪽이 빠르다 */}
          <section className="rounded-lg border border-slate-700 bg-slate-800/80 p-4">
            <h3 className="mb-3 text-base font-semibold text-strong">
              이렇게 풀어요
            </h3>
            <div className="grid grid-cols-3 gap-3">
              {RULE_EXAMPLES.map((ex) => (
                <div key={ex.caption} className="flex flex-col gap-1.5">
                  <MiniBoard colsClass="grid-cols-4" cols={4} cells={ex.cells} />
                  <p className="text-center text-[12px] font-medium leading-snug text-slate-300">
                    {ex.caption}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-slate-400">
              세 조건을 모두 만족하는 자리에만 고양이가 숨어 있습니다. X 는
              고양이가 없다고 확신한 칸에 직접 찍어 두는 표시입니다.
            </p>
          </section>

          <section className="rounded-lg border border-slate-700 bg-slate-800/80 p-4 text-[13px] leading-relaxed text-slate-300">
            <h3 className="mb-1.5 text-base font-semibold text-strong">규칙</h3>
            <ul className="list-inside list-disc space-y-1">
              <li>같은 색 안에 고양이는 딱 한 마리입니다.</li>
              <li>가로줄과 세로줄에도 고양이는 한 마리씩만 있습니다.</li>
              <li>
                고양이끼리는 대각선을 포함해 붙어 있을 수 없습니다(주변 8칸).
              </li>
              <li>모든 색에서 고양이를 찾으면 클리어입니다.</li>
            </ul>
            <h3 className="mb-1.5 mt-4 text-base font-semibold text-strong">
              조작
            </h3>
            <ul className="list-inside list-disc space-y-1">
              <li>빈 칸을 한 번 탭하면 X, X 를 다시 탭하면 지워집니다.</li>
              <li>같은 칸을 연속으로 두 번 탭하면 고양이를 놓습니다.</li>
              <li>판 위를 쭉 쓸면 지나간 빈 칸에 X 가 한 번에 찍힙니다.</li>
              <li>
                고양이가 없는 자리에 놓으면 기회가 줄고,{" "}
                <span className="font-semibold text-rose-400">
                  {MAX_MISTAKES}번
                </span>{" "}
                다 쓰면 아예 새 문제로 바뀝니다.
              </li>
              <li>힌트는 판마다 {MAX_HINTS}번만 쓸 수 있습니다.</li>
            </ul>
          </section>
        </div>
      </GameLayout>
    );
  }

  // 2) 판 생성 중
  if (!puzzle) {
    return (
      <GameLayout title="색상 스도쿠">
        <div className="flex flex-col items-center justify-center gap-3 py-24 text-sm text-slate-300">
          <Cat size={40} className="animate-bounce text-slate-400" />
          <p>
            {size}×{size} 판을 만들고 있어요…
          </p>
          <p className="text-[11px] text-slate-400">
            답이 하나뿐인지 검사하는 중입니다.
          </p>
        </div>
      </GameLayout>
    );
  }

  const n = size; // 위 분기에서 null 이 걸러졌고 puzzle.size 와 항상 같다
  const chancesLeft = MAX_MISTAKES - mistakes;

  // 3) 게임 화면
  return (
    <GameLayout title="색상 스도쿠">
      <div className="flex flex-col gap-3 text-sm text-slate-100">
        {/* 진행 상황 */}
        <section className="rounded-lg border border-slate-700 bg-slate-800/80 p-3 text-sm">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-base font-bold text-emerald-300">
                {SIZE_LABELS[n]} · {n}×{n}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-300">
                <span>
                  찾은 고양이{" "}
                  <span className="font-bold text-strong">
                    {catCount}/{n}
                  </span>
                </span>
                <span className="text-slate-500">·</span>
                <span>
                  시간{" "}
                  <span className="font-bold text-strong">
                    {formatTime(elapsed)}
                  </span>
                </span>
                <span className="text-slate-500">·</span>
                <span className="flex items-center gap-1">
                  기회
                  <span className="flex items-center gap-1">
                    {Array.from({ length: MAX_MISTAKES }, (_, i) => (
                      <span
                        key={i}
                        className={`h-2.5 w-2.5 rounded-full ${
                          i < chancesLeft ? "bg-rose-400" : "bg-slate-600"
                        }`}
                      />
                    ))}
                  </span>
                </span>
                {hints > 0 ? (
                  <>
                    <span className="text-slate-500">·</span>
                    <span>힌트 {hints}회</span>
                  </>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={chooseSize}
              className="shrink-0 rounded-md bg-slate-700 px-2.5 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-600"
            >
              난이도 변경
            </button>
          </div>

          {/* 클리어 문구는 중앙 팝업이 대신한다 */}
          {won ? (
            <p className="mt-2 text-[13px] font-bold text-emerald-500">모두 찾았어요!</p>
          ) : failed ? (
            <p className="mt-2 text-[13px] text-rose-400">
              기회를 모두 썼어요. 새 문제로 바꿉니다…
            </p>
          ) : wrong ? (
            <p className="mt-2 text-[13px] text-rose-400">
              여긴 고양이가 없어요. 남은 기회 {chancesLeft}번.
            </p>
          ) : (
            <p className="mt-2 text-[13px] text-slate-300">
              색마다 고양이 한 마리. 같은 줄·열·대각선 이웃은 안 됩니다.
            </p>
          )}
        </section>

        {/* 판 — 테두리 없이 칸끼리 아주 좁은 간격만 두어 색으로 구역을 구분한다.
            touch-none: 판 위 드래그는 스크롤/당겨 새로고침이 아니라 X 찍기로 쓴다.
            (판 밖 여백에서는 그대로 스크롤된다) */}
        <section className="flex justify-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerEnd}
            onPointerCancel={handlePointerEnd}
            className={`${wrong ? "animate-cat-no" : ""} grid aspect-square w-full touch-none gap-[2px] ${GRID_COLS[n]} ${GRID_ROWS[n]}`}
          >
            {puzzle.region.map((g, idx) => {
              const r = Math.floor(idx / n);
              const c = idx % n;
              const mark = marks[idx] ?? 0;
              const isWrong = wrong !== null && wrong.idx === idx;
              const cellClasses = [
                puzzle.colors[g] ?? "bg-zinc-300",
                isWrong ? "ring-2 ring-inset ring-red-700" : "",
                mark === 2 ? "relative z-10" : "", // 튀어나온 고양이가 옆 칸에 가려지지 않게
              ].join(" ");

              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleCell(idx)}
                  data-cell={idx}
                  aria-label={`${r + 1}행 ${c + 1}열, ${g + 1}번 색, ${isWrong ? "고양이 없음" : mark === 2 ? "고양이" : mark === 1 ? "X 표시" : "빈칸"}`}
                  className={`flex h-full w-full min-h-0 min-w-0 touch-none select-none items-center justify-center rounded-md p-0 transition active:brightness-90 ${cellClasses}`}
                >
                  {isWrong ? (
                    <CatMark
                      row={r}
                      className="animate-pulse [filter:drop-shadow(0_0_2px_rgb(185,28,28))]"
                    />
                  ) : mark === 2 ? (
                    <>
                      <CatMark
                        // key: 클리어하면 뛰는 동작으로 새로 시작한다
                        key={won ? "hop" : "pop"}
                        row={r}
                        className={won ? "animate-cat-hop" : failed ? "animate-cat-hide" : found?.idx === idx ? "animate-cat-pop" : ""}
                        delay={won ? 450 + r * HOP_STEP_MS : 0}
                      />
                      {found?.idx === idx && (
                        <span
                          key={found.seq}
                          className="animate-meow pointer-events-none absolute -top-5 left-1/2 whitespace-nowrap rounded-full bg-zinc-900 px-2 py-0.5 text-xs font-extrabold text-white"
                        >
                          냥!
                        </span>
                      )}
                    </>
                  ) : mark === 1 ? (
                    <X
                      strokeWidth={3}
                      className={`h-[62%] w-[62%] text-white ${X_SHADOW}`}
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        </section>

        {/* 조작 */}
        <section className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => resetBoard(n * n)}
              disabled={won || failed}
              className="flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-2 py-2.5 text-sm font-semibold text-slate-100 shadow-sm transition hover:bg-slate-700 disabled:opacity-40"
            >
              <RotateCcw size={16} /> 다시 풀기
            </button>
            <button
              type="button"
              onClick={handleHint}
              disabled={won || failed || hints >= MAX_HINTS}
              className="flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-2 py-2.5 text-sm font-semibold text-slate-100 shadow-sm transition hover:bg-slate-700 disabled:opacity-40"
            >
              <Lightbulb size={16} /> 힌트 {MAX_HINTS - hints}
            </button>
            <button
              type="button"
              onClick={() => setRound((v) => v + 1)}
              className="flex items-center justify-center gap-1.5 rounded-md bg-slate-900 px-2 py-2.5 text-sm font-semibold text-slate-100 shadow-sm transition hover:bg-slate-700"
            >
              <Shuffle size={16} /> 새 문제
            </button>
          </div>

          <p className="mt-2.5 text-[13px] leading-relaxed text-slate-400">
            한 번 탭 = X 표시/해제 · 연속 두 번 탭 = 고양이 · 고양이 탭 =
            지우기 · 쓸어서 X 여러 칸
            <br />
            X 는 자동으로 찍히지 않습니다. 힌트는 판마다 {MAX_HINTS}번, 고양이를
            틀릴 기회는 {MAX_MISTAKES}번(다 쓰면 새 문제로 바뀝니다).
          </p>
        </section>
      </div>

      {/* 클리어 팝업 — 걸린 시간과 다음 판 버튼을 화면 한가운데 띄운다.
          판이 뒤에 그대로 보이도록 배경은 어둡게만 깐다(스크림은 두 테마 모두 검정). */}
      {cleared ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6">
          <div className="w-full max-w-xs rounded-2xl border border-veil/10 bg-slate-800 p-6 text-center shadow-2xl">
            <div className="flex justify-center">
              {[0, 1, 2].map((i) => (
                <CatMark key={i} row={i} className="animate-cat-hop !h-16 !w-16" delay={150 + i * 120} />
              ))}
            </div>
            <h2 className="mt-2 text-2xl font-bold text-strong">클리어!</h2>
            <p className="mt-1 text-sm text-slate-300">
              고양이 {n}마리를 모두 찾았어요
            </p>

            <div className="mt-4 rounded-xl bg-slate-900 px-4 py-3">
              <div className="text-xs text-slate-400">걸린 시간</div>
              <div className="mt-0.5 text-3xl font-bold text-emerald-300">
                {formatTimeKo(elapsed)}
              </div>
              <div className="mt-1 text-xs text-slate-400">
                {SIZE_LABELS[n]} · {n}×{n}
                {hints > 0 ? ` · 힌트 ${hints}회(기록 제외)` : ""}
              </div>
              {isRecord ? (
                <div className="mt-1 text-sm font-bold text-amber-500">가장 빠른 기록!</div>
              ) : bests[n] !== undefined ? (
                <div className="mt-1 text-xs font-semibold text-slate-400">최고 {formatTime(bests[n])}</div>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => setRound((v) => v + 1)}
              className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-3 text-base font-bold text-white shadow-sm transition hover:bg-emerald-500"
            >
              <Shuffle size={18} /> 다음 판 시작
            </button>
            <button
              type="button"
              onClick={chooseSize}
              className="mt-2 w-full rounded-xl bg-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-100 transition hover:bg-slate-600"
            >
              판 크기 다시 선택
            </button>
          </div>
        </div>
      ) : null}

      <Confetti
        run={confetti}
        duration={1200}
        onEnd={() => setConfetti(false)}
      />
    </GameLayout>
  );
}
