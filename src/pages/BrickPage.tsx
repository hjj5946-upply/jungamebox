import { useEffect, useRef, useState } from "react";
import { ChevronsDown, RotateCcw } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import BrickStage, { type BrickStageHandle, type Progress } from "../components/brick/BrickStage";
import { BuildList, BuildStrip, PerkPopup } from "../components/brick/PerkCards";
import { BOSS_EVERY, newGame, xpFor, type Game } from "../components/brick/engine";
import { readBrick, writeBrick } from "../components/brick/save";
import { vibrate } from "../lib/vibrate";

const RECALL_AFTER_MS = 1500;
const PANEL_DELAY_MS = 2400; // 장벽이 무너지는 모습을 보여 준 뒤 결과를 띄운다
const TAP_GUARD_MS = 350;

export default function BrickPage() {
  const [{ game, best }, setSave] = useState(readBrick);
  // 이번 판을 시작할 때의 최고 기록. 끝났을 때 새 기록인지 비교한다
  const [goal, setGoal] = useState(best);
  const [flying, setFlying] = useState(false);
  const [recallable, setRecallable] = useState(false);
  const [asking, setAsking] = useState(false);
  const [panel, setPanel] = useState(false);
  const [building, setBuilding] = useState(false);
  // 쏘는 동안의 레벨과 강화. 공이 다 떨어지면 game 에 합쳐진다
  const [live, setLive] = useState<Progress | null>(null);
  const openedAtRef = useRef(0);
  const stageRef = useRef<BrickStageHandle>(null);

  const commit = (next: Game) => {
    const save = { game: next, best: Math.max(best, next.round) };
    setSave(save);
    writeBrick(save);
  };

  useEffect(() => {
    if (!flying) return;
    const timer = window.setTimeout(() => setRecallable(true), RECALL_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [flying]);

  useEffect(() => {
    if (!game.over) return;
    vibrate([60, 60, 60, 60, 200]);
    const timer = window.setTimeout(() => {
      openedAtRef.current = performance.now();
      setPanel(true);
    }, PANEL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [game.over]);

  const guarded = () => performance.now() - openedAtRef.current < TAP_GUARD_MS;

  const restart = () => {
    if (guarded()) return;
    setPanel(false);
    setAsking(false);
    setGoal(best);
    commit(newGame());
  };

  const handlePick = (index: number) => {
    // 갑자기 뜬 창을 모르고 누르지 않게
    if (guarded()) return;
    vibrate(live?.pick?.legend ? [30, 30, 80] : 20);
    openedAtRef.current = performance.now();
    stageRef.current?.choose(index);
  };

  const { level, xp, perks } = live ?? game;
  const record = game.round > goal;
  const untilBoss = BOSS_EVERY - (game.round % BOSS_EVERY);

  return (
    <GameLayout title="벽돌깨기">
      {/* -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
      <div className="relative -m-4 flex h-[calc(100dvh-3rem)] min-h-[26rem] flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 pb-1 pt-2">
          <p className="w-24 text-xs font-bold text-slate-400">
            최고 <span className="text-base font-extrabold tabular-nums text-strong">{Math.max(best, game.round)}</span>
          </p>
          <p className="text-center leading-none">
            <span className="block text-[0.7rem] font-bold text-slate-400">라운드</span>
            <span key={game.round} className={`block animate-forge-pop text-3xl font-black tabular-nums ${record && goal > 0 ? "text-amber-500" : "text-strong"}`}>
              {game.round}
            </span>
            <span className={`mt-0.5 block text-[0.7rem] font-bold ${game.boss || untilBoss <= 2 ? "text-rose-500" : "text-slate-400"}`}>
              {game.boss ? "보스전!" : `보스까지 ${untilBoss}`}
            </span>
          </p>
          <div className="flex w-24 justify-end">
            <button
              onClick={() => {
                openedAtRef.current = performance.now();
                setAsking(true);
              }}
              disabled={flying || game.over}
              aria-label="처음부터"
              className="rounded-full bg-slate-800 p-2 text-slate-400 transition hover:text-strong disabled:opacity-30"
            >
              <RotateCcw size={18} />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 px-4 pb-1.5">
          <span key={level} className="shrink-0 animate-forge-pop text-xs font-black tabular-nums text-pink-500">Lv.{level}</span>
          <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-700">
            <span className="block h-full rounded-full bg-pink-500 transition-[width] duration-200" style={{ width: `${Math.min(100, (xp / xpFor(level)) * 100)}%` }} />
          </span>
        </div>

        <BrickStage
          ref={stageRef}
          game={game}
          onShoot={() => setFlying(true)}
          onProgress={(next) => {
            if (next.pick && next.pick !== live?.pick) openedAtRef.current = performance.now();
            setLive(next);
          }}
          onSettle={(next) => {
            setLive(null);
            setFlying(false);
            setRecallable(false);
            commit(next);
          }}
        />

        <div className="relative z-10 flex h-14 shrink-0 items-center justify-center px-2">
          {flying ? (
            recallable && (
              <button
                onClick={() => {
                  stageRef.current?.recall();
                  setRecallable(false);
                }}
                className="flex items-center gap-1 rounded-full bg-blue-600 px-5 py-2 text-sm font-bold text-white transition active:scale-95"
              >
                <ChevronsDown size={18} /> 공 모으기
              </button>
            )
          ) : game.over ? null : game.round < 3 ? (
            <p className="text-center text-sm text-slate-400">누른 채 방향을 정하고 손을 떼면 발사!</p>
          ) : (
            <BuildStrip perks={perks} max={9} onOpen={() => setBuilding(true)} />
          )}
        </div>

        {live?.pick && (
          <PerkPopup
            key={`${level}-${perks.join()}`}
            cards={live.pick.cards}
            legend={live.pick.legend}
            level={level}
            perks={perks}
            onPick={handlePick}
          />
        )}

        {panel && game.over && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/70 p-5">
            <div className="w-full max-w-xs animate-forge-pop rounded-3xl bg-slate-800 p-6 text-center shadow-2xl ring-1 ring-veil/10">
              <p className={`text-sm font-bold ${record ? "text-amber-500" : "text-slate-400"}`}>{record ? "최고 기록!" : "아깝다!"}</p>
              <p className="mt-1 text-5xl font-black tabular-nums text-strong">
                {game.round}<span className="ml-1 text-xl">라운드</span>
              </p>
              <p className="mt-3 text-sm text-slate-300">
                레벨 <b className="tabular-nums">{game.level}</b>, 보스 <b className="tabular-nums">{game.slain}</b>마리, 벽돌 <b className="tabular-nums">{game.broken.toLocaleString()}</b>개를 깼어요
              </p>
              <div className="mt-3 flex justify-center"><BuildStrip perks={game.perks} /></div>
              <button
                onClick={restart}
                className="mt-5 w-full rounded-2xl bg-blue-600 py-3.5 text-lg font-extrabold text-white transition active:scale-95"
              >
                한 판 더
              </button>
            </div>
          </div>
        )}

        {building && (
          <div className="absolute inset-0 z-20 overflow-y-auto bg-slate-900 p-4">
            <p className="mb-3 text-center text-lg font-black text-strong">내 강화</p>
            <BuildList perks={game.perks} />
            <button onClick={() => setBuilding(false)} className="sticky bottom-0 mt-4 w-full rounded-2xl bg-blue-600 py-3.5 font-bold text-white transition active:scale-95">
              닫기
            </button>
          </div>
        )}

        {asking && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/70 p-5">
            <div className="w-full max-w-xs rounded-3xl bg-slate-800 p-6 text-center shadow-2xl ring-1 ring-veil/10">
              <p className="font-bold text-strong">처음부터 다시 할까요?</p>
              <p className="mt-1 text-sm text-slate-400">지금 {game.round}라운드는 사라져요. 최고 기록은 남아요.</p>
              <div className="mt-5 grid grid-cols-2 gap-2">
                <button onClick={() => setAsking(false)} className="rounded-xl bg-slate-700 py-3 font-bold text-strong">계속하기</button>
                <button onClick={restart} className="rounded-xl bg-rose-600 py-3 font-bold text-white">처음부터</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
