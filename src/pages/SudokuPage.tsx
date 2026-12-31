import { useEffect, useRef, useState } from "react";
import { Eraser, Pencil, RotateCcw, Undo2 } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import PencilDigit from "../components/sudoku/PencilDigit";
import SudokuBoard, { type Wave } from "../components/sudoku/SudokuBoard";
import {
  colOf, conflictsOf, DIFFICULTIES, DIFFICULTY_LABELS, finishedUnits, formatTime, generateSudoku, isSolved, loadGame,
  PEERS, readBests, rowOf, saveBests, storeGame, type Difficulty, type Game,
} from "../components/sudoku/sudoku";
import { vibrate } from "../lib/vibrate";

type Snapshot = Pick<Game, "board" | "notes">;

const HOLD_MS = 350; // 마지막 칸을 채우고 숨을 고르는 시간
const WAVE_STEP_MS = 55; // 물결이 한 칸 지나가는 시간
const STAMP_AT_MS = 1500;
const UNDO_LIMIT = 300;

/** cell 자리만 바꾼 새 배열 */
const withCell = (grid: number[], cell: number, value: number) => grid.map((v, i) => (i === cell ? value : v));

const distance = (a: number, b: number) => Math.max(Math.abs(rowOf(a) - rowOf(b)), Math.abs(colOf(a) - colOf(b)));

export default function SudokuPage() {
  const [game, setGame] = useState<Game | null>(null);
  const [saved, setSaved] = useState(loadGame);
  const [bests, setBests] = useState(readBests);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [memo, setMemo] = useState(false);
  const [written, setWritten] = useState<number | null>(null);
  const [wave, setWave] = useState<Wave | null>(null);
  const [stamped, setStamped] = useState(false);
  const [isRecord, setIsRecord] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [finalSec, setFinalSec] = useState(0);
  const elapsedRef = useRef(0);
  const waveIdRef = useRef(0);
  const stampTimerRef = useRef<number | undefined>(undefined);

  const solved = game !== null && isSolved(game.board);
  const conflicts = game ? conflictsOf(game.board) : new Set<number>();

  useEffect(() => () => window.clearTimeout(stampTimerRef.current), []);

  // 시간은 화면이 보일 때만 흐른다. 풀던 판은 바뀔 때마다, 그리고 5초마다 보관한다
  useEffect(() => {
    if (!game) return;
    if (solved) {
      storeGame(null); // 다 푼 판은 이어 할 것이 없다
      return;
    }
    const keep = () => storeGame({ ...game, elapsedMs: elapsedRef.current });
    keep();
    let last = performance.now();
    let keptAt = last;
    const tick = () => {
      const now = performance.now();
      if (!document.hidden) elapsedRef.current += Math.min(now - last, 1500);
      last = now;
      setSeconds(Math.floor(elapsedRef.current / 1000));
      if (!document.hidden && now - keptAt > 5000) {
        keptAt = now;
        keep();
      }
    };
    const onVisibility = () => {
      tick();
      if (document.hidden) {
        keep();
        return;
      }
      // 그사이 다른 탭에서 같은 판을 더 풀었으면 그쪽을 이어 간다
      const other = loadGame();
      if (!other || other.elapsedMs <= elapsedRef.current || other.puzzle.some((v, i) => v !== game.puzzle[i])) return;
      elapsedRef.current = other.elapsedMs;
      setHistory([]);
      setWritten(null);
      setGame(other);
    };
    const timer = window.setInterval(tick, 250);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      tick();
      keep();
    };
  }, [game, solved]);

  const open = (next: Game) => {
    window.clearTimeout(stampTimerRef.current);
    elapsedRef.current = next.elapsedMs;
    setSeconds(Math.floor(next.elapsedMs / 1000));
    setGame(next);
    setHistory([]);
    setSelected(null);
    setMemo(false);
    setWritten(null);
    setWave(null);
    setStamped(false);
    setIsRecord(false);
  };

  const startNew = (difficulty: Difficulty) => {
    const puzzle = generateSudoku(difficulty);
    open({ difficulty, puzzle, board: puzzle, notes: Array(81).fill(0), elapsedMs: 0 });
  };

  const leave = () => {
    window.clearTimeout(stampTimerRef.current);
    if (game && !solved) setSaved({ ...game, elapsedMs: elapsedRef.current });
    else setSaved(null);
    setGame(null);
  };

  const change = (next: Snapshot) => {
    if (!game) return;
    setHistory((prev) => [...prev.slice(1 - UNDO_LIMIT), { board: game.board, notes: game.notes }]);
    setGame({ ...game, ...next });
  };

  const ripple = (from: number, cells: number[], hold: number) =>
    setWave({ id: ++waveIdRef.current, delays: new Map(cells.map((i) => [i, hold + distance(from, i) * WAVE_STEP_MS])) });

  const celebrate = (current: Game, from: number) => {
    ripple(from, current.board.map((_, i) => i), HOLD_MS);
    const sec = Math.floor(elapsedRef.current / 1000);
    setFinalSec(sec);
    const kept = readBests(); // 다른 탭에서 세운 기록을 되돌리지 않게 다시 읽는다
    const best = kept[current.difficulty];
    if (best === undefined || sec < best) {
      const next = { ...kept, [current.difficulty]: sec };
      setBests(next);
      saveBests(next);
      setIsRecord(best !== undefined);
    }
    stampTimerRef.current = window.setTimeout(() => {
      setStamped(true);
      vibrate([0, 190, 110]); // 도장이 닿는 순간에 맞춘다
    }, STAMP_AT_MS);
  };

  /** 고른 칸에 쓴다. 0 이면 지운다 */
  const write = (value: number) => {
    if (!game || solved || selected === null || game.puzzle[selected] !== 0) return;
    const { board, notes } = game;

    if (value === 0) {
      if (board[selected] === 0 && notes[selected] === 0) return;
      change({ board: withCell(board, selected, 0), notes: withCell(notes, selected, 0) });
      return;
    }
    if (memo) {
      if (board[selected] !== 0) return;
      change({ board, notes: withCell(notes, selected, notes[selected] ^ (1 << value)) });
      vibrate(6);
      return;
    }
    if (board[selected] === value) return;

    const nextBoard = withCell(board, selected, value);
    // 같은 줄과 칸의 메모에서 이 숫자를 지운다
    const nextNotes = notes.map((n, i) => (i === selected ? 0 : PEERS[selected].has(i) ? n & ~(1 << value) : n));
    change({ board: nextBoard, notes: nextNotes });
    setWritten(selected);

    if (isSolved(nextBoard)) {
      setSelected(null);
      vibrate(30);
      celebrate(game, selected);
      return;
    }
    const units = finishedUnits(nextBoard, selected);
    if (units.length > 0) {
      ripple(selected, units.flat(), 0);
      vibrate(units.length > 1 ? [25, 40, 35] : 30);
    } else vibrate(conflictsOf(nextBoard).has(selected) ? [35, 30, 35] : 8);
  };

  const undo = () => {
    const prev = history.at(-1);
    if (!game || solved || !prev) return;
    setHistory(history.slice(0, -1));
    setGame({ ...game, ...prev });
    setWritten(null);
  };

  const restart = () => {
    if (!game || solved) return;
    change({ board: game.puzzle, notes: Array(81).fill(0) });
    setWritten(null);
  };

  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onKeyRef.current = (e) => {
      if (!game || solved) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const move = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (move !== undefined) {
        e.preventDefault();
        const from = selected ?? 40;
        const to = from + move;
        const sameLine = Math.abs(move) === 9 ? to >= 0 && to < 81 : rowOf(to) === rowOf(from) && to >= 0;
        setSelected(sameLine ? to : from);
      } else if (e.key >= "1" && e.key <= "9") write(Number(e.key));
      else if (e.key === "Backspace" || e.key === "Delete" || e.key === "0") write(0);
      else if (e.key.toLowerCase() === "m") setMemo((v) => !v);
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const remaining = (n: number) => (game ? 9 - game.board.filter((v) => v === n).length : 9);
  const tool = "flex h-11 flex-col items-center justify-center rounded-xl text-xs font-bold transition active:scale-95 disabled:opacity-40";

  return (
    <GameLayout title="스도쿠">
      {!game ? (
        <div className="flex flex-col gap-4">
          <div className="border-y-2 border-paper-line bg-paper px-4 py-5 text-center">
            <p className="font-serif text-3xl font-bold text-strong">오늘의 스도쿠</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              가로줄, 세로줄, 3×3 칸마다
              <br />
              1부터 9까지 한 번씩만 넣어 주세요
            </p>
          </div>

          {saved && (
            <button
              onClick={() => open(saved)}
              className="flex items-center justify-between rounded-2xl bg-amber-500 px-5 py-4 text-left text-black transition hover:bg-amber-400 active:scale-95"
            >
              <span>
                <span className="block text-lg font-extrabold">이어서 풀기</span>
                <span className="text-sm font-semibold">
                  {DIFFICULTY_LABELS[saved.difficulty]} · 빈칸 {saved.board.filter((v) => v === 0).length}개
                </span>
              </span>
              <span className="text-xl font-extrabold tabular-nums">{formatTime(Math.floor(saved.elapsedMs / 1000))}</span>
            </button>
          )}

          <div className="grid grid-cols-2 gap-2">
            {DIFFICULTIES.map((d) => (
              <button
                key={d}
                onClick={() => startNew(d)}
                className="rounded-2xl bg-slate-800 px-4 py-3 text-left transition hover:bg-slate-700 active:scale-95"
              >
                <span className="block text-lg font-extrabold text-strong">{DIFFICULTY_LABELS[d]}</span>
                <span className="text-xs font-semibold tabular-nums text-slate-400">
                  {bests[d] === undefined ? "기록 없음" : `최고 ${formatTime(bests[d])}`}
                </span>
              </button>
            ))}
          </div>
          {saved && <p className="text-center text-xs text-slate-400">새로 시작하면 풀던 판은 사라져요</p>}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <button onClick={leave} className="rounded-lg bg-slate-800 px-3 py-1.5 text-sm font-bold text-slate-300 hover:bg-slate-700">
              {DIFFICULTY_LABELS[game.difficulty]} ▾
            </button>
            <p className="text-lg font-extrabold tabular-nums text-strong">{formatTime(solved ? finalSec : seconds)}</p>
          </div>

          <SudokuBoard
            puzzle={game.puzzle}
            board={game.board}
            notes={game.notes}
            conflicts={conflicts}
            selected={selected}
            written={written}
            wave={wave}
            stamped={stamped}
            onSelect={(i) => !solved && setSelected(i)}
          />

          {solved ? (
            // 도장이 찍힌 뒤에 나타난다. 자리는 미리 잡아 판이 움직이지 않게 한다
            <div className={stamped ? "animate-forge-pop text-center" : "invisible text-center"} aria-live="polite">
              <p className="text-3xl font-extrabold tabular-nums text-strong">{formatTime(finalSec)}</p>
              <p className={`mb-3 text-sm font-bold ${isRecord ? "text-amber-500" : "text-slate-400"}`}>
                {isRecord ? "가장 빠른 기록!" : `${DIFFICULTY_LABELS[game.difficulty]} 최고 ${formatTime(bests[game.difficulty] ?? finalSec)}`}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button onClick={leave} className="h-12 rounded-2xl bg-slate-800 font-bold text-strong transition hover:bg-slate-700 active:scale-95">
                  난이도 고르기
                </button>
                <button
                  onClick={() => startNew(game.difficulty)}
                  className="h-12 rounded-2xl bg-blue-600 font-extrabold text-white transition hover:bg-blue-700 active:scale-95"
                >
                  한 판 더
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-5 gap-1.5">
                {Array.from({ length: 9 }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    onClick={() => write(n)}
                    disabled={remaining(n) <= 0}
                    aria-label={`${n}, ${Math.max(0, remaining(n))}개 남음`}
                    className={`relative flex h-11 items-center justify-center rounded-xl bg-slate-800 transition hover:bg-slate-700 active:scale-95 disabled:opacity-25 ${
                      memo ? "text-slate-400" : "text-pencil"
                    }`}
                  >
                    <PencilDigit value={n} className={memo ? "h-5" : "h-8"} />
                    <span className="absolute right-1.5 top-1 text-[10px] font-bold leading-none text-slate-400">{Math.max(0, remaining(n))}</span>
                  </button>
                ))}
                <button
                  onClick={() => write(0)}
                  aria-label="지우기"
                  className="flex h-11 items-center justify-center rounded-xl bg-slate-800 text-slate-300 transition hover:bg-slate-700 active:scale-95"
                >
                  <Eraser size={22} />
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button onClick={undo} disabled={history.length === 0} className={`${tool} bg-slate-800 text-slate-300 hover:bg-slate-700`}>
                  <Undo2 size={18} /> 되돌리기
                </button>
                <button
                  onClick={() => setMemo((v) => !v)}
                  aria-pressed={memo}
                  className={`${tool} ${memo ? "bg-amber-500 text-black" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
                >
                  <Pencil size={18} /> 메모 {memo ? "켜짐" : "꺼짐"}
                </button>
                <button onClick={restart} className={`${tool} bg-slate-800 text-slate-300 hover:bg-slate-700`}>
                  <RotateCcw size={18} /> 처음부터
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </GameLayout>
  );
}
