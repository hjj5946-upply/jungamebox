import PencilDigit from "./PencilDigit";
import { colOf, PEERS, rowOf } from "./sudoku";

export type Wave = {
  id: number;
  /** 칸마다 물결이 닿기까지 걸리는 시간(ms) */
  delays: Map<number, number>;
};

type Props = {
  puzzle: number[];
  board: number[];
  notes: number[];
  conflicts: Set<number>;
  selected: number | null;
  /** 방금 숫자를 쓴 칸 */
  written: number | null;
  wave: Wave | null;
  stamped: boolean;
  onSelect: (cell: number) => void;
};

/** 빨간 고무도장 */
function Stamp() {
  return (
    <svg viewBox="0 0 200 200" className="animate-stamp w-[62%] text-red-600" role="img" aria-label="참 잘했어요">
      <g fill="none" stroke="currentColor">
        <circle cx="100" cy="100" r="92" strokeWidth="9" />
        <circle cx="100" cy="100" r="79" strokeWidth="3" />
      </g>
      <g fill="currentColor" textAnchor="middle" fontWeight="900">
        <text x="100" y="66" fontSize="30">★</text>
        <text x="100" y="112" fontSize="44">참 잘</text>
        <text x="100" y="156" fontSize="44">했어요</text>
      </g>
    </svg>
  );
}

export default function SudokuBoard({ puzzle, board, notes, conflicts, selected, written, wave, stamped, onSelect }: Props) {
  const focus = selected === null ? 0 : board[selected];

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[calc(100dvh-17.5rem)] min-w-[16rem]">
      {/* absolute: 숫자 그림의 높이가 판을 세로로 늘리지 못하게 한다 */}
      <div className="absolute inset-0 grid grid-cols-9 grid-rows-9 border-2 border-paper-line bg-paper shadow-md">
        {board.map((value, i) => {
          const r = rowOf(i);
          const c = colOf(i);
          const fixed = puzzle[i] !== 0;
          const wrong = conflicts.has(i);
          // 배경은 하나만 고른다. 겹쳐 쓰면 CSS 순서에 따라 오류 표시가 가려진다
          const bg = selected === i
            ? "bg-amber-400/50"
            : wrong
              ? "bg-rose-500/25"
              : focus !== 0 && value === focus
                ? "bg-amber-400/35"
                : selected !== null && PEERS[selected].has(i)
                  ? "bg-amber-500/10"
                  : "";
          const delay = wave?.delays.get(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSelect(i)}
              aria-label={`${r + 1}행 ${c + 1}열 ${value === 0 ? "빈칸" : value}`}
              className={`relative flex min-h-0 min-w-0 select-none items-center justify-center border-paper-line ${bg} ${
                c === 8 ? "" : c % 3 === 2 ? "border-r-2" : "border-r border-r-paper-line/30"
              } ${r === 8 ? "" : r % 3 === 2 ? "border-b-2" : "border-b border-b-paper-line/30"}`}
            >
              {fixed ? (
                <span className={`[font-family:'Times_New_Roman',serif] text-[clamp(1.35rem,6.8vw,1.95rem)] font-bold leading-none ${wrong ? "text-rose-600" : "text-strong"}`}>{value}</span>
              ) : value !== 0 ? (
                <PencilDigit key={value} value={value} write={written === i} className={`h-[74%] ${wrong ? "text-rose-600" : "text-pencil"}`} />
              ) : notes[i] !== 0 ? (
                <span className="grid h-full w-full grid-cols-3 grid-rows-3 p-px text-[clamp(0.55rem,2.8vw,0.75rem)] font-semibold leading-none text-slate-400">
                  {Array.from({ length: 9 }, (_, n) => (
                    <span key={n} className={`flex items-center justify-center ${focus === n + 1 ? "font-black text-amber-600" : ""}`}>
                      {notes[i] & (1 << (n + 1)) ? n + 1 : ""}
                    </span>
                  ))}
                </span>
              ) : null}
              {wave && delay !== undefined && (
                <span
                  key={wave.id}
                  className="animate-sudoku-wave pointer-events-none absolute inset-0 rounded-md bg-amber-400/60"
                  style={{ animationDelay: `${delay}ms` }}
                />
              )}
            </button>
          );
        })}
      </div>
      {stamped && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Stamp />
        </div>
      )}
    </div>
  );
}
