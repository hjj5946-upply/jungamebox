import { useEffect, useRef, useState } from "react";
import { RotateCcw, Sparkle, Trophy } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import PlanetStage from "../components/planet/PlanetStage";
import { nameOf } from "../components/planet/draw";
import { COMET, COMET_MAX, createEngine, GAUGE_MAX, HOLE, type PlanetEngine } from "../components/planet/engine";
import { PLANET_IMAGES } from "../components/planet/looks";
import { readPlanet, writePlanet } from "../components/planet/save";
import { vibrate } from "../lib/vibrate";

const PANEL_DELAY_MS = 1900; // 흩어지는 모습을 보여 준 뒤 결과를 띄운다
const TAP_GUARD_MS = 350;

/** 작은 천체 그림. 블랙홀은 그림이 없어 색으로 그린다 */
const Icon = ({ tier, className }: { tier: number; className: string }) =>
  tier === HOLE ? <span className={`block rounded-full bg-black ring-2 ring-inset ring-purple-500 ${className}`} />
  : tier === COMET ? <Sparkle className={`fill-cyan-400 text-cyan-600 ${className}`} />
  : <img src={PLANET_IMAGES[tier]} alt="" draggable={false} className={`block ${className}`} />;

const viewOf = (engine: PlanetEngine) => ({
  score: engine.score, next: engine.next, gauge: engine.gauge, comets: engine.comets, holding: engine.current === COMET,
  top: engine.top, holes: engine.holes, showerIn: engine.showerIn, over: engine.over, started: engine.shots > 0,
});

export default function PlanetPage() {
  const [save, setSave] = useState(readPlanet);
  const [engine, setEngine] = useState(() => createEngine(save.run));
  const [view, setView] = useState(() => viewOf(engine));
  // 이번 판을 시작할 때의 최고 기록
  const [goal, setGoal] = useState(save.best);
  const [panel, setPanel] = useState(false);
  const [asking, setAsking] = useState(false);
  const openedAtRef = useRef(0);

  const { score, over } = view;
  const best = Math.max(save.best, score);
  const found = Math.max(save.found, view.top);
  const record = score > goal;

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
    const next = createEngine(null);
    const saved = writePlanet(null, score, view.top);
    setSave(saved);
    setGoal(saved.best);
    setPanel(false);
    setAsking(false);
    setEngine(next);
    setView(viewOf(next));
  };

  return (
    <GameLayout title="행성 합치기">
      {/* -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
      <div className="relative -m-4 flex h-[calc(100dvh-3rem)] min-h-[27rem] flex-col overflow-hidden">
        <div className="flex items-center gap-2 px-4 pt-3">
          <div className="flex w-20 flex-col items-center rounded-2xl bg-slate-800 py-1.5 ring-1 ring-veil/10">
            <span className="text-[0.65rem] font-bold text-slate-400">다음</span>
            <span className="flex h-8 items-center"><Icon tier={view.next} className={["h-4 w-4", "h-5 w-5", "h-6 w-6", "h-7 w-7", "h-8 w-8"][view.next] ?? "h-8 w-8"} /></span>
          </div>
          <div className="min-w-0 flex-1 text-center">
            <p className={`truncate text-4xl font-black leading-none tabular-nums ${record && goal > 0 ? "text-amber-500" : "text-strong"}`}>{score.toLocaleString()}</p>
            <p className="mt-1 flex items-center justify-center gap-1 text-xs font-bold tabular-nums text-slate-400">
              <Trophy size={13} className="text-amber-500" aria-label="최고 점수" /> {best.toLocaleString()}
            </p>
          </div>
          <div className="flex w-20 justify-end">
            <button
              onClick={() => {
                openedAtRef.current = performance.now();
                setAsking(true);
              }}
              disabled={over || !view.started}
              aria-label="처음부터"
              className="rounded-full bg-slate-800 p-2.5 text-slate-400 transition hover:text-strong disabled:opacity-30"
            >
              <RotateCcw size={18} />
            </button>
          </div>
        </div>

        <PlanetStage
          engine={engine}
          onChange={() => setView(viewOf(engine))}
          onSave={() => setSave(writePlanet(engine.snapshot(), engine.score, engine.top))}
          onOver={() => setSave(writePlanet(null, engine.score, engine.top))}
        />

        <div className="px-3 pb-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => {
                if (!engine.useComet()) return;
                vibrate(25);
                setView(viewOf(engine));
              }}
              disabled={view.comets === 0 || view.holding || over}
              className="relative flex h-12 min-w-0 flex-1 items-center gap-2 overflow-hidden rounded-2xl bg-slate-800 px-3 text-left ring-1 ring-veil/10 transition enabled:ring-2 enabled:ring-cyan-500 enabled:active:scale-95"
            >
              <span
                className="absolute bottom-0 left-0 h-1.5 bg-cyan-500 transition-[width] duration-300"
                style={{ width: `${view.comets >= COMET_MAX ? 100 : (view.gauge / GAUGE_MAX) * 100}%` }}
              />
              <Icon tier={COMET} className="relative h-6 w-6 shrink-0" />
              <span className="relative min-w-0 leading-tight">
                <span className="block text-sm font-extrabold text-strong">혜성 ×{view.comets}</span>
                <span className="block truncate text-[0.7rem] font-bold text-slate-300">{view.holding ? "맞힐 천체를 고르세요" : "닿은 천체를 한 단계 키워요"}</span>
              </span>
            </button>
            <p className="w-20 shrink-0 text-center text-[0.7rem] font-bold leading-tight text-slate-400">
              유성우까지
              <span className={`block text-lg font-black tabular-nums ${view.showerIn <= 3 ? "text-orange-500" : "text-strong"}`}>{view.showerIn}</span>
            </p>
          </div>

          {/* 합쳐지는 순서. 아직 못 만든 것은 물음표로 둔다 */}
          <ol className="mt-2.5 flex items-center justify-between" aria-label={`지금까지 만든 가장 큰 천체: ${nameOf(found)}`}>
            {Array.from({ length: HOLE + 1 }, (_, tier) => (
              <li key={tier} title={tier <= found ? nameOf(tier) : "?"} className={`relative ${tier === view.top ? "scale-125" : ""}`}>
                {tier <= found ? <Icon tier={tier} className="h-6 w-6" />
                  : <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-700 text-[0.7rem] font-black text-slate-400">?</span>}
              </li>
            ))}
          </ol>
        </div>

        {panel && over && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/70 p-5">
            <div className="w-full max-w-xs animate-forge-pop rounded-3xl bg-slate-800 p-6 text-center shadow-2xl ring-1 ring-veil/10">
              <p className={`text-sm font-bold ${record ? "text-amber-500" : "text-slate-400"}`}>{record ? "최고 기록!" : `최고 ${best.toLocaleString()}점`}</p>
              <p className="mt-1 text-4xl font-black tabular-nums text-strong">{score.toLocaleString()}</p>
              <div className="mt-4 flex items-center justify-center gap-3 rounded-2xl bg-slate-700 p-3">
                <Icon tier={view.top} className="h-14 w-14" />
                <p className="text-left text-sm font-bold text-slate-300">
                  가장 큰 천체
                  <span className="block text-xl font-black text-strong">{nameOf(view.top)}{view.holes > 1 && ` ×${view.holes}`}</span>
                </p>
              </div>
              {view.top < HOLE && <p className="mt-3 text-sm text-slate-400">다음은 {view.top + 1 <= found ? nameOf(view.top + 1) : "???"}!</p>}
              <button onClick={restart} className="mt-4 w-full rounded-2xl bg-blue-600 py-3.5 text-lg font-extrabold text-white transition active:scale-95">
                한 판 더
              </button>
            </div>
          </div>
        )}

        {asking && !over && (
          <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-900/70 p-5">
            <div className="w-full max-w-xs rounded-3xl bg-slate-800 p-6 text-center shadow-2xl ring-1 ring-veil/10">
              <p className="font-bold text-strong">처음부터 다시 할까요?</p>
              <p className="mt-1 text-sm text-slate-400">지금 우주는 사라져요. 최고 기록은 남아요.</p>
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
