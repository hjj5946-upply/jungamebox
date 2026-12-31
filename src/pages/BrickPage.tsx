import { useEffect, useRef, useState } from "react";
import { ChevronsDown } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import { BrickHud, FocusGauge } from "../components/brick/BrickHud";
import BrickStage, { type BrickStageHandle, type Progress } from "../components/brick/BrickStage";
import { BuildList, BuildStrip, PerkPopup } from "../components/brick/PerkCards";
import { newGame, type Game } from "../components/brick/engine";
import { BRICK_KEY, readBrick, writeBrick } from "../components/brick/save";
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
    // 다른 탭에서 세운 기록을 낮추지 않게 저장된 값도 본다
    const save = { game: next, best: Math.max(best, next.round, readBrick().best) };
    setSave(save);
    writeBrick(save);
  };

  // 다른 탭에서 진행한 내용을 따라간다. 쏘는 중에는 이 탭의 판을 끝까지 한다
  useEffect(() => {
    if (flying) return;
    const follow = (event: StorageEvent) => {
      if (event.key !== BRICK_KEY) return;
      setSave(readBrick());
      setPanel(false);
      setAsking(false);
    };
    window.addEventListener("storage", follow);
    return () => window.removeEventListener("storage", follow);
  }, [flying]);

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
    vibrate(live?.pick?.from === "boss" ? [30, 30, 80] : 20);
    openedAtRef.current = performance.now();
    stageRef.current?.choose(index);
  };

  const { level, xp, perks, focus } = live ?? game;
  const record = game.round > goal;

  return (
    <GameLayout title="벽돌깨기">
      {/* -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
      <div className="relative -m-4 flex h-[calc(100dvh-3rem)] min-h-[26rem] flex-col overflow-hidden">
        <BrickHud
          game={game}
          best={Math.max(best, game.round)}
          level={level}
          xp={xp}
          fresh={record && goal > 0}
          locked={flying || game.over}
          onRestart={() => {
            openedAtRef.current = performance.now();
            setAsking(true);
          }}
        />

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

        <div className="relative z-10 flex h-14 shrink-0 items-center gap-2 px-3">
          {!game.over && <FocusGauge focus={focus} flying={flying} />}
          {/* 자리를 비워 두어 버튼이 나타날 때 게이지 폭이 바뀌지 않는다 */}
          {!game.over && (
            <div className="flex w-32 shrink-0 justify-end">
              {!flying ? <BuildStrip perks={perks} max={3} onOpen={() => setBuilding(true)} /> : recallable && (
                <button
                  onClick={() => {
                    stageRef.current?.recall();
                    setRecallable(false);
                  }}
                  className="flex h-10 items-center gap-1 rounded-2xl bg-blue-600 px-3.5 text-sm font-bold text-white transition active:scale-95"
                >
                  <ChevronsDown size={18} /> 공 모으기
                </button>
              )}
            </div>
          )}
        </div>

        {live?.pick && (
          <PerkPopup
            key={`${level}-${perks.join()}`}
            cards={live.pick.cards}
            from={live.pick.from}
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
              <dl className="mt-4 grid grid-cols-3 gap-2">
                {[["레벨", game.level], ["보스", game.slain], ["벽돌", game.broken]].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-slate-700 py-2">
                    <dt className="text-[0.7rem] font-bold text-slate-400">{label}</dt>
                    <dd className="text-lg font-black tabular-nums text-strong">{value.toLocaleString()}</dd>
                  </div>
                ))}
              </dl>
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
