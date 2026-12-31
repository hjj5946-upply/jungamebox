import { useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import Confetti from "../components/Confetti";
import PinballStage from "../components/pinball/PinballStage";
import type { BallSpec, WinMode } from "../components/pinball/engine";
import { NEON_COLORS } from "../lib/neon";

type Entry = { name: string; count: number };
type Result = { winner: BallSpec; others: BallSpec[] };

const MAX_ENTRIES = 20;
const MAX_BALLS = 100;
const NAME_MAX = 8;

const MODES: { value: WinMode; label: string; hint: string }[] = [
  { value: "first", label: "🏆 1등 뽑기", hint: "가장 먼저 도착하면 당첨" },
  { value: "last", label: "💀 꼴찌 뽑기", hint: "마지막까지 남으면 당첨" },
];

const totalOf = (entries: Entry[]) => entries.reduce((sum, e) => sum + e.count, 0);

/**
 * "철수, 영희*3" → 이름과 공 개수. 이미 있는 이름이면 공을 더한다.
 * 넣지 못한 것은 left 에 남기고 이유를 알린다. 조용히 빼면 빠진 채로 시작하게 된다.
 */
function addEntries(entries: Entry[], raw: string) {
  const next = entries.map((e) => ({ ...e }));
  const left: string[] = [];
  let reason = "";
  for (const token of raw.split(/[,\n]/)) {
    const [namePart, countPart] = token.split("*");
    const name = namePart.trim();
    if (!name) continue;
    const count = Math.max(1, Math.floor(Number(countPart)) || 1);
    const same = next.find((e) => e.name === name);
    const problem =
      name.length > NAME_MAX ? `이름은 ${NAME_MAX}자까지 넣을 수 있어요`
      : totalOf(next) + count > MAX_BALLS ? `공은 모두 ${MAX_BALLS}개까지 넣을 수 있어요`
      : !same && next.length >= MAX_ENTRIES ? `${MAX_ENTRIES}명까지 넣을 수 있어요`
      : "";
    if (problem) {
      left.push(token.trim());
      reason ||= problem;
    } else if (same) same.count += count;
    else next.push({ name, count });
  }
  return { next, left, reason };
}

export default function PinballPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [entries, setEntries] = useState<Entry[]>([
    { name: "철수", count: 3 },
    { name: "짱구", count: 3 },
    { name: "훈이", count: 3 },
    { name: "유리", count: 3 },
  ]);
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState(""); // 넣지 못한 이름이 있는 이유
  const [mode, setMode] = useState<WinMode>("first");
  const [speed, setSpeed] = useState(1);
  const [round, setRound] = useState<{ id: number; balls: BallSpec[] } | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  const total = totalOf(entries);

  const add = () => {
    if (!input.trim()) return;
    const { next, left, reason } = addEntries(entries, input);
    setEntries(next);
    setInput(left.join(", "));
    setNotice(reason);
    inputRef.current?.focus();
  };

  const changeCount = (name: string, diff: number) =>
    setEntries((prev) =>
      prev.map((e) => (e.name === name ? { ...e, count: Math.max(1, e.count + diff) } : e))
    );

  const start = () => {
    setResult(null);
    setRound((prev) => ({
      id: (prev?.id ?? 0) + 1,
      balls: entries.flatMap((e, i) =>
        Array.from({ length: e.count }, () => ({ name: e.name, color: NEON_COLORS[i % NEON_COLORS.length] }))
      ),
    }));
  };

  if (round) {
    // 같은 사람의 공이 여러 개면 가장 앞선 공만 순위에 넣는다
    const runnersUp = result
      ? result.others
          .filter((b, i, all) => b.name !== result.winner.name && all.findIndex((x) => x.name === b.name) === i)
          .slice(0, 2)
      : [];

    return (
      <GameLayout title="핀볼룰렛">
        {/* -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이.
            배경색은 두지 않는다 — 사이트 배경 위에 바로 그린다 */}
        <div className="relative -m-4 h-[calc(100dvh-3rem)] overflow-hidden">
          <PinballStage
            key={round.id}
            balls={round.balls}
            mode={mode}
            speed={speed}
            onResult={(winner, others) => setResult({ winner, others })}
          />

          {!result && (
            <div className="absolute bottom-4 left-4 flex gap-2">
              <button
                onClick={() => setRound(null)}
                className="rounded-full bg-slate-800 px-4 py-2 text-sm font-semibold text-strong ring-1 ring-veil/15 transition active:scale-95"
              >
                그만하기
              </button>
              <button
                onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
                aria-pressed={speed === 2}
                className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 transition active:scale-95 ${
                  speed === 2 ? "bg-amber-400 text-black ring-amber-300" : "bg-slate-800 text-strong ring-veil/15"
                }`}
              >
                2배속
              </button>
            </div>
          )}

          {result && (
            <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 p-5">
              <div
                className="animate-bounce-in w-full max-w-xs rounded-3xl border-2 bg-slate-800 p-6 text-center"
                style={{ borderColor: result.winner.color, boxShadow: `0 0 60px ${result.winner.color}66` }}
              >
                <p className="text-sm font-semibold text-slate-300">{mode === "first" ? "🏆 1등" : "💀 꼴찌"}</p>
                <p className="mt-2 break-all text-4xl font-extrabold text-strong">
                  {result.winner.name}
                </p>
                {runnersUp.length > 0 && (
                  <div className="mt-5 space-y-1.5 border-t border-veil/10 pt-4 text-sm">
                    <p className="text-xs text-slate-400">아깝게 놓친 사람</p>
                    {runnersUp.map((b) => (
                      <p key={b.name} className="truncate font-semibold text-strong">
                        {b.name}
                      </p>
                    ))}
                  </div>
                )}
                <div className="mt-6 flex gap-2">
                  <button
                    onClick={() => setRound(null)}
                    className="flex-1 rounded-xl bg-slate-700 py-3 text-sm font-bold text-strong transition active:scale-95"
                  >
                    참가자 바꾸기
                  </button>
                  <button
                    onClick={start}
                    className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 py-3 text-sm font-bold text-white transition active:scale-95"
                  >
                    한 번 더
                  </button>
                </div>
              </div>
            </div>
          )}
          <Confetti run={result !== null} duration={2600} />
        </div>
      </GameLayout>
    );
  }

  return (
    <GameLayout title="핀볼룰렛">
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2">
          {MODES.map((m) => (
            <button
              key={m.value}
              onClick={() => setMode(m.value)}
              aria-pressed={mode === m.value}
              className={`rounded-2xl px-2 py-3 transition-colors ${
                mode === m.value ? "bg-violet-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              <span className="block font-bold">{m.label}</span>
              <span className="mt-0.5 block text-xs opacity-80">{m.hint}</span>
            </button>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setNotice("");
            }}
            onKeyDown={(e) => {
              // 한글 조합 중의 Enter 는 글자 확정이므로 무시한다
              if (e.key === "Enter" && !e.nativeEvent.isComposing) add();
            }}
            placeholder="이름 (예: 민수, 지은*3)"
            className="min-w-0 flex-1 rounded-xl bg-slate-800 px-4 py-3 text-base text-strong placeholder-slate-500"
          />
          <button
            onMouseDown={(e) => e.preventDefault()}
            onClick={add}
            disabled={!input.trim() || total >= MAX_BALLS}
            className="shrink-0 rounded-xl bg-blue-600 px-5 font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            추가
          </button>
        </div>
        {notice && <p className="-mt-2 text-sm font-bold text-rose-500" role="alert">{notice}</p>}

        <div className="rounded-2xl bg-slate-800 p-3">
          <div className="mb-2 flex justify-between text-xs font-semibold text-slate-400">
            <span>참가자 {entries.length}명</span>
            <span>공 {total}/{MAX_BALLS}개 · 많을수록 유리</span>
          </div>
          {entries.length === 0 && <p className="py-6 text-center text-sm text-slate-400">이름을 추가해 주세요</p>}
          <ul className="space-y-2">
            {entries.map((e, i) => (
              <li key={e.name} className="flex items-center gap-2 rounded-xl bg-slate-900 px-3 py-1.5">
                <span
                  className="h-4 w-4 shrink-0 rounded-full"
                  style={{ backgroundColor: NEON_COLORS[i % NEON_COLORS.length] }}
                />
                <span className="min-w-0 flex-1 truncate font-medium text-strong">{e.name}</span>
                <button
                  onClick={() => changeCount(e.name, -1)}
                  disabled={e.count <= 1}
                  aria-label={`${e.name} 공 줄이기`}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-700 text-strong disabled:opacity-40"
                >
                  <Minus size={15} />
                </button>
                <span className="w-7 text-center font-bold tabular-nums text-strong">{e.count}</span>
                <button
                  onClick={() => changeCount(e.name, 1)}
                  disabled={total >= MAX_BALLS}
                  aria-label={`${e.name} 공 늘리기`}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-700 text-strong disabled:opacity-40"
                >
                  <Plus size={15} />
                </button>
                <button
                  onClick={() => setEntries((prev) => prev.filter((x) => x.name !== e.name))}
                  aria-label={`${e.name} 삭제`}
                  className="flex h-9 w-7 items-center justify-center text-slate-400 hover:text-strong"
                >
                  <X size={17} />
                </button>
              </li>
            ))}
          </ul>
        </div>

        <button
          onClick={start}
          disabled={entries.length < 2}
          className="rounded-2xl bg-gradient-to-r from-violet-600 to-blue-600 py-4 text-lg font-bold text-white shadow-lg transition active:scale-95 disabled:opacity-50"
        >
          {entries.length < 2 ? "2명 이상 필요해요" : "시작"}
        </button>
      </div>
    </GameLayout>
  );
}
