import { RotateCcw, Skull, Trophy } from "lucide-react";
import { BOSS_EVERY, xpFor, type Game } from "./engine";
import { ZONES } from "./field";
import { ZONE_LOOKS } from "./looks";

/** 라운드, 보스까지 가는 길, 레벨 */
export function BrickHud({ game, best, level, xp, fresh, locked, onRestart }: {
  game: Game; best: number; level: number; xp: number;
  /** 최고 기록을 넘어서는 중 */
  fresh: boolean; locked: boolean; onRestart: () => void;
}) {
  const step = ((game.round - 1) % BOSS_EVERY) + 1;
  const { glow } = ZONE_LOOKS[game.zone];
  return (
    <div className="px-4 pb-1 pt-2">
      <div className="flex items-center gap-3">
        <span
          key={game.round}
          className={`shrink-0 animate-forge-pop text-4xl font-black leading-none tabular-nums ${fresh ? "text-amber-500" : "text-strong"}`}
        >
          {game.round}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block text-[0.7rem] font-bold text-slate-400">라운드</span>
          <span className="flex items-center gap-1.5 text-sm font-extrabold text-strong">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: glow }} />
            <span className="truncate">{ZONES[game.zone].name}</span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-sm font-extrabold tabular-nums text-strong">
          <Trophy size={15} className="text-amber-500" aria-label="최고 라운드" /> {best}
        </span>
        <button
          onClick={onRestart}
          disabled={locked}
          aria-label="처음부터"
          className="shrink-0 rounded-full bg-slate-800 p-2 text-slate-400 transition hover:text-strong disabled:opacity-30"
        >
          <RotateCcw size={17} />
        </button>
      </div>

      <div className="mt-1.5 flex items-center gap-1" aria-label={game.boss ? "보스전" : `보스까지 ${BOSS_EVERY - step}라운드`}>
        {Array.from({ length: BOSS_EVERY - 1 }, (_, i) => (
          <span
            key={i}
            className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${i < step ? "" : "bg-slate-700"}`}
            style={i < step ? { backgroundColor: glow } : undefined}
          />
        ))}
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
          game.boss ? "animate-pulse bg-rose-600 text-white" : step >= BOSS_EVERY - 2 ? "bg-rose-600 text-white" : "bg-slate-700 text-slate-400"
        }`}>
          <Skull size={14} strokeWidth={2.6} />
        </span>
      </div>

      <div className="mt-0.5 flex items-center gap-2">
        <span key={level} className="shrink-0 animate-forge-pop text-xs font-black tabular-nums text-pink-500">Lv.{level}</span>
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-700">
          <span className="block h-full rounded-full bg-pink-500 transition-[width] duration-200" style={{ width: `${Math.min(100, (xp / xpFor(level)) * 100)}%` }} />
        </span>
      </div>
    </div>
  );
}
