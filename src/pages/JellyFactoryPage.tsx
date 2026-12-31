import { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Factory as FactoryIcon, FlaskConical, Gift, Rocket } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import DrawResult from "../components/factory/DrawResult";
import FactoryStage, { type FactoryStageHandle } from "../components/factory/FactoryStage";
import { DexPanel, MachinePanel, MissionPanel, MovePanel, ResearchPanel } from "../components/factory/panels";
import { Money, Press, Sprite } from "../components/factory/ui";
import {
  advance, AWAY_HOURS, AWAY_MS, awayPercent, buyMachine, canEvolve, countUp, CRIT, draw, drawCost, earn, evolve, evolveCandy, FACTORY_KEY,
  FEVER_STEP, feverMs, feverPower, FORMS, formatCoins, formatLong, formatTime, giftReady, GOLDEN_MS, goldenPace, goldenPower,
  incomeOf, ISLANDS, lastBonusAt, levelUp, MACHINES, missionOver, missionReady, MISSIONS, move, newFactory,
  readFactory, researchOf, starsToGain, study, takeGift, tapValue, writeFactory, type Factory,
} from "../components/factory/factory";
import { vibrate } from "../lib/vibrate";

const TICK_MS = 100;
const SAVE_MS = 3000;
const GAP_MS = 2000; // 이보다 길게 멈췄으면 황금 시간을 적용하지 않는다
const IDLE_MS = 700; // 손을 놓고 이만큼 지나면 피버 게이지가 줄어든다
const EVOLVE_MS = 4500; // 진화 연출과 새 이름을 보여 주는 시간
const GOLDEN_CANDY = 3;

const TABS = [
  { id: "machine", name: "공장", Icon: FactoryIcon },
  { id: "research", name: "연구", Icon: FlaskConical },
  { id: "dex", name: "도감", Icon: BookOpen },
  { id: "mission", name: "미션", Icon: Gift },
  { id: "move", name: "이전", Icon: Rocket },
] as const;
type TabId = (typeof TABS)[number]["id"];

/** 100억 전까지는 자릿수를 모두, 그 뒤로는 짧게. 돈보다 좁은 자리에 쓴다 */
const shorten = (value: number) => (value < 1e10 ? formatLong(value) : formatCoins(value));

export default function JellyFactoryPage() {
  const [factory, setFactory] = useState<Factory>(() => readFactory() ?? newFactory());
  const [tab, setTab] = useState<TabId>("machine");
  const [away, setAway] = useState<{ ms: number; coins: number } | null>(null);
  const [evolving, setEvolving] = useState(false);
  const [drawn, setDrawn] = useState<{ id: number; got: number[]; fresh: ReadonlySet<number> } | null>(null);
  // 남은 시간(ms)과 게이지(0~1)
  const [mode, setMode] = useState({ fever: 0, golden: 0, gauge: 0 });
  // 타이머와 연타가 언제나 최신 값을 읽도록 원본은 ref 에 둔다
  const factoryRef = useRef(factory);
  const feverUntilRef = useRef(0);
  const goldenUntilRef = useRef(0);
  const gaugeRef = useRef(0);
  const tappedAtRef = useRef(0);
  const stageRef = useRef<FactoryStageHandle>(null);

  const update = useCallback((next: Factory) => {
    factoryRef.current = next;
    setFactory(next);
  }, []);

  useEffect(() => {
    let savedAt = performance.now();
    let last = performance.now();
    const save = () => {
      savedAt = performance.now();
      writeFactory(factoryRef.current);
    };

    const step = () => {
      if (document.hidden) return; // 가려진 동안의 수익은 돌아왔을 때 한꺼번에 계산한다
      const now = performance.now();
      const dt = Math.min(1000, now - last);
      last = now;
      const before = factoryRef.current;
      const gap = Date.now() - before.at;
      const boost = now < goldenUntilRef.current && gap < GAP_MS ? goldenPower(before) : 1;
      let next = advance(before, Date.now(), boost);
      const auto = researchOf(before, "auto");
      if (auto > 0) next = earn(next, (tapValue(before) * auto * boost * dt) / 1000);
      update(next);
      if (gap >= AWAY_MS && next.coins > before.coins) {
        setAway({ ms: gap, coins: next.coins - before.coins });
        save();
      }

      const fever = Math.max(0, feverUntilRef.current - now);
      if (fever > 0) gaugeRef.current = 0;
      else if (now - tappedAtRef.current > IDLE_MS) gaugeRef.current = Math.max(0, gaugeRef.current - dt * 0.0002);
      setMode({ fever, golden: Math.max(0, goldenUntilRef.current - now), gauge: gaugeRef.current });
      // 창 두 개를 나란히 띄웠을 때 쓰지 않는 창이 진행을 덮지 않게 한다
      if (now - savedAt > SAVE_MS && document.hasFocus()) save();
    };

    const onVisible = () => {
      if (document.hidden) {
        save();
        return;
      }
      // 그사이 다른 탭에서 더 진행했으면 그쪽을 따른다
      const saved = readFactory();
      if (saved && saved.at > factoryRef.current.at) update(saved);
      step();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== FACTORY_KEY) return;
      const saved = readFactory();
      if (saved) update(saved);
    };

    step();
    const timer = window.setInterval(step, TICK_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("storage", onStorage);
    window.addEventListener("blur", save);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("blur", save);
      if (!document.hidden) save();
    };
  }, [update]);

  useEffect(() => {
    if (!evolving) return;
    const timer = window.setTimeout(() => setEvolving(false), EVOLVE_MS);
    return () => window.clearTimeout(timer);
  }, [evolving]);

  const handleTap = () => {
    const now = performance.now();
    const before = factoryRef.current;
    const fever = now < feverUntilRef.current;
    const crit = Math.random() * 100 < researchOf(before, "crit");
    const coins = tapValue(before) * (fever ? feverPower(before) : 1) *
      (now < goldenUntilRef.current ? goldenPower(before) : 1) * (crit ? CRIT : 1);
    let next = countUp(earn(before, coins), "tap");
    tappedAtRef.current = now;
    vibrate(crit ? [20, 20, 50] : fever ? 14 : 8);
    if (!fever) {
      gaugeRef.current += FEVER_STEP;
      if (gaugeRef.current >= 1) {
        gaugeRef.current = 0;
        feverUntilRef.current = now + feverMs(before);
        next = countUp(next, "fever");
        stageRef.current?.announce("피버 타임!");
        vibrate([30, 40, 30, 40, 80]);
      }
    }
    update(next);
    return { text: `+${shorten(coins)}`, crit };
  };

  /** 산 것은 바로 저장한다. 살 수 없으면(next 가 null) 아무 일도 없다 */
  const commit = useCallback((next: Factory | null) => {
    if (!next) return false;
    update(next);
    writeFactory(next);
    vibrate(20);
    return true;
  }, [update]);

  const handleGolden = () => {
    const before = countUp(factoryRef.current, "gold");
    const rich = { ...before, candy: before.candy + GOLDEN_CANDY };
    // 넷 중 하나는 10분치 수익을 한꺼번에 준다
    if (Math.random() < 0.25) {
      const coins = Math.max(incomeOf(before) * 600, tapValue(before) * 50);
      commit(earn(rich, coins));
      stageRef.current?.shower();
      return `돈벼락 +${formatLong(coins)}`;
    }
    goldenUntilRef.current = performance.now() + GOLDEN_MS;
    commit(rich);
    return `황금 시간 ×${goldenPower(before)}!`;
  };

  const handleBuy = (index: number, amount: number) => {
    const before = factoryRef.current.counts[index];
    if (!commit(buyMachine(factoryRef.current, index, amount))) return;
    stageRef.current?.bought(index);
    if (lastBonusAt(before + amount) > lastBonusAt(before)) stageRef.current?.announce(`${MACHINES[index].name} ×2!`);
  };

  const handleEvolve = () => {
    if (evolving || !commit(evolve(factoryRef.current))) return;
    setEvolving(true);
    stageRef.current?.evolve();
  };

  const handleDraw = useCallback((amount: number) => {
    const before = factoryRef.current;
    const result = draw(before, amount);
    if (!result) return;
    commit(result.factory);
    setDrawn({
      id: performance.now(),
      got: result.got,
      fresh: new Set(result.got.filter((index) => before.jellies[index] === 0)),
    });
  }, [commit]);

  const handleStudy = useCallback((index: number) => {
    commit(study(factoryRef.current, index));
  }, [commit]);

  const startOver = (next: Factory | null) => {
    if (!commit(next)) return false;
    feverUntilRef.current = goldenUntilRef.current = gaugeRef.current = 0;
    setEvolving(false);
    setTab("machine");
    return true;
  };

  const handleMove = () => {
    if (!startOver(move(factoryRef.current))) return;
    stageRef.current?.shower();
    stageRef.current?.announce(`${factoryRef.current.moves + 1}호점 개업!`);
  };

  const { coins, form, candy, stars, moves } = factory;
  const fever = mode.fever > 0;
  const golden = mode.golden > 0;
  const rate = incomeOf(factory) * (golden ? goldenPower(factory) : 1);
  const badges: Record<TabId, boolean> = {
    machine: canEvolve(factory),
    research: false,
    dex: candy >= drawCost(10),
    mission: giftReady(factory) || MISSIONS.some((_, i) => !missionOver(i, factory.claimed[i]) && missionReady(factory, i)),
    move: starsToGain(factory) >= Math.max(5, stars * 0.5),
  };

  return (
    <GameLayout title="젤리키우기">
      {/* 4rem = 상단바(3rem) + 위 여백(1rem). 무대와 탭은 고정하고 목록만 스크롤한다 */}
      <div className="relative -mb-4 flex h-[calc(100dvh-4rem)] min-h-[29rem] flex-col">
        <p className="relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap text-[clamp(1.6rem,8.4vw,2.2rem)] font-extrabold leading-tight tabular-nums text-strong">
          <Sprite name="coin0" className="h-8 w-8" />
          {formatLong(coins)}
        </p>
        <div className="relative z-10 flex items-center justify-between gap-2 text-xs font-bold">
          <p className={`min-w-0 truncate tabular-nums ${golden ? "text-amber-500" : "text-slate-400"}`}>
            1초에 {shorten(rate)}원{golden && ` · ×${goldenPower(factory)} ${Math.ceil(mode.golden / 1000)}초`}
          </p>
          <div className="flex shrink-0 gap-1.5 text-strong">
            {stars > 0 && (
              <Money icon="star" className="rounded-full bg-slate-800 px-2 py-1 ring-1 ring-veil/5">{formatCoins(stars)}</Money>
            )}
            <Money icon="candy" className="rounded-full bg-slate-800 px-2 py-1 ring-1 ring-veil/5">{formatCoins(candy)}</Money>
          </div>
        </div>

        <div className="relative -mx-4 h-[41%] min-h-[12rem] shrink-0">
          <FactoryStage
            ref={stageRef}
            counts={factory.counts}
            form={form}
            island={moves % ISLANDS.length}
            fever={fever}
            golden={golden}
            pace={goldenPace(factory)}
            onTap={handleTap}
            onGolden={handleGolden}
          />
          {/* 진화 자리. 알림은 누르기를 막지 않는다 */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center">
            {evolving ? (
              // 새 모습이 드러나는 순간에 맞춰 이름을 보여 준다
              <p key={form} className="flex animate-evolve-name items-center gap-2 rounded-full bg-pink-600 px-4 py-2 text-sm font-bold text-white shadow-lg">
                {FORMS[form].name}로 진화! <Money icon="candy">+{evolveCandy(form - 1)}</Money>
              </p>
            ) : canEvolve(factory) && (
              <button
                onClick={handleEvolve}
                className="pointer-events-auto animate-bounce rounded-full border-b-4 border-violet-800 bg-gradient-to-r from-pink-500 to-violet-600 px-6 py-2 font-bold text-white shadow-lg active:scale-95"
              >
                ✨ 진화하기
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 pb-2 pt-1">
          <span className={`shrink-0 text-xs font-bold tabular-nums ${fever ? "text-pink-500" : "text-slate-400"}`}>
            {fever ? `피버 ×${feverPower(factory)}` : "피버"}
          </span>
          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-950">
            <div
              className="h-full origin-left rounded-full bg-gradient-to-r from-pink-500 to-amber-400"
              style={{ transform: `scaleX(${fever ? mode.fever / feverMs(factory) : mode.gauge})` }}
            />
          </div>
        </div>

        <div key={tab} className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-3 pt-0.5">
          {tab === "machine" && (
            <MachinePanel
              factory={factory}
              rate={rate}
              onBuy={handleBuy}
              onLevel={(amount) => commit(levelUp(factoryRef.current, amount))}
              onReset={() => startOver(newFactory())}
            />
          )}
          {tab === "research" && <ResearchPanel candy={candy} research={factory.research} onStudy={handleStudy} />}
          {tab === "dex" && <DexPanel candy={candy} jellies={factory.jellies} dry={factory.dry} form={form} onDraw={handleDraw} />}
          {tab === "mission" && (
            <MissionPanel factory={factory} onClaim={commit} onGift={() => commit(takeGift(factoryRef.current))} />
          )}
          {tab === "move" && <MovePanel factory={factory} onMove={handleMove} />}
        </div>

        <nav className="-mx-4 grid shrink-0 grid-cols-5 border-t border-slate-700 bg-slate-800 pb-[env(safe-area-inset-bottom)]">
          {TABS.map(({ id, name, Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              aria-current={tab === id ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-xs font-bold ${tab === id ? "text-pink-500" : "text-slate-400"}`}
            >
              <Icon size={22} strokeWidth={tab === id ? 2.6 : 2} />
              {name}
              {badges[id] && <span className="absolute right-[calc(50%-1.1rem)] top-1.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-slate-800" />}
            </button>
          ))}
        </nav>

        {drawn && (
          <DrawResult
            key={drawn.id}
            got={drawn.got}
            fresh={drawn.fresh}
            onAgain={candy >= drawCost(drawn.got.length) ? () => handleDraw(drawn.got.length) : null}
            onClose={() => setDrawn(null)}
          />
        )}

        {away && (
          <div className="absolute -inset-x-4 -top-4 bottom-0 z-40 flex items-center justify-center bg-slate-950/70 p-4">
            <div className="w-full max-w-xs animate-forge-pop rounded-3xl bg-slate-800 p-6 text-center shadow-2xl ring-1 ring-veil/10">
              <Sprite name={`hero${form}`} className="mx-auto -mt-16 h-28 w-28" />
              <p className="mt-2 text-sm text-slate-300">{formatTime(away.ms / 1000)} 동안 젤리들이 벌었어요!</p>
              <p className="mt-2 text-2xl font-extrabold tabular-nums text-amber-500">+{formatLong(away.coins)}원</p>
              <p className="mt-2 text-xs text-slate-400">
                {away.ms >= AWAY_HOURS * 3_600_000
                  ? `창고가 가득 차서 ${AWAY_HOURS}시간치만 모았어요`
                  : `비운 동안에는 수익의 ${awayPercent(factory)}%씩, ${AWAY_HOURS}시간까지 모아요`}
              </p>
              <Press
                onClick={() => {
                  setAway(null);
                  stageRef.current?.shower();
                }}
                className="mt-5 w-full py-3.5"
              >
                받기
              </Press>
            </div>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
