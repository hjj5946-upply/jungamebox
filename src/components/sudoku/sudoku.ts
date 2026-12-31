import { shuffle } from "../../lib/shuffle";

type Cell = { row: number; col: number };

export const DIFFICULTIES = ["beginner", "easy", "normal", "advanced", "expert", "extreme"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  beginner: "초보",
  easy: "쉬움",
  normal: "보통",
  advanced: "숙련",
  expert: "고수",
  extreme: "극한",
};

// 난이도별 남겨둘 숫자 개수(대략적인 난이도 감만 조절).
// 답이 하나뿐이어야 하므로 극한은 이보다 1~2개 많이 남을 수 있다.
const CLUES_BY_DIFF: Record<Difficulty, number> = {
  beginner: 42,
  easy: 38,
  normal: 34,
  advanced: 30,
  expert: 26,
  extreme: 22,
};

// 기준 정답 1개 (여기서 랜덤 변형해서 새로운 정답을 만듦)
const BASE_SOLUTION: number[][] = [
  [4, 3, 5, 2, 6, 9, 7, 8, 1],
  [6, 8, 2, 5, 7, 1, 4, 9, 3],
  [1, 9, 7, 8, 3, 4, 5, 6, 2],
  [8, 2, 6, 1, 9, 5, 3, 4, 7],
  [3, 7, 4, 6, 8, 2, 9, 1, 5],
  [9, 5, 1, 7, 4, 3, 6, 2, 8],
  [5, 1, 9, 3, 2, 6, 8, 7, 4],
  [2, 4, 8, 9, 5, 7, 1, 3, 6],
  [7, 6, 3, 4, 1, 8, 2, 5, 9],
];

function cloneGrid(grid: number[][]): number[][] {
  return grid.map((row) => [...row]);
}

// 숫자(1~9) 매핑 섞기
function permuteNumbers(grid: number[][]): number[][] {
  const mapping = new Map<number, number>();
  const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (let d = 1; d <= 9; d++) {
    mapping.set(d, digits[d - 1]);
  }
  const out = cloneGrid(grid);
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const v = out[r][c];
      out[r][c] = mapping.get(v)!;
    }
  }
  return out;
}

function swapRows(grid: number[][], r1: number, r2: number): void {
  const tmp = grid[r1];
  grid[r1] = grid[r2];
  grid[r2] = tmp;
}

function swapCols(grid: number[][], c1: number, c2: number): void {
  for (let r = 0; r < 9; r++) {
    const tmp = grid[r][c1];
    grid[r][c1] = grid[r][c2];
    grid[r][c2] = tmp;
  }
}

// 같은 밴드(3행 묶음) 내에서 임의의 두 행을 교환
function randomRowSwapInBand(grid: number[][]) {
  const band = Math.floor(Math.random() * 3); // 0,1,2
  const base = band * 3;
  const rows = shuffle([0, 1, 2]);
  swapRows(grid, base + rows[0], base + rows[1]);
}

// 같은 스택(3열 묶음) 내에서 임의의 두 열을 교환
function randomColSwapInStack(grid: number[][]) {
  const stack = Math.floor(Math.random() * 3);
  const base = stack * 3;
  const cols = shuffle([0, 1, 2]);
  swapCols(grid, base + cols[0], base + cols[1]);
}

// 밴드(3행 묶음)끼리 교환
function randomRowBandSwap(grid: number[][]) {
  const bands = shuffle([0, 1, 2]);
  const b1 = bands[0];
  const b2 = bands[1];
  for (let i = 0; i < 3; i++) {
    swapRows(grid, b1 * 3 + i, b2 * 3 + i);
  }
}

// 스택(3열 묶음)끼리 교환
function randomColStackSwap(grid: number[][]) {
  const stacks = shuffle([0, 1, 2]);
  const s1 = stacks[0];
  const s2 = stacks[1];
  for (let i = 0; i < 3; i++) {
    swapCols(grid, s1 * 3 + i, s2 * 3 + i);
  }
}

// 기준 해답을 여러 번 랜덤 변형해서 새로운 해답 생성
function generateRandomSolution(): number[][] {
  let grid = cloneGrid(BASE_SOLUTION);
  grid = permuteNumbers(grid);

  const rowSwaps = 6;
  const colSwaps = 6;
  const bandSwaps = 2;
  const stackSwaps = 2;

  for (let i = 0; i < rowSwaps; i++) randomRowSwapInBand(grid);
  for (let i = 0; i < colSwaps; i++) randomColSwapInStack(grid);
  for (let i = 0; i < bandSwaps; i++) randomRowBandSwap(grid);
  for (let i = 0; i < stackSwaps; i++) randomColStackSwap(grid);

  return grid;
}

// 답이 정확히 하나인지 검사. 후보가 가장 적은 칸부터 채우며 두 번째 답을 찾으면 멈춘다.
function hasUniqueSolution(puzzle: number[][]): boolean {
  // 행/열/박스별로 이미 쓴 숫자를 비트로 기록
  const rows = Array(9).fill(0);
  const cols = Array(9).fill(0);
  const boxes = Array(9).fill(0);
  const empty: Cell[] = [];

  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      const v = puzzle[r][c];
      if (v === 0) {
        empty.push({ row: r, col: c });
        continue;
      }
      rows[r] |= 1 << v;
      cols[c] |= 1 << v;
      boxes[Math.floor(r / 3) * 3 + Math.floor(c / 3)] |= 1 << v;
    }
  }

  let found = 0;

  const search = (left: number) => {
    if (left === 0) {
      found++;
      return;
    }

    let best = -1;
    let bestMask = 0;
    let bestCount = 10;
    for (let i = 0; i < left; i++) {
      const { row, col } = empty[i];
      const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
      const mask = ~(rows[row] | cols[col] | boxes[box]) & 0b1111111110;
      let count = 0;
      for (let m = mask; m; m &= m - 1) count++;
      if (count < bestCount) {
        best = i;
        bestMask = mask;
        bestCount = count;
        if (count <= 1) break;
      }
    }
    if (bestCount === 0) return;

    // 고른 칸을 끝으로 보내 탐색 대상에서 빼고, 끝나면 되돌린다
    const cell = empty[best];
    empty[best] = empty[left - 1];
    empty[left - 1] = cell;
    const { row, col } = cell;
    const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);

    for (let m = bestMask; m && found < 2; m &= m - 1) {
      const bit = m & -m;
      rows[row] |= bit;
      cols[col] |= bit;
      boxes[box] |= bit;
      search(left - 1);
      rows[row] ^= bit;
      cols[col] ^= bit;
      boxes[box] ^= bit;
    }

    empty[left - 1] = empty[best];
    empty[best] = cell;
  };

  search(empty.length);
  return found === 1;
}

// 목표 개수까지 못 지우면 새 정답으로 다시 시도하는 최대 횟수
const MAX_ATTEMPTS = 12;

// 난이도별 퍼즐 생성. 답이 하나로 유지되는 칸만 지운다.
export function generateSudoku(diff: Difficulty): number[] {
  const targetClues = CLUES_BY_DIFF[diff];
  let best: number[][] = [];
  let bestFilled = 82;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const puzzle = generateRandomSolution();
    let filled = 81;

    for (const idx of shuffle(Array.from({ length: 81 }, (_, i) => i))) {
      if (filled <= targetClues) break;
      const r = Math.floor(idx / 9);
      const c = idx % 9;
      const value = puzzle[r][c];
      puzzle[r][c] = 0;
      if (hasUniqueSolution(puzzle)) filled--;
      else puzzle[r][c] = value;
    }

    if (filled < bestFilled) {
      best = puzzle;
      bestFilled = filled;
    }
    if (bestFilled <= targetClues) break;
  }

  return best.flat();
}


/* ────────────── 풀이 ──────────────
 * 판은 왼쪽 위부터 81칸을 한 줄로 늘어놓은 배열이다. 0 은 빈칸. */

const ALL = Array.from({ length: 81 }, (_, i) => i);
export const rowOf = (i: number) => Math.floor(i / 9);
export const colOf = (i: number) => i % 9;
const boxOf = (i: number) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

/** 가로줄 9개, 세로줄 9개, 3×3 칸 9개 */
const UNITS = [rowOf, colOf, boxOf].flatMap((of) => Array.from({ length: 9 }, (_, n) => ALL.filter((i) => of(i) === n)));
const unitsOf = (cell: number) => UNITS.filter((unit) => unit.includes(cell));

/** 같은 가로줄, 세로줄, 3×3 칸에 있는 다른 칸들 */
export const PEERS = ALL.map((i) => new Set(unitsOf(i).flat().filter((j) => j !== i)));

/** 규칙에 어긋난 칸 */
export const conflictsOf = (board: number[]) =>
  new Set(ALL.filter((i) => board[i] !== 0 && [...PEERS[i]].some((j) => board[j] === board[i])));

/** cell 을 채워서 완성된 줄과 칸 */
export const finishedUnits = (board: number[], cell: number) =>
  unitsOf(cell).filter((unit) => new Set(unit.map((i) => board[i]).filter((v) => v !== 0)).size === 9);

/** 빈칸 없이 규칙을 지켰으면 정답이다. 답이 하나뿐인 판이라 따로 비교하지 않는다 */
export const isSolved = (board: number[]) => !board.includes(0) && conflictsOf(board).size === 0;

/* ────────────── 보관 ────────────── */

export type Game = {
  difficulty: Difficulty;
  puzzle: number[];
  board: number[];
  /** 칸마다 메모한 숫자. n 번째 비트가 숫자 n */
  notes: number[];
  elapsedMs: number;
};

const GAME_KEY = "jgb-sudoku-game";
const BEST_KEY = "jgb-sudoku-best";

const isGrid = (v: unknown, max: number): v is number[] =>
  Array.isArray(v) && v.length === 81 && v.every((n) => Number.isInteger(n) && n >= 0 && n <= max);

/** 풀던 판. 없거나 망가졌으면 null */
export function loadGame(): Game | null {
  try {
    const g = JSON.parse(localStorage.getItem(GAME_KEY) ?? "null") as Game | null;
    if (!g || !DIFFICULTIES.includes(g.difficulty) || !Number.isFinite(g.elapsedMs)) return null;
    if (!isGrid(g.puzzle, 9) || !isGrid(g.board, 9) || !isGrid(g.notes, 1022)) return null;
    return g.puzzle.every((v, i) => v === 0 || g.board[i] === v) ? g : null;
  } catch {
    return null;
  }
}

export function storeGame(game: Game | null) {
  try {
    if (game) localStorage.setItem(GAME_KEY, JSON.stringify(game));
    else localStorage.removeItem(GAME_KEY);
  } catch {
    // 저장하지 못하면 이번 방문에만 이어진다
  }
}

export type Bests = Partial<Record<Difficulty, number>>;

/** 난이도별 가장 빠른 기록(초) */
export function readBests(): Bests {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(BEST_KEY) ?? "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(Object.entries(saved).filter(([, sec]) => Number.isFinite(sec) && sec > 0)) as Bests;
  } catch {
    return {};
  }
}

export function saveBests(bests: Bests) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(bests));
  } catch {
    // 저장하지 못하면 이번 방문에만 반영된다
  }
}

export const formatTime = (sec: number) => {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const two = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${two(m)}:${two(sec % 60)}` : `${m}:${two(sec % 60)}`;
};
