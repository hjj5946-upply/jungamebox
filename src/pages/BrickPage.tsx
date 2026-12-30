import { useEffect, useRef, useState } from "react";
import { Bomb, ChevronsDown, Copy, Crosshair, Eraser, Plus, RotateCcw, Zap, type LucideIcon } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import BrickStage, { type BrickStageHandle } from "../components/brick/BrickStage";
import { choose, newGame, PERKS, readBrick, writeBrick, type Game, type PerkId } from "../components/brick/engine";
import { vibrate } from "../lib/vibrate";

const PERK_LOOKS: Record<PerkId, { Icon: LucideIcon; tone: string }> = {
  balls: { Icon: Plus, tone: "from-emerald-400 to-green-600" },
  crit: { Icon: Crosshair, tone: "from-amber-400 to-orange-600" },
  split: { Icon: Copy, tone: "from-cyan-400 to-blue-600" },
  bomb: { Icon: Bomb, tone: "from-zinc-500 to-zinc-800" },
  bolt: { Icon: Zap, tone: "from-yellow-400 to-amber-600" },
  sweep: { Icon: Eraser, tone: "from-pink-400 to-rose-600" },
};

const RECALL_AFTER_MS = 1500;
const PANEL_DELAY_MS = 1500; // 벽돌이 무너지는 모습을 보여 준 뒤 결과를 띄운다
const PICK_DELAY_MS = 450;
const TAP_GUARD_MS = 400;

export default function BrickPage() {
  const [{ game, best }, setSave] = useState(readBrick);
  // 이번 판을 시작할 때의 최고 기록. 끝났을 때 새 기록인지 비교한다
  const [goal, setGoal] = useState(best);
  const [flying, setFlying] = useState(false);
  const [recallable, setRecallable] = useState(false);
  const [asking, setAsking] = useState(false);
  const [panel, setPanel] = useState(false);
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

  // 능력 고르기와 결과 창은 조금 뒤에 연다
  const waiting = game.over || game.pick !== null;
  useEffect(() => {
    if (!waiting) return;
    if (game.over) vibrate([60, 60, 60, 60, 200]);
    const timer = window.setTimeout(() => {
      openedAtRef.current = performance.now();
      setPanel(true);
    }, game.over ? PANEL_DELAY_MS : PICK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [waiting, game.over]);

  const guarded = () => performance.now() - openedAtRef.current < TAP_GUARD_MS;

  const restart = () => {
    if (guarded()) return;
    setPanel(false);
    setAsking(false);
    setGoal(best);
    commit(newGame());
  };

  const record = game.round > goal;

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
          </p>
          <div className="flex w-24 justify-end">
            <button
              onClick={() => {
                openedAtRef.current = performance.now();
                setAsking(true);
              }}
              disabled={flying || waiting}
              aria-label="처음부터"
              className="rounded-full bg-slate-800 p-2 text-slate-400 transition hover:text-strong disabled:opacity-30"
            >
              <RotateCcw size={18} />
            </button>
          </div>
        </div>

        <BrickStage
          ref={stageRef}
          game={game}
          onShoot={() => setFlying(true)}
          onSettle={(next) => {
            setFlying(false);
            setRecallable(false);
            commit(next);
          }}
        />

        <div className="relative z-10 flex h-12 shrink-0 items-center justify-center px-4 pb-2">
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
          ) : (
            !waiting && <p className="text-center text-sm text-slate-400">누른 채 방향을 정하고 손을 떼면 발사!</p>
          )}
        </div>

        {panel && game.pick && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-slate-900/80 p-5">
            <p className="animate-forge-pop text-2xl font-black text-strong">{game.round}라운드 보상!</p>
            <p className="mb-4 mt-1 text-sm text-slate-400">능력을 하나 고르세요</p>
            <div className="w-full max-w-xs space-y-2.5">
              {game.pick.map((index) => {
                const perk = PERKS[index];
                const { Icon, tone } = PERK_LOOKS[perk.id];
                const level = game.perks[index];
                return (
                  <button
                    key={perk.id}
                    onClick={() => {
                      if (guarded()) return;
                      vibrate([20, 30, 40]);
                      setPanel(false);
                      commit(choose(game, index));
                    }}
                    className="flex w-full items-center gap-3 rounded-2xl bg-slate-800 p-3 text-left shadow-lg ring-1 ring-veil/10 transition active:scale-95"
                  >
                    <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white ${tone}`}>
                      <Icon size={26} strokeWidth={2.4} />
                    </span>
                    <span className="min-w-0">
                      <span className="block font-extrabold text-strong">
                        {perk.name}
                        {perk.max < 99 && <span className="ml-1.5 text-xs text-pink-500">Lv.{level + 1}</span>}
                      </span>
                      <span className="block text-sm text-slate-400">{perk.effect(level + 1)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {panel && game.over && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/70 p-5">
            <div className="w-full max-w-xs animate-forge-pop rounded-3xl bg-slate-800 p-6 text-center shadow-2xl ring-1 ring-veil/10">
              <p className={`text-sm font-bold ${record ? "text-amber-500" : "text-slate-400"}`}>{record ? "최고 기록!" : "아깝다!"}</p>
              <p className="mt-1 text-5xl font-black tabular-nums text-strong">
                {game.round}<span className="ml-1 text-xl">라운드</span>
              </p>
              <p className="mt-3 text-sm text-slate-300">
                벽돌 <b className="tabular-nums">{game.broken.toLocaleString()}</b>개를 깨고 공 <b className="tabular-nums">{game.balls}</b>개를 모았어요
              </p>
              <button
                onClick={restart}
                className="mt-5 w-full rounded-2xl bg-blue-600 py-3.5 text-lg font-extrabold text-white transition active:scale-95"
              >
                한 판 더
              </button>
            </div>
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
