import { useEffect, useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import RankForm from "../components/tower/RankForm";
import TowerLeaderboardPanel from "../components/TowerLeaderboardPanel";
import TowerStage, { type Play } from "../components/tower/TowerStage";
import { isNight } from "../components/tower/sky";
import { drop, heightOf, newTower, readBest, writeBest } from "../components/tower/tower";
import { eventTime } from "../lib/eventTime";
import { vibrate } from "../lib/vibrate";

const PANEL_DELAY_MS = 1300; // 물러나며 탑 전체를 보여 준 뒤 결과를 띄운다
const TAP_GUARD_MS = 400;
const DROP_GUARD_MS = 90; // 한 번 누른 것이 두 층으로 이어지지 않게

const newPlay = (id: number): Play => ({
  id, tower: newTower(), startAt: performance.now(), last: null, hue: Math.floor(Math.random() * 360),
});

export default function TowerPage() {
  const [play, setPlay] = useState(() => newPlay(1));
  const [best, setBest] = useState(readBest);
  // 이번 판을 시작할 때의 최고 기록
  const [goal, setGoal] = useState(best);
  const [panel, setPanel] = useState(false);
  const [ranking, setRanking] = useState(false);
  // 빠르게 연달아 눌러도 언제나 최신 상태에 쌓도록 원본은 ref 에 둔다
  const playRef = useRef(play);
  const openedAtRef = useRef(0);

  const { tower } = play;
  const count = heightOf(tower);
  const over = tower.over;

  const update = (next: Play) => {
    playRef.current = next;
    setPlay(next);
  };

  /** 화면에 그려진 값이 아니라 누른 시각으로 판정한다. 그려진 값은 최대 한 프레임 늦다 */
  const tap = (at: number) => {
    const { id, tower: before, startAt, hue } = playRef.current;
    if (ranking || before.over || at - startAt < DROP_GUARD_MS) return;
    const last = drop(before, at - startAt);
    update({ id: id + 1, tower: last.tower, startAt: at, last, hue });
    if (last.result === "miss") {
      vibrate([80, 60, 200]);
    } else {
      // 도중에 나가도 남도록 층마다 저장한다
      const reached = heightOf(last.tower);
      if (reached > best) {
        setBest(reached);
        writeBest(reached);
      }
      vibrate(last.result === "perfect" ? [15, 25, 25 + Math.min(last.tower.streak, 8) * 8] : 18);
    }
  };
  const tapRef = useRef(tap);
  useEffect(() => {
    tapRef.current = tap;
  });

  useEffect(() => {
    if (over) return;
    const onKey = (event: KeyboardEvent) => {
      // 버튼에 있을 때의 스페이스는 그 버튼을 누르는 것이다
      if (event.repeat || event.key !== " " || event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      tapRef.current(eventTime(event));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [over]);

  useEffect(() => {
    if (!over) return;
    const timer = window.setTimeout(() => {
      openedAtRef.current = performance.now();
      setPanel(true);
    }, PANEL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [over]);

  const restart = () => {
    if (performance.now() - openedAtRef.current < TAP_GUARD_MS) return;
    setPanel(false);
    setGoal(best);
    update(newPlay(playRef.current.id + 1));
  };

  const record = count > goal;
  const night = isNight(count, over);

  return (
    <GameLayout title="탑 쌓기">
      {/* 화면 어디를 눌러도 쌓는다. 누르는 순간을 재야 하므로 onPointerDown 을 쓴다.
          -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
      <div
        onPointerDown={over ? undefined : (event) => tap(eventTime(event))}
        className={`relative -m-4 h-[calc(100dvh-3rem)] min-h-[24rem] select-none overflow-hidden ${over ? "" : "cursor-pointer touch-none"}`}
      >
        <TowerStage play={play} best={goal} />

        <div className="pointer-events-none absolute inset-x-0 top-0 pt-3 text-center">
          <p key={count} className={`text-6xl font-black leading-none tabular-nums ${count > 0 ? "animate-forge-pop" : ""} ${!night ? "text-black" : record && goal > 0 ? "text-amber-300" : "text-white"}`}>
            {count}<span className="ml-1 text-xl">층</span>
          </p>
          {goal > 0 && !over && <p className={`mt-1 text-xs font-bold ${night ? "text-white/80" : "text-black/70"}`}>최고 {Math.max(goal, count)}층</p>}
        </div>

        {count === 0 && !over && (
          <button
            // 바깥의 누르기(쌓기)로 이어지지 않게 막는다
            onPointerDown={(event) => event.stopPropagation()}
            onClick={() => setRanking(true)}
            className="absolute right-3 top-3 rounded-full bg-yellow-500 px-3.5 py-2 text-sm font-bold text-black shadow transition active:scale-95"
          >
            🏆 랭킹
          </button>
        )}

        {count === 0 && !over && (
          <p className="pointer-events-none absolute inset-x-0 bottom-8 text-center">
            <span className="rounded-full bg-slate-800 px-5 py-2.5 text-sm font-bold text-strong shadow ring-1 ring-veil/10">겹치는 순간 화면을 누르세요</span>
          </p>
        )}

        {panel && (
          <div className="absolute inset-x-0 bottom-0 flex justify-center p-4 pb-6">
            <div className="w-full max-w-xs animate-forge-pop rounded-3xl bg-slate-800 p-5 text-center shadow-2xl ring-1 ring-veil/10">
              <p className={`text-sm font-bold ${record ? "text-amber-500" : "text-slate-400"}`}>
                {record ? "최고 기록!" : `최고 ${best}층`}
              </p>
              <p className="text-4xl font-black tabular-nums text-strong">{count}<span className="ml-1 text-lg">층</span></p>
              <p className="mt-1 text-sm text-slate-300">
                완벽 <b className="tabular-nums">{tower.perfects}</b>번 · 최대 <b className="tabular-nums">{tower.bestStreak}</b>연속
              </p>
              <RankForm key={play.id} floors={count} perfects={tower.perfects} />
              <button onClick={restart} className="mt-4 w-full rounded-2xl bg-blue-600 py-3.5 text-lg font-extrabold text-white transition active:scale-95">
                한 판 더
              </button>
              <button onClick={() => setRanking(true)} className="mt-2 px-4 py-1.5 text-sm font-bold text-slate-400 hover:text-strong">
                🏆 랭킹 보기
              </button>
            </div>
          </div>
        )}

        {ranking && (
          <div
            onPointerDown={(event) => event.stopPropagation()}
            className="absolute inset-0 z-20 cursor-auto touch-auto overflow-y-auto bg-slate-900 p-4"
          >
            <TowerLeaderboardPanel />
            <button onClick={() => setRanking(false)} className="mt-4 w-full rounded-2xl bg-blue-600 py-3.5 font-bold text-white transition active:scale-95">
              닫기
            </button>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
