import { useCallback, useEffect, useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import JellyStage, { type JellyStageHandle } from "../components/jelly/JellyStage";
import {
  ADVANCE_MS, growth, GROWTH_STEP_ROUND, limitMs, MILESTONE, PAD_COUNTS, pauseMs, randomPad,
  readBest, READY_MS, saveBest, showMs, type PadCount, type Phase,
} from "../components/jelly/memory";
import { vibrate } from "../lib/vibrate";

export default function MemoryPage() {
  const stageRef = useRef<JellyStageHandle>(null);
  // 순서 보여주기, 제한시간, 다음 라운드 대기는 동시에 일어나지 않으므로 타이머 하나로 충분하다
  const timerRef = useRef<number | undefined>(undefined);
  const [count, setCount] = useState<PadCount>(4);
  const [phase, setPhase] = useState<Phase>("idle");
  const [round, setRound] = useState(0);
  const [seq, setSeq] = useState<number[]>([]);
  const [inputIndex, setInputIndex] = useState(0);
  const [failReason, setFailReason] = useState("");
  const [best, setBest] = useState(() => readBest(4));
  const [startBest, setStartBest] = useState(0); // 이번 판을 시작할 때의 최고 기록

  const playing = phase === "showing" || phase === "input" || phase === "clear";
  const cleared = phase === "clear" ? round : Math.max(0, round - 1);
  const isRecord = startBest > 0 && cleared > startBest;

  const wait = useCallback((ms: number, run: () => void) => {
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(run, ms);
  }, []);
  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const fail = (reason: string, answer: number) => {
    window.clearTimeout(timerRef.current);
    setFailReason(reason);
    setPhase("fail");
    stageRef.current?.melt(answer);
    vibrate([70, 40, 120]);
  };

  // 하나 누를 때마다 제한시간을 다시 건다
  const armLimit = (r: number, answer: number) => {
    stageRef.current?.arm(limitMs(r));
    wait(limitMs(r), () => fail("시간 초과!", answer));
  };

  const beginRound = (s: number[], r: number) => {
    setSeq(s);
    setRound(r);
    setInputIndex(0);
    setPhase("showing");
    const show = (i: number) => {
      if (i === s.length) {
        setPhase("input");
        armLimit(r, s[0]);
        return;
      }
      stageRef.current?.sing(s[i], showMs(r));
      vibrate(8);
      wait(showMs(r) + pauseMs(r), () => show(i + 1));
    };
    wait(READY_MS, () => show(0));
  };

  const start = () => {
    if (playing) return;
    stageRef.current?.reset();
    setStartBest(best);
    vibrate(20);
    beginRound([randomPad(count)], 1);
  };

  const press = (pad: number) => {
    if (phase !== "input") return;
    if (pad !== seq[inputIndex]) {
      fail("틀렸어요!", seq[inputIndex]);
      return;
    }

    const combo = inputIndex + 1;
    const last = combo === seq.length;
    stageRef.current?.hit(pad, combo, last);
    setInputIndex(combo);
    if (!last) {
      vibrate(Math.min(30, 10 + combo * 2));
      armLimit(round, seq[combo]);
      return;
    }

    // 라운드 성공. 축하 연출은 진행을 기다리게 하지 않는다
    setPhase("clear");
    const newRecord = startBest > 0 && round === startBest + 1;
    const big = newRecord || round % MILESTONE === 0;
    stageRef.current?.cheer(big);
    vibrate(big ? [40, 40, 40, 40, 120] : 45);
    if (round > best) {
      setBest(round);
      saveBest(count, round);
    }
    const grown = [...seq];
    for (let i = 0; i < growth(round); i++) grown.push(randomPad(count));
    wait(ADVANCE_MS, () => beginRound(grown, round + 1));
  };

  const changeCount = (next: PadCount) => {
    if (playing || next === count) return;
    setCount(next);
    setBest(readBest(next));
    setPhase("idle");
    setRound(0);
    setSeq([]);
  };

  const goal = !playing || startBest === 0
    ? `최고 ${best}라운드`
    : isRecord
      ? "신기록 행진 중!"
      : round > startBest
        ? "깨면 신기록!"
        : `기록까지 ${startBest - cleared}라운드`;

  return (
    <GameLayout title="기억력테스트">
      {/* -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
      <div className="relative -m-4 flex h-[calc(100dvh-3rem)] min-h-[26rem] select-none flex-col overflow-hidden">
        <div className="relative z-10 flex items-center justify-between gap-2 px-4 pt-3">
          <div className="min-w-0">
            <p className="text-2xl font-extrabold leading-tight tabular-nums text-strong">
              {round === 0 ? "준비" : `${round}라운드`}
            </p>
            <p className={`truncate text-sm font-semibold ${isRecord && playing ? "text-amber-500" : "text-slate-400"}`}>{goal}</p>
          </div>
          <div className="flex shrink-0 gap-1 rounded-2xl bg-slate-800 p-1">
            {PAD_COUNTS.map((n) => (
              <button
                key={n}
                onClick={() => changeCount(n)}
                disabled={playing}
                aria-pressed={count === n}
                className={`rounded-xl px-2 py-2 text-sm font-bold transition disabled:opacity-50 ${
                  count === n ? "bg-emerald-600 text-white" : "text-slate-400 hover:text-strong"
                }`}
              >
                {n}마리
              </button>
            ))}
          </div>
        </div>

        <JellyStage key={count} ref={stageRef} count={count} active={phase === "input"} onPress={press} />

        <div className="relative z-10 px-4 pb-4">
          <div className="flex h-10 items-center justify-center text-center" aria-live="polite">
            {phase === "idle" && <p className="text-sm text-slate-400">뛰어오른 젤리를 순서대로 눌러 주세요</p>}
            {phase === "showing" && <p className="font-bold text-slate-300">잘 보세요…</p>}
            {phase === "input" && (
              <p className="font-bold tabular-nums text-slate-300">
                따라 눌러요! <span className="text-xl font-extrabold text-strong">{inputIndex}</span> / {seq.length}
              </p>
            )}
            {phase === "clear" && (
              <p className="animate-forge-pop text-xl font-extrabold text-emerald-500">
                {startBest > 0 && round === startBest + 1 ? "신기록!" : round % MILESTONE === 0 ? `${round}라운드 돌파!` : "성공!"}
              </p>
            )}
            {phase === "fail" && (
              <p className="font-bold text-strong">
                <span className="text-rose-500">{failReason}</span> 손 든 젤리가 정답이에요
              </p>
            )}
          </div>

          {/* 진행 중에는 제한시간 막대, 아니면 버튼 */}
          <div className="flex h-14 items-center">
            {playing ? (
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-700">
                {phase === "input" && (
                  <div
                    // key: 누를 때마다 요소를 새로 만들어 처음부터 다시 줄어든다
                    key={`${round}-${inputIndex}`}
                    className="animate-time-bar h-full rounded-full bg-emerald-500"
                    style={{ animationDuration: `${limitMs(round)}ms` }}
                  />
                )}
              </div>
            ) : (
              <button
                onClick={start}
                className="h-14 w-full rounded-2xl bg-emerald-600 text-xl font-extrabold text-white transition hover:bg-emerald-700 active:scale-95"
              >
                {phase === "fail" ? "다시 도전" : "시작하기"}
              </button>
            )}
          </div>
          <p className="mt-2 text-center text-xs text-slate-400">
            갈수록 빨라지고, {GROWTH_STEP_ROUND}라운드부터는 두 마리씩 늘어나요
          </p>
        </div>
      </div>
    </GameLayout>
  );
}
