import { useEffect, useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import PaintStage, { type PaintStageHandle } from "../components/paint/PaintStage";
import {
  FEVER_COMBO, FEVER_MS, GAME_SEC, makeQuestion, PENALTY_MS, pointsFor, READY_MS, readBest, saveBest, TAP_GUARD_MS,
  type Question,
} from "../components/paint/stroop";
import { eventTime } from "../lib/eventTime";
import { vibrate } from "../lib/vibrate";

type Phase = "idle" | "ready" | "play" | "over";
type Tally = { score: number; combo: number; maxCombo: number; total: number; correct: number; reactMs: number };
type Note = { id: number; good: boolean; text: string };

const EMPTY: Tally = { score: 0, combo: 0, maxCombo: 0, total: 0, correct: 0, reactMs: 0 };
const RESULT_DELAY_MS = 900; // 그림을 먼저 보여주고, 연타하던 손이 다시 하기를 누르지 않게 한다

export default function ColorPage() {
  const stageRef = useRef<PaintStageHandle>(null);
  const startAtRef = useRef(0);
  const shownAtRef = useRef(0);
  const lockedRef = useRef(false);
  const stepTimerRef = useRef<number | undefined>(undefined); // 준비, 틀린 뒤 멈춤, 결과 표시
  const feverTimerRef = useRef<number | undefined>(undefined);
  const [phase, setPhase] = useState<Phase>("idle");
  const [question, setQuestion] = useState<Question | null>(null);
  const [tally, setTally] = useState<Tally>(EMPTY);
  const [note, setNote] = useState<Note | null>(null);
  const [fever, setFever] = useState(false);
  const [left, setLeft] = useState(GAME_SEC);
  const [resultShown, setResultShown] = useState(false);
  const [best, setBest] = useState(readBest);
  const [isRecord, setIsRecord] = useState(false);

  useEffect(() => () => {
    window.clearTimeout(stepTimerRef.current);
    window.clearTimeout(feverTimerRef.current);
  }, []);

  const later = (ms: number, run: () => void) => {
    window.clearTimeout(stepTimerRef.current);
    stepTimerRef.current = window.setTimeout(run, ms);
  };

  const ask = (prev: Question | null) => {
    const now = performance.now();
    shownAtRef.current = now;
    lockedRef.current = false;
    setQuestion(makeQuestion(prev, Math.min(1, (now - startAtRef.current) / (GAME_SEC * 1000))));
  };

  const start = () => {
    stageRef.current?.clear();
    setTally(EMPTY);
    setNote(null);
    setQuestion(null);
    setFever(false);
    setLeft(GAME_SEC);
    setResultShown(false);
    setIsRecord(false);
    setPhase("ready");
    vibrate(20);
    later(READY_MS, () => {
      startAtRef.current = performance.now();
      setPhase("play");
      ask(null);
    });
  };

  const finish = () => {
    window.clearTimeout(feverTimerRef.current);
    setPhase("over");
    setFever(false);
    setQuestion(null);
    stageRef.current?.finale(tally.correct);
    const record = tally.score > best;
    setIsRecord(record);
    if (record) {
      setBest(tally.score);
      saveBest(tally.score);
    }
    vibrate(record ? [50, 40, 50, 40, 160] : [60, 40, 60]);
    later(RESULT_DELAY_MS, () => setResultShown(true));
  };

  const answer = (says: boolean, at: number) => {
    if (phase !== "play" || !question || lockedRef.current) return;
    if (at - shownAtRef.current < TAP_GUARD_MS || at - startAtRef.current >= GAME_SEC * 1000) return;
    const reactMs = tally.reactMs + at - shownAtRef.current;
    const total = tally.total + 1;

    if (says !== question.isMatch) {
      lockedRef.current = true;
      window.clearTimeout(feverTimerRef.current);
      setFever(false);
      setTally({ ...tally, combo: 0, total, reactMs });
      setNote({ id: total, good: false, text: question.isMatch ? "땡! 같은 색이었어요" : `땡! 색은 ${question.color.name}` });
      stageRef.current?.wash();
      vibrate([80, 30, 40]);
      later(PENALTY_MS, () => ask(question));
      return;
    }

    const combo = tally.combo + 1;
    const points = pointsFor(combo, fever);
    const startsFever = combo % FEVER_COMBO === 0;
    setTally({
      score: tally.score + points, combo, maxCombo: Math.max(tally.maxCombo, combo), total, correct: tally.correct + 1, reactMs,
    });
    setNote({ id: total, good: true, text: `+${points}` });
    stageRef.current?.burst(question.color.hex, combo, fever || startsFever);
    if (startsFever) {
      setFever(true);
      window.clearTimeout(feverTimerRef.current);
      feverTimerRef.current = window.setTimeout(() => setFever(false), FEVER_MS);
      vibrate([40, 30, 40, 30, 90]);
    } else vibrate(Math.min(35, 12 + combo));
    ask(question);
  };

  const finishRef = useRef(finish);
  const answerRef = useRef(answer);
  useEffect(() => {
    finishRef.current = finish;
    answerRef.current = answer;
  });

  // 남은 시간. 호출 횟수가 아니라 시작한 시각과의 차이로 잰다
  useEffect(() => {
    if (phase !== "play") return;
    const timer = window.setInterval(() => {
      const remain = GAME_SEC - (performance.now() - startAtRef.current) / 1000;
      setLeft(Math.max(0, Math.ceil(remain)));
      if (remain <= 0) {
        window.clearInterval(timer);
        finishRef.current();
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [phase]);

  // 키보드: 왼쪽 화살표 = O, 오른쪽 화살표 = X
  useEffect(() => {
    if (phase !== "play") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
      e.preventDefault();
      answerRef.current(e.key === "ArrowLeft", eventTime(e));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase]);

  const accuracy = tally.total > 0 ? Math.round((tally.correct / tally.total) * 100) : 0;
  const hurry = phase === "play" && left <= 10;
  const stats = [
    { label: "정답률", value: `${accuracy}%` },
    { label: "최고 콤보", value: tally.maxCombo },
    { label: "평균 반응", value: tally.total > 0 ? `${(tally.reactMs / tally.total / 1000).toFixed(2)}초` : "-" },
  ];

  return (
    <GameLayout title="스투룹테스트">
      {/* -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
      <div className="relative -m-4 flex h-[calc(100dvh-3rem)] min-h-[26rem] select-none flex-col overflow-hidden">
        <PaintStage ref={stageRef} question={question} finished={phase === "over"} />

        {/* 점수판. 페인트가 튀어도 읽히도록 바탕을 깐다 */}
        <div className="relative z-10 p-3">
          <div className="overflow-hidden rounded-2xl bg-slate-800">
            <div className="flex items-center justify-between px-4 py-2">
              <p className="text-2xl font-extrabold tabular-nums text-strong">{tally.score.toLocaleString()}</p>
              <p className={`text-sm font-bold ${fever ? "text-pink-500" : "text-slate-400"}`}>
                {fever ? "피버! 점수 2배" : best > 0 ? `최고 ${best.toLocaleString()}` : ""}
              </p>
              <p className={`text-2xl font-extrabold tabular-nums ${hurry ? "text-rose-500" : "text-strong"}`}>{left}초</p>
            </div>
            <div className="h-1.5 bg-slate-700">
              {phase === "play" && (
                <div
                  className={`animate-time-bar h-full ${fever ? "bg-gradient-to-r from-rose-500 via-yellow-400 to-blue-500" : hurry ? "bg-rose-500" : "bg-blue-500"}`}
                  style={{ animationDuration: `${GAME_SEC}s` }}
                />
              )}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-6 text-center">
          {phase === "idle" && (
            <>
              <p className="text-xl font-extrabold text-strong">글자의 뜻과 색이 같으면 O,<br />다르면 X</p>
              <div className="mt-6 grid w-full max-w-xs grid-cols-2 gap-3">
                <div className="rounded-2xl bg-slate-800 py-5">
                  <p className="text-4xl font-black text-red-500">빨강</p>
                  <p className="mt-3 text-2xl font-black text-emerald-500">O</p>
                </div>
                <div className="rounded-2xl bg-slate-800 py-5">
                  <p className="text-4xl font-black text-red-500">파랑</p>
                  <p className="mt-3 text-2xl font-black text-rose-500">X</p>
                </div>
              </div>
              <p className="mt-6 text-sm text-slate-400">
                {GAME_SEC}초 동안 맞힌 만큼 벽에 페인트가 튀어요
                <br />
                {FEVER_COMBO}번 연속으로 맞히면 피버!
              </p>
            </>
          )}
          {phase === "ready" && <p className="animate-forge-pop text-5xl font-black text-strong">준비!</p>}
        </div>

        {/* 콤보와 채점. 페인트 위에서도 읽히도록 바탕을 깐다 */}
        <div className="pointer-events-none relative z-10 flex h-12 items-center justify-center gap-2" aria-live="off">
          {phase === "play" && note && (
            <p
              key={note.id}
              className={`animate-forge-pop rounded-full bg-slate-900/90 px-4 py-1.5 font-extrabold tabular-nums ${note.good ? "text-strong" : "text-rose-500"}`}
            >
              {note.good && tally.combo > 1 && <span className="mr-2 text-xl text-amber-500">{tally.combo}콤보</span>}
              {note.text}
            </p>
          )}
        </div>

        <div className="relative z-10 px-4 pb-4 pt-2">
          {phase === "play" || phase === "ready" ? (
            <div className="flex gap-3">
              {([true, false] as const).map((says) => (
                <button
                  key={String(says)}
                  // 누르는 순간 채점한다. detail 0 = 키보드 조작
                  onPointerDown={(e) => e.button === 0 && answer(says, eventTime(e))}
                  onClick={(e) => e.detail === 0 && answer(says, eventTime(e))}
                  aria-label={says ? "같다" : "다르다"}
                  className={`h-24 flex-1 touch-none rounded-3xl text-5xl font-black text-white transition-transform active:scale-90 ${
                    says ? "bg-emerald-600" : "bg-rose-600"
                  }`}
                >
                  {says ? "O" : "X"}
                </button>
              ))}
            </div>
          ) : phase === "idle" ? (
            <button
              onClick={start}
              className="h-14 w-full rounded-2xl bg-blue-600 text-xl font-extrabold text-white transition hover:bg-blue-700 active:scale-95"
            >
              시작하기
            </button>
          ) : (
            resultShown && (
              <div className="animate-forge-pop rounded-3xl bg-slate-800 p-4 text-center shadow-lg" aria-live="polite">
                <p className={`text-sm font-bold ${isRecord ? "text-amber-500" : "text-slate-400"}`}>
                  {isRecord ? "신기록!" : `최고 ${best.toLocaleString()}`}
                </p>
                <p className="text-4xl font-extrabold tabular-nums text-strong">{tally.score.toLocaleString()}점</p>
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
                  className="h-12 w-full rounded-2xl bg-blue-600 text-lg font-extrabold text-white transition hover:bg-blue-700 active:scale-95"
                >
                  다시 하기
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </GameLayout>
  );
}
