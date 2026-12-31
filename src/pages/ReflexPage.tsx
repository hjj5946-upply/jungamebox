// src/pages/ReflexPage.tsx
import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent, type PointerEvent } from "react";
import { flushSync } from "react-dom";
import GameLayout from "../layouts/GameLayout";
import ReflexLeaderboardPanel from "../components/ReflexLeaderboardPanel";
import Gunman from "../components/duel/Gunman";
import { ANIMAL_RANKS, MIN_REACTION_MS, RIVALS, pickDelay, readDuel, rivalTime, saveDuel } from "../components/duel/duel";
import { recordReflexScore } from "../lib/reflex";
import { validateNickname, NICKNAME_MAX } from "../lib/nickname";
import { eventTime } from "../lib/eventTime";
import { vibrate } from "../lib/vibrate";

// shot: 둘 다 쏜 직후. 누가 빨랐는지 잠깐 숨긴다
type Phase = "idle" | "waiting" | "ready" | "toosoon" | "shot" | "result";
type Round = { mine: number; rival: number; record: boolean };

const SHOT_MS = 650;
const MEDALS = ["🥇", "🥈", "🥉"];

export default function ReflexPage() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [round, setRound] = useState<Round | null>(null);
  const [history, setHistory] = useState<number[]>([]);
  const [save, setSave] = useState(readDuel);
  // 지금 상대. 다 이긴 뒤에는 고양이와 계속 겨룬다
  const [level, setLevel] = useState(() => Math.min(readDuel().beaten, RIVALS.length - 1));
  const [showRanking, setShowRanking] = useState(false);

  const [nickname, setNickname] = useState("");
  const [nicknameError, setNicknameError] = useState<string | null>(null);

  const startAtRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);
  // 한 라운드에 기록이 두 번 제출되는 것을 막는 가드
  const submittedRef = useRef(false);
  // 마지막으로 누른 탭이 라운드를 끝낸 탭인지 (onNextClick 참고)
  const endedByTapRef = useRef(false);

  const rival = RIVALS[level];
  const won = round !== null && round.mine <= round.rival;

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    []
  );

  const later = (run: () => void, ms: number) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = window.setTimeout(run, ms);
  };

  const onChangeNickname = (e: ChangeEvent<HTMLInputElement>) => {
    setNickname(e.target.value);
    setNicknameError(validateNickname(e.target.value));
  };

  const startWaiting = () => {
    setRound(null);
    setPhase("waiting");
    startAtRef.current = null;
    submittedRef.current = false;
    later(() => {
      // 신호가 화면에 반영된 뒤에 시간을 재기 시작한다
      flushSync(() => setPhase("ready"));
      startAtRef.current = performance.now();
    }, pickDelay());
  };

  const failEarly = () => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    vibrate([40, 40, 40]);
    setPhase("toosoon");
  };

  const onTapArea = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return; // 마우스는 왼쪽 버튼만
    endedByTapRef.current = phase === "waiting" || phase === "ready" || phase === "shot";
    shoot(eventTime(e));
  };

  const shoot = (at: number) => {
    if (phase === "waiting") {
      failEarly();
      return;
    }
    // 다시 그려지기 전에 두 번째 손가락 등이 또 기록하는 것을 막는다
    if (phase !== "ready" || submittedRef.current) return;

    const startAt = startAtRef.current;
    const raw = startAt === null ? -1 : at - startAt;
    // 신호를 보고 누른 것이 아니다(찍어서 눌렀거나, 신호 전에 누른 것이 늦게 처리됨). 기록이 아니라 실패다
    if (raw < MIN_REACTION_MS) {
      failEarly();
      return;
    }

    submittedRef.current = true;
    const mine = Math.round(raw);
    const result: Round = { mine, rival: rivalTime(rival), record: save.best === null || mine < save.best };
    const win = mine <= result.rival;
    setRound(result);
    setPhase("shot");
    vibrate(35);
    later(() => {
      setPhase("result");
      setHistory((prev) => [...prev, mine].slice(-5));
      vibrate(win ? [30, 40, 90] : 180);
    }, SHOT_MS);

    const next = {
      best: result.record ? mine : save.best,
      beaten: win ? Math.max(save.beaten, level + 1) : save.beaten,
    };
    setSave(next);
    saveDuel(next);

    recordReflexScore(mine, nickname.trim() || "NONAME").catch((err) =>
      console.error("[Reflex] failed to save score", err)
    );
  };

  // 키보드로도 쏠 수 있게 한다
  const shootRef = useRef(shoot);
  useEffect(() => {
    shootRef.current = shoot;
  });
  const aiming = phase === "waiting" || phase === "ready";
  useEffect(() => {
    if (!aiming) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || (e.key !== " " && e.key !== "Enter") || e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      shootRef.current(eventTime(e));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aiming]);

  // 랭킹에 올라가는 이름이므로 판마다 검사한다
  const nameError = validateNickname(nickname);

  const onStartClick = () => {
    setNicknameError(nameError);
    if (!nameError) startWaiting();
  };

  const onNextClick = (e: MouseEvent<HTMLButtonElement>) => {
    // 라운드를 끝낸 탭에서 손을 떼면, 그 자리에 새로 나타난 이 버튼으로 click 이 들어온다.
    // 버튼을 새로 누른 것이 아니므로 무시한다. (detail 0 = 키보드 조작은 허용)
    if (endedByTapRef.current && e.detail !== 0) return;
    setNicknameError(nameError);
    if (nameError) return;
    if (won) setLevel((v) => Math.min(v + 1, RIVALS.length - 1));
    startWaiting();
  };

  if (showRanking) {
    return (
      <GameLayout title="반사신경">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-strong">🏆 반사신경 랭킹 (상위 10개)</h2>
          <button
            onClick={() => setShowRanking(false)}
            className="rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-[12px] text-slate-100 transition hover:bg-slate-700"
          >
            닫기
          </button>
        </div>
        <ReflexLeaderboardPanel />
        <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
          <h3 className="mb-3 text-center text-sm font-bold text-strong">🌍 세계에서 가장 빠른 반사신경 순위</h3>
          <ol className="space-y-2">
            {ANIMAL_RANKS.map(([name, note], i) => (
              <li key={name} className="flex items-center gap-3 rounded-lg bg-amber-500/10 p-2.5">
                <span className="w-7 text-center text-lg font-bold text-strong">{MEDALS[i] ?? i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold text-strong">{name}</span>
                  <span className="block text-xs text-slate-400">{note}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </GameLayout>
    );
  }

  const live = phase === "waiting" || phase === "ready" || phase === "shot";
  const drawn = phase === "shot" || phase === "result";
  const ended = phase === "result";
  // 신호는 전환 효과 없이 한 번에 바뀌어야 한다
  const tone =
    phase === "ready" ? "bg-[#ffe600]" : phase === "shot" ? "bg-white" : phase === "waiting" ? "bg-[#2b1436]" : "";

  return (
    <GameLayout title="반사신경">
      <div
        className={`relative -m-4 flex h-[calc(100dvh-3rem)] min-h-[500px] touch-manipulation select-none flex-col overflow-hidden ${tone}`}
        onPointerDown={onTapArea}
      >
        {!live && (
          <div className="z-10 px-4 pt-3">
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={nickname}
                onChange={onChangeNickname}
                aria-label={`닉네임 (한글/영문 ${NICKNAME_MAX}자 이하)`}
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500"
                maxLength={NICKNAME_MAX}
                placeholder={`닉네임 (한글/영문 ${NICKNAME_MAX}자 이하)`}
              />
              <button
                onClick={() => setShowRanking(true)}
                className="shrink-0 rounded-lg bg-yellow-500 px-3 py-2 text-sm font-semibold text-black transition-colors hover:bg-yellow-600"
              >
                🏆 랭킹
              </button>
            </div>
            <p className="mt-1 h-4 text-[11px] text-red-500">{nicknameError}</p>
          </div>
        )}

        {/* 결투할 상대들 */}
        {!live && (
          <ol className="z-10 flex justify-center gap-1 px-3" aria-label="결투 상대">
            {RIVALS.map((r, i) => (
              <li
                key={r.name}
                className={`grid h-9 min-w-0 flex-1 place-items-center rounded-lg text-xl ${
                  i === level ? "bg-amber-500/30 ring-2 ring-amber-500" : i < save.beaten ? "" : "opacity-35 grayscale"
                }`}
                title={r.name}
              >
                {r.emoji}
              </li>
            ))}
          </ol>
        )}

        {/* 가운데 글 */}
        <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center px-5 text-center" aria-live="polite">
          {phase === "idle" && (
            <>
              <p className="text-sm text-slate-400">이번 상대</p>
              <h2 className="text-3xl font-black text-strong">{rival.name}</h2>
              <p className="mt-1 text-sm text-slate-300">“{rival.taunt}”</p>
              <p className="mt-3 text-xs text-slate-400">화면이 노랗게 번쩍이면 아무 데나 탭! 먼저 쏘면 이깁니다</p>
            </>
          )}
          {phase === "waiting" && <p className="animate-pulse text-xl font-bold tracking-[0.3em] text-white/70">기다려…</p>}
          {phase === "ready" && <p className="text-7xl font-black text-black">쏴!</p>}
          {phase === "shot" && <p className="animate-bounce-in text-7xl font-black text-black">탕!</p>}
          {phase === "toosoon" && (
            <>
              <h2 className="text-3xl font-black text-rose-500">너무 빨랐어요!</h2>
              <p className="mt-2 text-sm text-slate-300">신호를 보고 쏴야 해요. 찍어서 쏘면 반칙입니다</p>
            </>
          )}
          {ended && round && (
            <>
              <p className={`text-lg font-black ${won ? "text-emerald-500" : "text-rose-500"}`}>
                {won ? (level === RIVALS.length - 1 ? "전설의 총잡이!" : "승리!") : "졌다…"}
              </p>
              <h2 className="animate-bounce-in text-6xl font-black tabular-nums text-strong">
                {round.mine}
                <span className="ml-1 text-2xl">ms</span>
              </h2>
              <p className="mt-1 text-sm text-slate-300">
                {rival.name} {round.rival} ms · {Math.abs(round.mine - round.rival)} ms 차이
              </p>
              <p className="mt-1 text-xs font-bold text-amber-500">
                {round.record ? "🎖️ 내 최고 기록!" : `내 최고 ${save.best} ms`}
              </p>
              {won && <p className="mt-1 text-xs text-slate-400">“{rival.lose}”</p>}
            </>
          )}
        </div>

        {/* 결투장 */}
        <div className="relative h-52 shrink-0">
          <div className="absolute -top-16 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-gradient-to-b from-orange-400 to-rose-500 opacity-40" />
          <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-b from-[#c98544] to-[#8a5226]" />
          <span className="absolute bottom-10 left-[44%] text-4xl">🌵</span>
          {phase === "waiting" && (
            <>
              {/* 신호와 상관없이 지나간다. 놀라서 먼저 누르게 만드는 방해꾼 */}
              <span className="animate-tumble absolute bottom-5 left-0 text-3xl">🪹</span>
              <span className="animate-crow absolute -top-28 left-0 text-2xl">🐦‍⬛</span>
            </>
          )}
          <div className="absolute bottom-6 left-5">
            <Gunman emoji="😎" side="left" drawn={drawn} hit={ended && !won} won={ended && won} />
          </div>
          <div className="absolute bottom-6 right-5">
            <Gunman emoji={rival.emoji} side="right" drawn={drawn} hit={ended && won} won={ended && !won} />
          </div>
        </div>

        {/* 버튼 자리는 높이를 고정해 판마다 결투장이 움직이지 않게 한다 */}
        <div className="z-10 flex h-[104px] shrink-0 flex-col justify-center gap-2 bg-[#8a5226] px-4">
          {phase === "idle" && (
            <button
              onClick={onStartClick}
              disabled={!!nameError}
              className="w-full rounded-2xl bg-yellow-400 py-3.5 text-lg font-black text-black transition active:scale-95 disabled:opacity-50"
            >
              {nameError ? "닉네임을 먼저 적어 주세요" : "결투 신청"}
            </button>
          )}
          {(ended || phase === "toosoon") && (
            <button
              onClick={onNextClick}
              disabled={!!nameError}
              className="w-full rounded-2xl bg-yellow-400 py-3.5 text-lg font-black text-black transition active:scale-95 disabled:opacity-50"
            >
              {nameError ? "닉네임을 확인해 주세요" : won && level < RIVALS.length - 1 ? `다음 상대 ${RIVALS[level + 1].emoji} ${RIVALS[level + 1].name}` : "다시 결투"}
            </button>
          )}
          {!live && (
            <p className="truncate text-center text-xs tabular-nums text-white/90">
              {history.length ? `최근 ${history.map((v) => `${v}ms`).join(" · ")}` : "최근 기록이 여기에 쌓입니다"}
            </p>
          )}
        </div>
      </div>
    </GameLayout>
  );
}
