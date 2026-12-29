import { useEffect, useRef, useState } from "react";
import { Delete } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import DojoStage, { type DojoStageHandle } from "../components/dojo/DojoStage";
import {
  beltOf, BELTS, CHARGE_COMBO, GAME_SEC, makeQuestion, readBest, REVEAL_MS, saveBest, TAP_GUARD_MS, tilesFor,
  type Question,
} from "../components/dojo/math";
import { vibrate } from "../lib/vibrate";

type Phase = "ready" | "playing" | "ended";
type Tally = { tiles: number; combo: number; maxCombo: number; total: number; correct: number };

const EMPTY: Tally = { tiles: 0, combo: 0, maxCombo: 0, total: 0, correct: 0 };
const RESULT_DELAY_MS = 700; // 숫자를 누르던 손이 다시 하기를 누르지 않게 한다
const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "erase"];

/** 매듭지은 띠 */
function Belt({ color, className }: { color: string; className: string }) {
  return (
    <span className={`relative inline-block rounded-sm border border-zinc-500 ${className}`} style={{ backgroundColor: color }}>
      <span className="absolute left-1/2 top-1/2 h-[160%] w-[18%] -translate-x-1/2 -translate-y-1/2 rounded-sm border border-zinc-500" style={{ backgroundColor: color }} />
    </span>
  );
}

export default function MathPage() {
  const stageRef = useRef<DojoStageHandle>(null);
  const startAtRef = useRef(0);
  const shownAtRef = useRef(0);
  const stepTimerRef = useRef<number | undefined>(undefined); // 정답 보여주기, 결과 표시
  const beltTimerRef = useRef<number | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>("ready");
  const [question, setQuestion] = useState<Question | null>(null);
  const [input, setInput] = useState("");
  const [reveal, setReveal] = useState(false);
  const [tally, setTally] = useState<Tally>(EMPTY);
  const [left, setLeft] = useState(GAME_SEC);
  const [promoted, setPromoted] = useState(false);
  const [resultShown, setResultShown] = useState(false);
  const [best, setBest] = useState(readBest);
  const [isRecord, setIsRecord] = useState(false);

  const belt = beltOf(tally.tiles);
  const nextBelt = BELTS[belt + 1];
  const charged = phase === "playing" && tally.combo > 0 && tally.combo % CHARGE_COMBO === 0;

  useEffect(() => () => {
    window.clearTimeout(stepTimerRef.current);
    window.clearTimeout(beltTimerRef.current);
  }, []);

  const ask = (prev: Question | null, correct: number) => {
    shownAtRef.current = performance.now();
    setQuestion(makeQuestion(prev, correct));
    setInput("");
    setReveal(false);
  };

  const start = () => {
    stageRef.current?.clear();
    window.clearTimeout(stepTimerRef.current);
    startAtRef.current = performance.now();
    setTally(EMPTY);
    setLeft(GAME_SEC);
    setPromoted(false);
    setResultShown(false);
    setIsRecord(false);
    setPhase("playing");
    ask(null, 0);
    vibrate(20);
  };

  const finish = () => {
    if (phase !== "playing") return;
    window.clearTimeout(stepTimerRef.current);
    window.clearTimeout(beltTimerRef.current);
    setPhase("ended");
    setQuestion(null);
    setInput("");
    setReveal(false);
    setPromoted(false);
    const record = tally.tiles > best;
    setIsRecord(record);
    if (record) {
      setBest(tally.tiles);
      saveBest(tally.tiles);
    }
    vibrate(record ? [50, 40, 50, 40, 160] : [60, 40, 60]);
    stepTimerRef.current = window.setTimeout(() => setResultShown(true), RESULT_DELAY_MS);
  };

  const press = (key: string) => {
    const now = performance.now();
    if (phase !== "playing" || !question || reveal || now - shownAtRef.current < TAP_GUARD_MS) return;
    if (now - startAtRef.current >= GAME_SEC * 1000) return;
    if (key === "erase") {
      setInput(input.slice(0, -1));
      return;
    }

    const typed = input + key;
    const digits = String(question.answer);
    setInput(typed);
    if (typed.length < digits.length) {
      vibrate(8);
      return;
    }

    // 자릿수를 다 쓰면 바로 채점한다
    const total = tally.total + 1;
    if (typed !== digits) {
      setReveal(true);
      setTally({ ...tally, combo: 0, total });
      stageRef.current?.bounce();
      vibrate([70, 40, 40]);
      stepTimerRef.current = window.setTimeout(() => ask(question, tally.correct), REVEAL_MS);
      return;
    }

    const combo = tally.combo + 1;
    const broken = tilesFor(combo, charged);
    const tiles = tally.tiles + broken;
    const correct = tally.correct + 1;
    setTally({ tiles, combo, maxCombo: Math.max(tally.maxCombo, combo), total, correct });
    stageRef.current?.smash(broken, charged);
    if (beltOf(tiles) > belt) {
      stageRef.current?.promote(BELTS[beltOf(tiles)].color);
      setPromoted(true);
      window.clearTimeout(beltTimerRef.current);
      beltTimerRef.current = window.setTimeout(() => setPromoted(false), 1500);
      vibrate([40, 30, 40, 30, 120]);
    } else vibrate(charged ? [30, 30, 140] : 20 + broken * 8);
    ask(question, correct);
  };

  const pressRef = useRef(press);
  const finishRef = useRef(finish);
  useEffect(() => {
    pressRef.current = press;
    finishRef.current = finish;
  });

  useEffect(() => {
    if (phase !== "playing") return;
    // 남은 시간은 호출 횟수가 아니라 시작한 시각과의 차이로 잰다
    const timer = window.setInterval(() => {
      const remain = GAME_SEC - (performance.now() - startAtRef.current) / 1000;
      setLeft(Math.max(0, Math.ceil(remain)));
      if (remain <= 0) {
        window.clearInterval(timer);
        finishRef.current();
      }
    }, 100);
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) pressRef.current(e.key);
      else if (e.key === "Backspace") pressRef.current("erase");
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("keydown", onKey);
    };
  }, [phase]);

  const hurry = phase === "playing" && left <= 10;
  const stats = [
    { label: "맞힌 문제", value: `${tally.correct} / ${tally.total}` },
    { label: "정답률", value: `${tally.total > 0 ? Math.round((tally.correct / tally.total) * 100) : 0}%` },
    { label: "최고 콤보", value: tally.maxCombo },
  ];

  return (
    <GameLayout title="암산의 달인">
      {/* -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
      <div className="relative -m-4 flex h-[calc(100dvh-3rem)] min-h-[29rem] select-none flex-col overflow-hidden">
        <div className="relative z-10 p-3 pb-0">
          <div className="overflow-hidden rounded-2xl bg-slate-800">
            <div className="flex items-center justify-between gap-2 px-4 py-2">
              <div className="min-w-0">
                <p className="text-xl font-extrabold leading-tight tabular-nums text-strong">기와 {tally.tiles}장</p>
                <p className="flex items-center gap-2 text-xs font-semibold text-slate-400">
                  <Belt color={BELTS[belt].color} className="h-2 w-8" />
                  <span className="truncate">{nextBelt ? `${nextBelt.name}까지 ${nextBelt.need - tally.tiles}장` : "최고의 경지!"}</span>
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {phase === "playing" && (
                  <button onClick={finish} className="rounded-lg bg-slate-700 px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:bg-slate-600">
                    중단
                  </button>
                )}
                <p className={`text-2xl font-extrabold tabular-nums ${hurry ? "text-rose-500" : "text-strong"}`}>{left}초</p>
              </div>
            </div>
            <div className="h-1.5 bg-slate-700">
              {phase === "playing" && (
                <div
                  className={`animate-time-bar h-full ${hurry ? "bg-rose-500" : "bg-orange-500"}`}
                  style={{ animationDuration: `${GAME_SEC}s` }}
                />
              )}
            </div>
          </div>
        </div>

        <DojoStage
          ref={stageRef}
          question={question}
          input={input}
          reveal={reveal}
          charged={charged}
          beltColor={BELTS[belt].color}
        />
        <p className="sr-only" aria-live="polite">
          {question && `${question.a} ${question.op} ${question.b}`}
        </p>

        {/* 콤보와 승급 */}
        <div className="pointer-events-none absolute inset-x-0 top-[5.5rem] z-10 flex justify-between px-4 font-extrabold">
          {phase === "playing" && (
            <p key={tally.combo} className={`animate-forge-pop text-lg ${charged ? "text-orange-500" : "text-strong"}`}>
              {charged ? "기합 충전!" : tally.combo > 1 ? `${tally.combo}콤보` : ""}
            </p>
          )}
          {promoted && <p className="animate-forge-pop rounded-full bg-amber-500 px-3 py-0.5 text-black">{BELTS[belt].name} 승급!</p>}
        </div>

        <div className="relative z-10 px-4 pb-4 pt-2">
          {phase === "playing" ? (
            <div className="grid grid-cols-3 gap-1.5">
              {KEYS.map((key) => (
                <button
                  key={key}
                  // 누르는 순간 입력한다. detail 0 = 키보드 조작
                  onPointerDown={(e) => e.button === 0 && press(key)}
                  onClick={(e) => e.detail === 0 && press(key)}
                  aria-label={key === "erase" ? "지우기" : key}
                  className={`flex h-[clamp(2.75rem,8dvh,4rem)] touch-none items-center justify-center rounded-2xl bg-slate-700 text-2xl font-extrabold text-strong transition-transform active:scale-90 active:bg-slate-600 ${
                    key === "0" ? "col-span-2" : ""
                  }`}
                >
                  {key === "erase" ? <Delete size={26} /> : key}
                </button>
              ))}
            </div>
          ) : phase === "ready" ? (
            <div className="text-center">
              <p className="text-lg font-extrabold text-strong">문제를 풀어 기와를 격파하세요</p>
              <p className="mb-4 mt-2 text-sm leading-relaxed text-slate-400">
                답을 다 쓰면 바로 채점해요. 연속으로 맞힐수록
                <br />더 많이 부서지고, {CHARGE_COMBO}콤보마다 기합이 실려요
                {best > 0 && <span className="mt-1 block font-bold">최고 {best}장 · {BELTS[beltOf(best)].name}</span>}
              </p>
              <button
                onClick={start}
                className="h-14 w-full rounded-2xl bg-orange-600 text-xl font-extrabold text-white transition hover:bg-orange-700 active:scale-95"
              >
                시작하기
              </button>
            </div>
          ) : (
            // 결과가 나타날 때 무대가 움직이지 않게 자리를 미리 잡아 둔다
            <div className={resultShown ? "animate-forge-pop rounded-3xl bg-slate-800 p-4 text-center" : "invisible p-4 text-center"} aria-live="polite">
              <p className={`text-sm font-bold ${isRecord ? "text-amber-500" : "text-slate-400"}`}>{isRecord ? "신기록!" : `최고 ${best}장`}</p>
              <p className="flex items-center justify-center gap-3 text-3xl font-extrabold text-strong">
                <Belt color={BELTS[belt].color} className="h-3.5 w-14" />
                {BELTS[belt].name}
              </p>
              <p className="mt-1 font-bold text-slate-300">기와 {tally.tiles}장 격파</p>
              <div className="my-3 grid grid-cols-3">
                {stats.map((s) => (
                  <div key={s.label}>
                    <p className="text-xs text-slate-400">{s.label}</p>
                    <p className="font-extrabold tabular-nums text-strong">{s.value}</p>
                  </div>
                ))}
              </div>
              <button
                onClick={start}
                className="h-12 w-full rounded-2xl bg-orange-600 text-lg font-extrabold text-white transition hover:bg-orange-700 active:scale-95"
              >
                다시 하기
              </button>
            </div>
          )}
        </div>
      </div>
    </GameLayout>
  );
}
