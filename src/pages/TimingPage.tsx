import { useEffect, useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import TimingStage from "../components/timing/TimingStage";
import { HOLD, judge, LIMIT_SECONDS, type Mode, type Outcome, type Run, type Tier } from "../components/timing/timing";
import { eventTime } from "../lib/eventTime";

const MODES: { value: Mode; label: string; hint: string }[] = [
  { value: "number", label: "10.00초 도전", hint: "고리가 원과 겹치는 순간, 정확히 10초에 멈추세요" },
  { value: "bar", label: "막대 타이밍", hint: "막대가 한가운데 선을 지날 때 멈추세요" },
];

const PRAISE: Record<Tier, { text: string; tone: string }> = {
  3: { text: "퍼펙트! 신의 경지!", tone: "text-amber-500" },
  2: { text: "소름 돋게 가까워요!", tone: "text-emerald-500" },
  1: { text: "훌륭해요, 조금만 더!", tone: "text-blue-500" },
  0: { text: "아이고, 다시 집중!", tone: "text-slate-400" },
};

// 시작 버튼을 두 번 누른 탭이 바로 멈춤이 되거나, 멈춘 탭이 곧바로 다시 시작이 되는 일을 막는다
const STOP_GUARD_MS = 250;
const START_GUARD_MS = 600;

export default function TimingPage() {
  const switchedAtRef = useRef(-START_GUARD_MS);
  // 시작 버튼 위에서 새로 누른 것인지. 멈추려고 누른 손을 떼는 클릭은 시작으로 보지 않는다
  const pressedRef = useRef(false);
  const idRef = useRef(0);
  const [mode, setMode] = useState<Mode>("number");
  const [run, setRun] = useState<Run | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [best, setBest] = useState<Record<Mode, number | null>>({ number: null, bar: null });

  const playing = run !== null && outcome === null;
  const guarded = (ms: number) => performance.now() - switchedAtRef.current < ms;

  const start = () => {
    if (playing || guarded(START_GUARD_MS)) return;
    const now = performance.now();
    switchedAtRef.current = now;
    setOutcome(null);
    setRun({ id: ++idRef.current, mode, startAt: now, phase0: Math.random() });
  };

  const finish = (current: Run, elapsed: number) => {
    const now = performance.now();
    switchedAtRef.current = now;
    pressedRef.current = false;
    const result = judge(current, elapsed, now);
    setOutcome(result);
    setBest((prev) => ({ ...prev, [current.mode]: Math.max(prev[current.mode] ?? 0, result.score) }));
  };

  // 채점은 화면에 그려진 값이 아니라 누른 시각으로 한다. 그려진 값은 최대 한 프레임 늦다
  const stop = (at: number) => {
    if (!run || !playing || guarded(STOP_GUARD_MS)) return;
    finish(run, at - run.startAt);
  };
  const stopRef = useRef(stop);
  const finishRef = useRef(finish);
  useEffect(() => {
    stopRef.current = stop;
    finishRef.current = finish;
  });

  // 키보드로도 멈출 수 있다
  useEffect(() => {
    if (!playing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.key !== " " && e.key !== "Enter")) return;
      e.preventDefault();
      stopRef.current(eventTime(e));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [playing]);

  // 너무 늦으면 저절로 끝난다
  useEffect(() => {
    if (!run || !playing || run.mode !== "number") return;
    const timer = window.setTimeout(
      () => finishRef.current(run, LIMIT_SECONDS * 1000),
      run.startAt + LIMIT_SECONDS * 1000 - performance.now()
    );
    return () => window.clearTimeout(timer);
  }, [run, playing]);

  const changeMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    setRun(null);
    setOutcome(null);
  };

  return (
    <GameLayout title="타이밍캐치">
      {/* 진행 중에는 화면 어디를 눌러도 멈춘다. 누르는 순간을 재야 하므로 onPointerDown 을 쓴다.
          -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
      <div
        onPointerDown={playing ? (e) => stop(eventTime(e)) : undefined}
        className={`relative -m-4 flex h-[calc(100dvh-3rem)] select-none flex-col overflow-hidden ${playing ? "cursor-pointer touch-none" : ""}`}
      >
        <div className={`relative z-10 p-4 transition-opacity duration-300 ${playing ? "pointer-events-none opacity-0" : ""}`}>
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-800 p-1">
            {MODES.map((m) => (
              <button
                key={m.value}
                onClick={() => changeMode(m.value)}
                disabled={playing}
                aria-pressed={mode === m.value}
                className={`rounded-xl py-2.5 font-bold transition-colors ${
                  mode === m.value ? "bg-blue-600 text-white" : "text-slate-400 hover:text-strong"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* 어둠과 폭발이 화면 전체를 덮도록 무대는 뒤에 깔고, 가운데 자리만 비워 둔다 */}
        <TimingStage mode={mode} run={run} outcome={outcome} />
        <div className="flex-1" />

        <div className="pointer-events-none relative z-10 flex h-28 flex-col items-center justify-end px-4 text-center" aria-live="polite">
          {outcome ? (
            <div key={run?.id} className="animate-timing-result" style={{ animationDelay: `${HOLD[outcome.tier]}s` }}>
              <p className={`text-lg font-extrabold ${PRAISE[outcome.tier].tone}`}>{PRAISE[outcome.tier].text}</p>
              <p className="text-4xl font-extrabold tabular-nums text-strong">{outcome.score}점</p>
              <p className="mt-1 text-sm font-semibold text-slate-300">{outcome.detail}</p>
            </div>
          ) : (
            !playing && <p className="text-sm text-slate-400">{MODES.find((m) => m.value === mode)?.hint}</p>
          )}
        </div>

        <div className="relative z-10 p-4">
          {playing ? (
            <p className="flex h-16 items-center justify-center">
              <span className="rounded-full bg-slate-800 px-5 py-2.5 font-bold text-strong">아무 곳이나 눌러 멈추기</span>
            </p>
          ) : (
            <button
              onPointerDown={() => {
                pressedRef.current = true;
              }}
              // detail 0 = 키보드 조작
              onClick={(e) => (pressedRef.current || e.detail === 0) && start()}
              className="h-16 w-full rounded-2xl bg-blue-600 text-xl font-extrabold text-white transition active:scale-95"
            >
              {outcome ? "다시 도전" : "시작"}
            </button>
          )}
          <p className={`mt-2 h-5 text-center text-sm text-slate-400 ${playing ? "opacity-0" : ""}`}>
            {best[mode] !== null && `최고 ${best[mode]}점`}
          </p>
        </div>
      </div>
    </GameLayout>
  );
}
