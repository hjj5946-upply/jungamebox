import { useEffect, useRef, useState, type PointerEvent } from "react";
import GameLayout from "../layouts/GameLayout";
import { PHRASES, type Difficulty, type Phrase } from "../data/phrases";
import { countLetters, rate, readBests, saveBests, type Rating } from "../components/news/news";
import { eventTime } from "../lib/eventTime";
import { vibrate } from "../lib/vibrate";

// accident: 발음이 꼬여 방송사고 화면이 나가는 중
type Phase = "ready" | "count" | "live" | "result" | "accident";

const LEVELS: { id: Difficulty; name: string }[] = [
  { id: "easy", name: "쉬움" },
  { id: "normal", name: "보통" },
  { id: "hard", name: "어려움" },
];
const COUNT_MS = 650;
const RATING_MS = 1300; // 시청률이 올라가는 시간
const TAP_GUARD_MS = 350; // 화면이 바뀐 직후 같은 자리를 두 번 누른 탭을 무시한다
const BARS = ["#c0c0c0", "#c0c000", "#00c0c0", "#00c000", "#c000c0", "#c00000", "#0000c0"];

// 지금 보이는 문장은 빼서 같은 문장이 연달아 나오지 않게 한다
function pickPhrase(difficulty: Difficulty, now?: Phrase): Phrase {
  const list = PHRASES.filter((p) => p.difficulty === difficulty && p.text !== now?.text);
  return list[Math.floor(Math.random() * list.length)];
}

/** 매 프레임 이 숫자만 다시 그린다 */
function OnAirTime({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    let raf = requestAnimationFrame(function tick() {
      setNow(performance.now());
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, []);
  // 매 프레임 바뀌므로 화면 낭독기는 읽지 않게 한다
  return <span aria-hidden="true">{(Math.max(0, now - startedAt) / 1000).toFixed(2)}</span>;
}

function RatingCounter({ percent }: { percent: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, Math.max(0, now - start) / RATING_MS);
      setShown(percent * (1 - Math.pow(1 - t, 3)));
      if (t < 1) raf = requestAnimationFrame(tick);
      else vibrate(percent >= 38 ? [30, 40, 90] : 25);
    });
    return () => cancelAnimationFrame(raf);
  }, [percent]);

  return (
    <div className="w-full">
      <span className="sr-only">{percent.toFixed(1)}%</span>
      <p aria-hidden="true" className="text-6xl font-black tabular-nums text-strong [@media(max-height:640px)]:text-5xl">
        {shown.toFixed(1)}
        <span className="text-3xl">%</span>
      </p>
      <div className="mt-3 h-4 overflow-hidden rounded-full bg-slate-700">
        <div className="h-full rounded-full bg-gradient-to-r from-sky-500 to-rose-500" style={{ width: `${(shown / 70) * 100}%` }} />
      </div>
    </div>
  );
}

export default function ReadingPage() {
  const [difficulty, setDifficulty] = useState<Difficulty>("easy");
  const [phrase, setPhrase] = useState<Phrase>(() => pickPhrase("easy"));
  const [phase, setPhase] = useState<Phase>("ready");
  const [count, setCount] = useState(3);
  const [startedAt, setStartedAt] = useState(0);
  const [result, setResult] = useState<{ seconds: number; rating: Rating; record: boolean } | null>(null);
  const [bests, setBests] = useState(readBests);
  const changedAtRef = useRef(0);
  const downAtRef = useRef(0); // 지금 누르고 있는 것이 언제 시작됐는지

  const go = (next: Phase) => {
    changedAtRef.current = performance.now();
    setPhase(next);
  };

  // 3, 2, 1, 큐!
  useEffect(() => {
    if (phase !== "count") return;
    const timer = window.setTimeout(() => {
      if (count > 1) {
        vibrate(15);
        setCount(count - 1);
        return;
      }
      vibrate(60);
      setStartedAt(performance.now());
      changedAtRef.current = performance.now();
      setPhase("live");
    }, COUNT_MS);
    return () => clearTimeout(timer);
  }, [phase, count]);

  const start = () => {
    vibrate(15);
    setCount(3);
    setResult(null);
    go("count");
  };

  const change = (next: Difficulty) => {
    setDifficulty(next);
    setPhrase(pickPhrase(next, phrase));
    setResult(null);
    go("ready");
  };

  const finish = (at: number) => {
    const seconds = (at - startedAt) / 1000;
    const rating = rate(countLetters(phrase.text), seconds);
    const record = rating.counted && rating.percent > (bests[difficulty] ?? 0);
    if (record) {
      const next = { ...bests, [difficulty]: rating.percent };
      setBests(next);
      saveBests(next);
    }
    setResult({ seconds, rating, record });
    vibrate(20);
    go("result");
  };

  const accident = () => {
    vibrate([80, 40, 80, 40, 160]);
    go("accident");
  };

  /** 화면이 막 바뀌었거나, 바뀌기 전부터 누르고 있던 손을 뗀 것이면 무시한다 */
  const guarded = (run: () => void) => ({
    onPointerDown: () => {
      downAtRef.current = performance.now();
    },
    onClick: (e: { detail: number }) => {
      const at = e.detail === 0 ? performance.now() : downAtRef.current; // detail 0 = 키보드
      if (at - changedAtRef.current > TAP_GUARD_MS) run();
    },
  });
  // 읽기를 끝낸 순간을 정확히 재야 하므로 누르는 순간에 처리한다
  const press = (run: (at: number) => void) => ({
    onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
      if (e.button === 0 && performance.now() - changedAtRef.current > TAP_GUARD_MS) run(eventTime(e));
    },
    onClick: (e: { detail: number; timeStamp: number }) => {
      if (e.detail === 0) run(eventTime(e));
    },
  });

  const live = phase === "live";
  const best = bests[difficulty];

  if (phase === "accident") {
    return (
      <GameLayout title="나도아나운서">
        <div className="relative -m-4 flex h-[calc(100dvh-3rem)] flex-col">
          <div className="animate-glitch flex flex-1">
            {BARS.map((color) => (
              <div key={color} className="flex-1" style={{ backgroundColor: color }} />
            ))}
          </div>
          <div className="absolute inset-x-0 top-[30%] bg-black/85 py-6 text-center text-white">
            <p className="text-3xl font-black">방송 사고</p>
            <p className="mt-2 text-sm text-white/80">앵커의 혀가 꼬여 잠시 후 다시 방송합니다</p>
            <p className="mt-3 px-6 text-sm text-white/60">“{phrase.text}”</p>
          </div>
          <div className="absolute inset-x-4 bottom-6 flex gap-2">
            <button {...guarded(() => change(difficulty))} className="flex-1 rounded-2xl bg-black/80 py-4 font-bold text-white">
              다른 뉴스
            </button>
            <button {...guarded(start)} className="flex-1 rounded-2xl bg-red-600 py-4 font-bold text-white transition active:scale-95">
              다시 생방송
            </button>
          </div>
        </div>
      </GameLayout>
    );
  }

  return (
    <GameLayout title="나도아나운서">
      <div className="relative -m-4 flex h-[calc(100dvh-3rem)] min-h-[500px] flex-col">
        {/* 방송국 윗줄 */}
        <div className="flex items-center justify-between px-4 pt-4">
          <span
            className={`rounded-md px-3 py-1.5 text-sm font-black tracking-widest ${
              live ? "animate-on-air bg-red-600 text-white" : "bg-slate-700 text-slate-400"
            }`}
          >
            ON AIR
          </span>
          <span className="text-xs tabular-nums text-slate-400">
            {best === undefined ? "아직 최고 시청률이 없어요" : `최고 시청률 ${best.toFixed(1)}%`}
          </span>
        </div>

        <div className={`mx-4 mt-3 flex gap-1 rounded-xl bg-slate-800 p-1 ${phase === "count" || live ? "pointer-events-none opacity-30" : ""}`}>
          {LEVELS.map((level) => (
            <button
              key={level.id}
              onClick={() => change(level.id)}
              disabled={phase === "count" || live}
              aria-pressed={difficulty === level.id}
              className={`flex-1 rounded-lg py-2 text-sm font-bold ${
                difficulty === level.id ? "bg-blue-600 text-white" : "text-slate-400 hover:text-strong"
              }`}
            >
              {level.name}
            </button>
          ))}
        </div>

        {/* 대본 또는 시청률 */}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden px-5 text-center" aria-live="polite">
          {phase === "result" && result ? (
            <>
              <p className="text-sm font-bold text-slate-400">순간 최고 시청률</p>
              <RatingCounter percent={result.rating.percent} />
              <p className="mt-4 text-2xl font-black text-strong [@media(max-height:640px)]:mt-2 [@media(max-height:640px)]:text-xl">{result.rating.title}</p>
              <p className="mt-1 text-sm tabular-nums text-slate-400">
                {result.seconds.toFixed(2)}초 · 초당 {(countLetters(phrase.text) / Math.max(0.01, result.seconds)).toFixed(1)}글자
              </p>
              {result.record && <p className="mt-1 text-sm font-bold text-amber-500">🎖️ 최고 시청률 경신!</p>}
              <ul className="mt-4 space-y-1.5 [@media(max-height:640px)]:mt-2">
                {result.rating.comments.map((text, i) => (
                  <li
                    key={text}
                    className="animate-comment-up rounded-full [@media(max-height:640px)]:[&:not(:first-child)]:hidden bg-slate-800 px-4 py-1.5 text-sm text-slate-200"
                    style={{ animationDelay: `${RATING_MS + i * 260}ms` }}
                  >
                    {text}
                  </li>
                ))}
              </ul>
            </>
          ) : phase === "count" ? (
            <p key={count} className="animate-cue text-[9rem] font-black leading-none text-strong">
              {count}
            </p>
          ) : (
            <>
              <p className={`text-balance font-black leading-snug text-strong [word-break:keep-all] ${phrase.text.length > 45 ? "text-2xl" : "text-3xl"}`}>
                {phrase.text}
              </p>
              <p className="mt-6 text-3xl font-black tabular-nums text-red-500">
                {live ? <OnAirTime startedAt={startedAt} /> : <span className="text-sm text-slate-400">큐 사인이 떨어지면 소리 내어 읽으세요</span>}
              </p>
            </>
          )}
        </div>

        {/* 뉴스 자막 */}
        <div className="flex shrink-0 items-stretch overflow-hidden bg-blue-900 text-sm text-white">
          <span className="z-10 grid shrink-0 place-items-center bg-red-600 px-3 font-black">속보</span>
          <p className="animate-ticker whitespace-nowrap py-2.5 font-bold">
            간장 공장 공장장, 된장 공장으로 이직설 · 내가 그린 기린 그림, 경매가 신기록 · 철수 책상 철책상 소유권 분쟁 계속 · 오늘 날씨 혀가 꼬이기 쉬움
          </p>
        </div>

        <div className="flex shrink-0 gap-2 px-4 py-4">
          {live ? (
            <>
              <button {...press(accident)} className="flex-1 touch-manipulation rounded-2xl bg-slate-700 py-5 font-bold text-strong">
                발음 꼬임
              </button>
              <button {...press(finish)} className="flex-[2] touch-manipulation rounded-2xl bg-red-600 py-5 text-xl font-black text-white">
                다 읽었다!
              </button>
            </>
          ) : (
            <>
              <button
                {...guarded(() => change(difficulty))}
                disabled={phase === "count"}
                className="flex-1 rounded-2xl bg-slate-700 py-5 font-bold text-strong transition-colors hover:bg-slate-600 disabled:opacity-40"
              >
                다른 뉴스
              </button>
              <button
                {...guarded(start)}
                disabled={phase === "count"}
                className="flex-[2] rounded-2xl bg-red-600 py-5 text-xl font-black text-white transition active:scale-95 disabled:opacity-40"
              >
                {phase === "result" ? "한 번 더" : "생방송 시작"}
              </button>
            </>
          )}
        </div>
      </div>
    </GameLayout>
  );
}
