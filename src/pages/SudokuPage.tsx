import { useEffect, useState } from "react";
import GameLayout from "../layouts/GameLayout";

type Cell = {
  row: number;
  col: number;
};

type DifficultyKey =
  | "beginner"
  | "easy"
  | "normal"
  | "advanced"
  | "expert"
  | "extreme";

const DIFFICULTY_LABELS: Record<DifficultyKey, string> = {
  beginner: "초보",
  easy: "쉬움",
  normal: "보통",
  advanced: "숙련",
  expert: "고수",
  extreme: "극한",
};

// 난이도별 남겨둘 숫자 개수(대략적인 난이도 감만 조절).
// 답이 하나뿐이어야 하므로 극한은 이보다 1~2개 많이 남을 수 있다.
const CLUES_BY_DIFF: Record<DifficultyKey, number> = {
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

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// 숫자(1~9) 매핑 섞기
function permuteNumbers(grid: number[][]): number[][] {
  const mapping = new Map<number, number>();
  const digits = shuffleArray([1, 2, 3, 4, 5, 6, 7, 8, 9]);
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
  const rows = shuffleArray([0, 1, 2]);
  swapRows(grid, base + rows[0], base + rows[1]);
}

// 같은 스택(3열 묶음) 내에서 임의의 두 열을 교환
function randomColSwapInStack(grid: number[][]) {
  const stack = Math.floor(Math.random() * 3);
  const base = stack * 3;
  const cols = shuffleArray([0, 1, 2]);
  swapCols(grid, base + cols[0], base + cols[1]);
}

// 밴드(3행 묶음)끼리 교환
function randomRowBandSwap(grid: number[][]) {
  const bands = shuffleArray([0, 1, 2]);
  const b1 = bands[0];
  const b2 = bands[1];
  for (let i = 0; i < 3; i++) {
    swapRows(grid, b1 * 3 + i, b2 * 3 + i);
  }
}

// 스택(3열 묶음)끼리 교환
function randomColStackSwap(grid: number[][]) {
  const stacks = shuffleArray([0, 1, 2]);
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
function generateSudoku(diff: DifficultyKey): number[][] {
  const targetClues = CLUES_BY_DIFF[diff];
  let best: number[][] = [];
  let bestFilled = 82;

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const puzzle = generateRandomSolution();
    let filled = 81;

    for (const idx of shuffleArray(Array.from({ length: 81 }, (_, i) => i))) {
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

  return best;
}

// 현재 상태에서 규칙 위반 여부 체크
function getInvalidMap(board: number[][]): boolean[][] {
  const invalid: boolean[][] = Array.from({ length: 9 }, () =>
    Array(9).fill(false)
  );

  // 행
  for (let r = 0; r < 9; r++) {
    const seen = new Map<number, number[]>();
    for (let c = 0; c < 9; c++) {
      const v = board[r][c];
      if (!v) continue;
      const arr = seen.get(v) ?? [];
      arr.push(c);
      seen.set(v, arr);
    }
    for (const [, cols] of seen) {
      if (cols.length > 1) {
        cols.forEach((c) => (invalid[r][c] = true));
      }
    }
  }

  // 열
  for (let c = 0; c < 9; c++) {
    const seen = new Map<number, number[]>();
    for (let r = 0; r < 9; r++) {
      const v = board[r][c];
      if (!v) continue;
      const arr = seen.get(v) ?? [];
      arr.push(r);
      seen.set(v, arr);
    }
    for (const [, rows] of seen) {
      if (rows.length > 1) {
        rows.forEach((r) => (invalid[r][c] = true));
      }
    }
  }

  // 3x3 박스
  for (let br = 0; br < 3; br++) {
    for (let bc = 0; bc < 3; bc++) {
      const seen = new Map<number, Cell[]>();
      for (let r = br * 3; r < br * 3 + 3; r++) {
        for (let c = bc * 3; c < bc * 3 + 3; c++) {
          const v = board[r][c];
          if (!v) continue;
          const arr = seen.get(v) ?? [];
          arr.push({ row: r, col: c });
          seen.set(v, arr);
        }
      }
      for (const [, cells] of seen) {
        if (cells.length > 1) {
          cells.forEach(({ row, col }) => {
            invalid[row][col] = true;
          });
        }
      }
    }
  }

  return invalid;
}

function isBoardComplete(board: number[][]): boolean {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (board[r][c] === 0) return false;
    }
  }
  return true;
}

export default function SudokuPage() {
  const [difficulty, setDifficulty] = useState<DifficultyKey | null>(null);
  const [basePuzzle, setBasePuzzle] = useState<number[][] | null>(null);
  const [board, setBoard] = useState<number[][] | null>(null);
  const [selected, setSelected] = useState<Cell | null>(null);
  // 🔥 숫자 변경(기존 값 있는 칸 수정/삭제) 횟수
  const [changeCount, setChangeCount] = useState(0);
  const MAX_CHANGES = 3;

  const isReady = difficulty !== null && basePuzzle && board;

  // 규칙 위반 / 클리어 여부는 보드에서 바로 계산한다.
  // 빈칸 없이 규칙을 지켰으면 정답이다. (저장해 둔 답과 비교하지 않는다)
  const invalidMap = board ? getInvalidMap(board) : null;
  const isComplete = board !== null && isBoardComplete(board);
  const isSolved =
    isComplete && invalidMap !== null && !invalidMap.some((row) => row.includes(true));

  const isCellFixed = (row: number, col: number): boolean => {
    if (!basePuzzle) return false;
    return basePuzzle[row][col] !== 0;
  };

  const startNewGame = (diff: DifficultyKey) => {
    const puzzle = generateSudoku(diff);
    setDifficulty(diff);
    setBasePuzzle(puzzle);
    setBoard(cloneGrid(puzzle));
    setSelected(null);
    setChangeCount(0); // 변경 기회 초기화
  };

  const failAndRestartIfNeeded = () => {
    if (!difficulty) return;
    alert("입력한 숫자를 변경할 수 있는 기회(3회)를 모두 사용했습니다.\n새로운 판으로 다시 시작합니다.");
    startNewGame(difficulty);
  };

  // 선택한 칸에 숫자를 넣는다. 0 이면 지우기. (숫자 패드와 키보드가 함께 사용)
  const inputValue = (num: number) => {
    if (!selected || !board || isSolved) return;
    const { row, col } = selected;
    if (isCellFixed(row, col)) return;

    const current = board[row][col];
    if (current === num) return;

    // 이미 넣은 숫자를 바꾸거나 지우는 경우만 카운트
    if (current !== 0) {
      if (changeCount >= MAX_CHANGES) {
        failAndRestartIfNeeded();
        return;
      }
      setChangeCount((prev) => prev + 1);
    }

    const next = cloneGrid(board);
    next[row][col] = num;
    setBoard(next);
  };

  // 키보드 입력. 항상 최신 inputValue 를 쓰도록 렌더마다 다시 등록한다.
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key >= "1" && e.key <= "9") inputValue(Number(e.key));
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") inputValue(0);
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const handleCellClick = (row: number, col: number) => {
    if (!board) return;
    setSelected({ row, col });
  };

  const handleReset = () => {
    if (!basePuzzle) return;
    setBoard(cloneGrid(basePuzzle));
    setSelected(null);
    setChangeCount(0); // 현재 판 다시 시작 → 변경 기회 초기화
  };

  const handleChangeDifficulty = () => {
    setDifficulty(null);
    setBasePuzzle(null);
    setBoard(null);
    setSelected(null);
    setChangeCount(0);
  };

  // 1) 난이도 선택 화면
  if (!isReady) {
    return (
      <GameLayout title="스도쿠">
        <div className="flex flex-col gap-4 text-slate-100 text-sm">
          <section className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
            <h2 className="mb-1 text-xs font-semibold text-slate-200">
              난이도 선택
            </h2>
            <p className="mb-2 text-[11px] text-slate-300">
              플레이할 난이도를 선택하면 무작위 스도쿠 판이 생성됩니다.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  "beginner",
                  "easy",
                  "normal",
                  "advanced",
                  "expert",
                  "extreme",
                ] as DifficultyKey[]
              ).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => startNewGame(diff)}
                  className="rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 shadow-sm transition hover:bg-slate-600"
                >
                  {DIFFICULTY_LABELS[diff]}
                </button>
              ))}
            </div>
          </section>

          <section className="rounded-lg border border-slate-700 bg-slate-800/80 p-3 text-[11px] text-slate-300 leading-relaxed">
            <p>
              9×9 스도쿠 보드에서 가로줄, 세로줄, 3×3 박스마다 1~9가 한 번씩만
              들어가도록 숫자를 채워 넣으세요.
            </p>
          </section>
        </div>
      </GameLayout>
    );
  }

  // 2) 실제 스도쿠 화면
  return (
    <GameLayout title="스도쿠">
      <div className="flex flex-col gap-4 text-slate-100 text-sm">
        {/* 상단: 난이도 / 상태 메시지 / 난이도 변경 버튼 */}
        <section className="rounded-lg border border-slate-700 bg-slate-800/80 p-3 text-[11px]">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-emerald-500">
                난이도: {difficulty ? DIFFICULTY_LABELS[difficulty] : "-"}
              </div>
              <div className="mt-1 text-[10px] text-slate-300">
                남은 숫자 변경 기회:{" "}
                <span className="font-semibold">
                  {Math.max(0, MAX_CHANGES - changeCount)}회
                </span>
                {" / "}
                총 {MAX_CHANGES}회
              </div>
            </div>
            <button
              type="button"
              onClick={handleChangeDifficulty}
              className="rounded-md bg-slate-700 px-2 py-1 text-[10px] text-slate-100 hover:bg-slate-600"
            >
              난이도 다시 선택
            </button>
          </div>

          {!isComplete && (
            <p className="text-slate-300">
              스도쿠 규칙에 맞게 숫자를 채워 넣어 보세요.
            </p>
          )}
          {isComplete && !isSolved && (
            <p className="text-rose-400">
              모든 칸이 채워졌지만 정답이 아닙니다. 빨간 칸을 중심으로 다시
              확인해 보세요.
            </p>
          )}
          {isSolved && (
            <p className="text-emerald-500">
              🎉 정답입니다! 스도쿠를 모두 완성했어요.
            </p>
          )}
        </section>

        {/* 스도쿠 보드 (정사각형, 양옆 꽉 차게) */}
        <section className="flex justify-center">
          <div className="w-full max-w-sm">
            <div className="aspect-square w-full rounded-lg bg-slate-900 shadow-lg">
              <div className="grid h-full w-full grid-cols-9">
                {board!.map((row, r) =>
                  row.map((value, c) => {
                    const fixed = isCellFixed(r, c);
                    const selectedCell =
                      selected?.row === r && selected?.col === c;
                    const invalid = invalidMap![r][c];

                    const sameRowOrCol =
                      selected && (selected.row === r || selected.col === c);
                    const baseClasses =
                      "flex items-center justify-center border border-slate-700 cursor-pointer select-none text-base sm:text-lg";
                    // 배경은 하나만 고른다. 겹쳐 쓰면 CSS 순서에 따라 오류 표시가 가려진다.
                    const bgClass = invalid
                      ? "bg-rose-500/50"
                      : sameRowOrCol
                      ? "bg-slate-500/70"
                      : fixed
                      ? "bg-slate-800"
                      : "bg-slate-950";
                    const textClasses = fixed
                      ? "text-slate-100 font-semibold"
                      : "text-slate-100";
                    const selectedClasses = selectedCell
                      ? "ring-2 ring-emerald-400 z-10"
                      : "";

                    const thickBorderClasses = [
                      r % 3 === 0 ? "border-t-2 border-t-slate-300" : "",
                      c % 3 === 0 ? "border-l-2 border-l-slate-300" : "",
                      r === 8 ? "border-b-2 border-b-slate-300" : "",
                      c === 8 ? "border-r-2 border-r-slate-300" : "",
                    ].join(" ");

                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onClick={() => handleCellClick(r, c)}
                        className={`${baseClasses} ${bgClass} ${textClasses} ${selectedClasses} ${thickBorderClasses}`}
                      >
                        {value !== 0 ? value : ""}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 숫자 패드 */}
        <section className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
          <div className="mb-2 text-xs font-semibold text-slate-200">
            숫자 입력
          </div>
          <div className="grid grid-cols-5 gap-2">
            {Array.from({ length: 9 }, (_, i) => i + 1).map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => inputValue(num)}
                className="rounded-md bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-100 shadow-sm transition hover:bg-slate-700"
              >
                {num}
              </button>
            ))}
            <button
              type="button"
              onClick={() => inputValue(0)}
              className="col-span-2 rounded-md bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 shadow-sm transition hover:bg-slate-600"
            >
              지우기
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="col-span-3 rounded-md bg-slate-700 px-3 py-2 text-xs font-semibold text-slate-100 shadow-sm transition hover:bg-slate-600"
            >
              현재 판 다시 시작
            </button>
          </div>
          <p className="mt-1 text-[10px] text-slate-400">
            키보드 숫자(1~9), Backspace/Delete로도 입력/삭제할 수 있습니다.
          </p>
        </section>
      </div>
    </GameLayout>
  );
}
