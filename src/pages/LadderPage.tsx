import { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import Confetti from "../components/Confetti";
import LadderStage from "../components/ladder/LadderStage";
import { createRungs, type Rung } from "../components/ladder/ladder";
import { NEON_COLORS } from "../lib/neon";
import { shuffle } from "../lib/shuffle";

const MIN_PLAYERS = 2;
const MAX_PLAYERS = 8;

const PRESETS: { label: string; prizes: string[] }[] = [
  { label: "꽝 한 명", prizes: ["꽝", ...Array<string>(MAX_PLAYERS - 1).fill("통과")] },
  { label: "커피 내기", prizes: ["커피 사기", ...Array<string>(MAX_PLAYERS - 1).fill("얻어먹기")] },
  { label: "순서 정하기", prizes: Array.from({ length: MAX_PLAYERS }, (_, i) => `${i + 1}등`) },
];

type Round = {
  id: number;
  names: string[];
  /** 도착 자리별 결과. 시작할 때 섞는다. */
  prizes: string[];
  rungs: Rung[];
};

const replaceAt = (list: string[], index: number, value: string) =>
  list.map((v, i) => (i === index ? value : v));

export default function LadderPage() {
  const [count, setCount] = useState(4);
  const [names, setNames] = useState(() => Array.from({ length: MAX_PLAYERS }, (_, i) => `${i + 1}번`));
  const [prizes, setPrizes] = useState(PRESETS[0].prizes);

  const [round, setRound] = useState<Round | null>(null);
  const [started, setStarted] = useState<number[]>([]);
  const [arrivals, setArrivals] = useState<{ start: number; end: number }[]>([]);
  const [spotlight, setSpotlight] = useState<{ start: number; end: number } | null>(null);

  const startRound = () => {
    setRound((prev) => ({
      id: (prev?.id ?? 0) + 1,
      names: names.slice(0, count).map((n, i) => n.trim() || `${i + 1}번`),
      // 사다리만으로는 가까운 자리에 도착할 확률이 높다. 결과를 섞어 누구나 같은 확률로 만든다.
      prizes: shuffle(prizes.slice(0, count).map((p) => p.trim() || "통과")),
      rungs: createRungs(count),
    }));
    setStarted([]);
    setArrivals([]);
    setSpotlight(null);
  };

  const finished = round !== null && arrivals.length === round.names.length;

  const run = (starts: number[]) => {
    setSpotlight(null);
    setStarted((prev) => [...prev, ...starts.filter((s) => !prev.includes(s))]);
  };

  const handleArrive = (start: number, end: number) => {
    setArrivals((prev) => [...prev, { start, end }]);
    setSpotlight({ start, end });
  };

  useEffect(() => {
    if (!spotlight) return;
    const id = window.setTimeout(() => setSpotlight(null), 1500);
    return () => window.clearTimeout(id);
  }, [spotlight]);

  if (!round) {
    return (
      <GameLayout title="사다리타기">
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between rounded-2xl bg-slate-800 px-4 py-3">
            <span className="font-semibold text-strong">참가 인원</span>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setCount((c) => Math.max(MIN_PLAYERS, c - 1))}
                disabled={count <= MIN_PLAYERS}
                aria-label="인원 줄이기"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-700 text-strong transition-colors hover:bg-slate-600 disabled:opacity-40"
              >
                <Minus size={18} />
              </button>
              <span className="w-10 text-center text-xl font-bold tabular-nums text-strong">{count}명</span>
              <button
                onClick={() => setCount((c) => Math.min(MAX_PLAYERS, c + 1))}
                disabled={count >= MAX_PLAYERS}
                aria-label="인원 늘리기"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-700 text-strong transition-colors hover:bg-slate-600 disabled:opacity-40"
              >
                <Plus size={18} />
              </button>
            </div>
          </div>

          <div className="flex gap-2">
            {PRESETS.map((preset) => (
              <button
                key={preset.label}
                onClick={() => setPrizes(preset.prizes)}
                className="flex-1 rounded-xl bg-slate-800 py-2.5 text-sm font-semibold text-slate-200 transition-colors hover:bg-slate-700"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-slate-800 p-3">
            <div className="mb-2 flex gap-2 pl-6 text-xs font-semibold text-slate-400">
              <span className="flex-1">이름</span>
              <span className="flex-1">결과 (자리는 섞여요)</span>
            </div>
            <div className="space-y-2">
              {Array.from({ length: count }, (_, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: NEON_COLORS[i] }} />
                  <input
                    value={names[i]}
                    onChange={(e) => setNames(replaceAt(names, i, e.target.value))}
                    maxLength={8}
                    aria-label={`${i + 1}번째 이름`}
                    className="min-w-0 flex-1 rounded-lg bg-slate-900 px-3 py-2.5 text-base text-strong"
                  />
                  <input
                    value={prizes[i]}
                    onChange={(e) => setPrizes(replaceAt(prizes, i, e.target.value))}
                    maxLength={12}
                    aria-label={`${i + 1}번째 결과`}
                    className="min-w-0 flex-1 rounded-lg bg-slate-900 px-3 py-2.5 text-base text-strong"
                  />
                </div>
              ))}
            </div>
          </div>

          <button
            onClick={startRound}
            className="rounded-2xl bg-gradient-to-r from-violet-600 to-blue-600 py-4 text-lg font-bold text-white shadow-lg transition-transform active:scale-95"
          >
            사다리 만들기
          </button>
        </div>
      </GameLayout>
    );
  }

  const columns = { gridTemplateColumns: `repeat(${round.names.length}, minmax(0, 1fr))` };
  const starterOf = (end: number) => arrivals.find((a) => a.end === end)?.start;

  return (
    <GameLayout title="사다리타기">
      <div className="relative flex flex-col gap-3">
        {/* 따로 상자를 두지 않고 사이트 배경 위에 바로 그린다 */}
        <div className="relative">
          <div className="relative z-10 grid" style={columns}>
            {round.names.map((name, i) => {
              const gone = started.includes(i);
              return (
                <button
                  key={i}
                  onClick={() => run([i])}
                  disabled={gone}
                  className={`mx-0.5 min-w-0 truncate rounded-lg border px-0.5 py-2 text-xs font-bold text-strong transition ${
                    gone ? "opacity-50" : "active:scale-90"
                  }`}
                  style={{ borderColor: NEON_COLORS[i], backgroundColor: `${NEON_COLORS[i]}33` }}
                >
                  {name}
                </button>
              );
            })}
          </div>

          <div className="relative h-[min(56dvh,27rem)]">
            <LadderStage
              key={round.id}
              count={round.names.length}
              rungs={round.rungs}
              started={started}
              onArrive={handleArrive}
            />
            {spotlight && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
                <div
                  key={spotlight.start}
                  className="animate-bounce-in max-w-full rounded-2xl border-2 bg-slate-800 px-6 py-4 text-center"
                  style={{ borderColor: NEON_COLORS[spotlight.start] }}
                >
                  <p className="truncate text-sm font-semibold text-slate-300">{round.names[spotlight.start]}</p>
                  <p className="mt-1 break-all text-2xl font-extrabold text-strong">{round.prizes[spotlight.end]}</p>
                </div>
              </div>
            )}
          </div>

          {/* 도착하면 뒤집히는 결과 카드 */}
          <div className="relative z-10 grid" style={columns}>
            {round.prizes.map((prize, i) => {
              const starter = starterOf(i);
              const open = starter !== undefined;
              return (
                <div key={`${round.id}-${i}`} className="mx-0.5 h-14 [perspective:500px]">
                  <div
                    className={`relative h-full w-full transition-transform duration-700 [transform-style:preserve-3d] ${
                      open ? "[transform:rotateY(180deg)]" : ""
                    }`}
                  >
                    <div className="absolute inset-0 flex items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-lg font-extrabold text-violet-500 [backface-visibility:hidden]">
                      ?
                    </div>
                    <div
                      className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-lg px-0.5 text-center text-[11px] font-bold leading-tight text-black [backface-visibility:hidden] [transform:rotateY(180deg)]"
                      style={{ backgroundColor: open ? NEON_COLORS[starter] : undefined }}
                    >
                      {/* 도착 전에는 결과를 화면에 넣지 않는다 */}
                      <span className="line-clamp-3 break-all">{open ? prize : ""}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {!finished && (
          <button
            onClick={() => run(round.names.map((_, i) => i))}
            disabled={started.length === round.names.length}
            className="rounded-2xl bg-gradient-to-r from-violet-600 to-blue-600 py-3.5 text-lg font-bold text-white transition active:scale-95 disabled:opacity-50"
          >
            {started.length === 0
              ? "한꺼번에 출발"
              : started.length < round.names.length
                ? "남은 사람 모두 출발"
                : "내려가는 중…"}
          </button>
        )}
        {started.length === 0 && (
          <p className="text-center text-sm text-slate-400">이름을 누르면 한 명씩 출발해요</p>
        )}

        {arrivals.length > 0 && (
          <ul className="grid grid-cols-2 gap-2">
            {arrivals.map(({ start, end }) => (
              <li key={start} className="flex min-w-0 items-center gap-2 rounded-xl bg-slate-800 px-3 py-2 text-sm">
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: NEON_COLORS[start] }} />
                <span className="min-w-0 truncate text-slate-300">{round.names[start]}</span>
                <span className="ml-auto min-w-0 truncate font-bold text-strong">{round.prizes[end]}</span>
              </li>
            ))}
          </ul>
        )}

        {finished && (
          <div className="flex gap-2">
            <button
              onClick={() => setRound(null)}
              className="flex-1 rounded-2xl bg-slate-700 py-3.5 font-bold text-strong transition-colors hover:bg-slate-600"
            >
              설정 바꾸기
            </button>
            <button
              onClick={startRound}
              className="flex-1 rounded-2xl bg-gradient-to-r from-violet-600 to-blue-600 py-3.5 font-bold text-white transition-transform active:scale-95"
            >
              한 번 더
            </button>
          </div>
        )}

        {/* 안쪽 여백까지 넓혀 색종이가 양옆에서 잘리지 않게 한다 */}
        <div className="pointer-events-none absolute -inset-x-4 -top-4 bottom-0 z-20">
          <Confetti run={finished} duration={2600} />
        </div>
      </div>
    </GameLayout>
  );
}
