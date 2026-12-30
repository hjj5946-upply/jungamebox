import { memo, useState } from "react";
import {
  Clock, Hand, Magnet, Moon, MousePointerClick, Percent, Settings, Sparkles, Timer, Flame, type LucideIcon,
} from "lucide-react";
import {
  AWAY_HOURS, awayPercent, buyCost, canEvolve, claim, countForLevel, dexBonus, drawCost, FORMS, formatCoins, formatTime,
  formBonus, giftCandy, giftDays, giftReady, incomeOf, ISLANDS, JELLIES, jellyLevel, lastBonusAt, levelCost,
  machineRate, MACHINES, maxAmount, maxLevels, missionCandy, missionOver, missionReady, MISSIONS, MOVE_NEED,
  nextBonusAt, PITY, RARITIES, RESEARCH, researchCost, STAR_BONUS, starBonus, starsToGain, tapValue,
  type Factory, type ResearchId,
} from "./factory";
import { RARITY_LOOKS } from "./looks";
import { Bar, Card, Money, Press, Sprite } from "./ui";

/* ── 공장 ── */

const AMOUNTS = [1, 10, 100, "max"] as const;
export type Amount = (typeof AMOUNTS)[number];

type MachineProps = {
  factory: Factory;
  /** 지금 적용 중인 배율(황금 시간)까지 넣은 1초 수익 */
  rate: number;
  onBuy: (index: number, amount: number) => void;
  onLevel: (amount: number) => void;
  onReset: () => void;
};

export function MachinePanel({ factory, rate, onBuy, onLevel, onReset }: MachineProps) {
  const [amount, setAmount] = useState<Amount>(1);
  const [asking, setAsking] = useState(false);
  const { coins, counts, level, form } = factory;
  // 가진 기계 다음 것까지 이름을 알려 주고, 그다음 하나는 그림자로만 보인다
  const known = counts.reduce((top, count, i) => (count > 0 ? i + 1 : top), 0);

  const price = (cost: number, size: number, onClick: () => void, label: string) => (
    <Press onClick={onClick} disabled={coins < cost} label={label} className="w-24 shrink-0 px-1.5 py-1.5 text-center max-[359px]:w-20">
      <span className="block text-xs font-semibold">
        {coins >= cost || rate <= 0 ? `+${size}` : `${formatTime((cost - coins) / rate)} 뒤`}
      </span>
      <span className="flex items-center justify-center gap-0.5 text-sm tabular-nums">
        <Sprite name="coin0" className="h-4 w-4" />
        <span className="truncate">{formatCoins(cost)}</span>
      </span>
    </Press>
  );

  const levels = amount === "max" ? Math.max(1, maxLevels(factory)) : amount;
  const nextForm = FORMS[form + 1];
  const formFrom = FORMS[form].level;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between px-1">
        <p className="text-xs font-semibold text-slate-400">한 번에 살 개수</p>
        <div className="flex rounded-full bg-slate-800 p-0.5 text-xs font-bold">
          {AMOUNTS.map((value) => (
            <button
              key={value}
              onClick={() => setAmount(value)}
              aria-pressed={amount === value}
              className={`rounded-full px-3 py-1.5 ${amount === value ? "bg-pink-600 text-white" : "text-slate-400"}`}
            >
              {value === "max" ? "최대" : value}
            </button>
          ))}
        </div>
      </div>

      <Card className="ring-2 ring-pink-500/40">
        <Sprite name={`hero${form}`} className="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <p className="flex gap-1 text-sm font-bold text-strong">
            <span className="truncate">{FORMS[form].name}</span>
            <span className="shrink-0 tabular-nums text-pink-500">Lv.{level}</span>
          </p>
          <p className="mb-1.5 truncate text-xs tabular-nums text-slate-400">
            한 번에 {formatCoins(tapValue(factory))}원{nextForm && (canEvolve(factory) ? " · 진화 가능!" : ` · Lv.${nextForm.level} 진화`)}
          </p>
          <Bar
            value={nextForm ? (level - formFrom) / (nextForm.level - formFrom) : 1}
            className="bg-gradient-to-r from-violet-500 to-pink-500"
          />
        </div>
        {price(levelCost(factory, levels), levels, () => onLevel(levels), "주인공 레벨 올리기")}
      </Card>

      {MACHINES.slice(0, known + 2).map((machine, i) => {
        const count = counts[i];
        if (i > known) {
          return (
            <Card key={machine.name} className="opacity-70">
              <Sprite name={`m${i}`} hidden />
              <p className="flex-1 text-sm font-bold text-slate-400">???</p>
              <Money icon="coin0" className="pr-2 text-sm font-bold text-slate-400">{formatCoins(machine.cost)}</Money>
            </Card>
          );
        }
        const size = amount === "max" ? Math.max(1, maxAmount(factory, i)) : amount;
        const from = lastBonusAt(count);
        const to = nextBonusAt(count);
        return (
          <Card key={machine.name}>
            <Sprite name={`m${i}`} />
            <div className="min-w-0 flex-1">
              <p className="flex gap-1 text-sm font-bold text-strong">
                <span className="truncate">{machine.name}</span>
                {count > 0 && <span className="shrink-0 tabular-nums text-pink-500">Lv.{count}</span>}
              </p>
              <p className="mb-1.5 truncate text-xs tabular-nums text-slate-400">
                초당 {formatCoins(machineRate(factory, i, Math.max(1, count)))}원{count > 0 && ` · Lv.${to} ×2`}
              </p>
              <Bar value={(count - from) / (to - from)} />
            </div>
            {price(buyCost(factory, i, size), size, () => onBuy(i, size), `${machine.name} 사기`)}
          </Card>
        );
      })}

      <div className="flex min-h-10 items-center justify-center gap-4 text-xs text-slate-400">
        {asking ? (
          <>
            <button onClick={() => setAsking(false)} className="py-2 font-bold text-strong">취소</button>
            <span>도감과 연구까지 모두 지울까요?</span>
            <button
              onClick={() => {
                setAsking(false);
                onReset();
              }}
              className="py-2 font-bold text-red-500"
            >
              지우기
            </button>
          </>
        ) : (
          <>
            <span>자동으로 저장돼요</span>
            <button onClick={() => setAsking(true)} className="py-2 underline">처음부터</button>
          </>
        )}
      </div>
    </div>
  );
}

/* ── 연구 ── */

const RESEARCH_LOOKS: Record<ResearchId, [LucideIcon, string]> = {
  tap: [Hand, "from-pink-400 to-rose-600"],
  work: [Settings, "from-sky-400 to-blue-600"],
  crit: [Sparkles, "from-amber-300 to-orange-500"],
  auto: [MousePointerClick, "from-emerald-400 to-teal-600"],
  sale: [Percent, "from-lime-400 to-green-600"],
  feverTime: [Timer, "from-fuchsia-400 to-purple-600"],
  feverPower: [Flame, "from-orange-400 to-red-600"],
  goldRate: [Magnet, "from-red-400 to-rose-600"],
  goldPower: [Clock, "from-yellow-300 to-amber-600"],
  night: [Moon, "from-indigo-400 to-violet-700"],
};

type ResearchProps = { candy: number; research: number[]; onStudy: (index: number) => void };

export const ResearchPanel = memo(function ResearchPanel({ candy, research, onStudy }: ResearchProps) {
  return (
    <div className="space-y-2">
      <p className="px-1 text-xs text-slate-400">사탕으로 연구해요. 공장을 이전해도 사라지지 않아요.</p>
      {RESEARCH.map((item, i) => {
        const [Icon, tone] = RESEARCH_LOOKS[item.id];
        const level = research[i];
        const cost = researchCost(i, level);
        const over = level >= item.max;
        return (
          <Card key={item.id}>
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-inner ${tone}`}>
              <Icon size={24} strokeWidth={2.4} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-strong">
                {item.name} <span className="tabular-nums text-violet-500">Lv.{level}</span>
              </p>
              <p className="truncate text-xs text-slate-400">{item.effect(level)}</p>
              {!over && <p className="truncate text-xs font-semibold text-emerald-500">→ {item.effect(level + 1)}</p>}
            </div>
            <Press tone="violet" disabled={over || candy < cost} onClick={() => onStudy(i)} label={`${item.name} 연구하기`} className="w-20 shrink-0 py-2.5 text-sm">
              {over ? "완료" : <Money icon="candy">{cost.toLocaleString()}</Money>}
            </Press>
          </Card>
        );
      })}
    </div>
  );
});

/* ── 도감 ── */

type DexProps = { candy: number; jellies: number[]; dry: number; form: number; onDraw: (amount: number) => void };

export const DexPanel = memo(function DexPanel({ candy, jellies, dry, form, onDraw }: DexProps) {
  const found = jellies.filter((count) => count > 0).length;
  return (
    <div className="space-y-4">
      <div className="rounded-3xl bg-slate-800 p-4 text-center ring-1 ring-veil/5">
        <div className="flex justify-center -space-x-3">
          {[1, 3, 2].map((i) => <Sprite key={i} name={`capsule${i}`} className={i === 3 ? "z-10 h-24 w-24" : "mt-6 h-16 w-16"} />)}
        </div>
        <div className="mt-3 flex gap-2">
          {[1, 10].map((amount) => (
            <Press
              key={amount}
              tone={amount === 10 ? "violet" : "pink"}
              disabled={candy < drawCost(amount)}
              onClick={() => onDraw(amount)}
              className="flex-1 py-2.5"
            >
              <span className="block text-sm">{amount}개 뽑기</span>
              <Money icon="candy" className="text-sm">{drawCost(amount)}</Money>
            </Press>
          ))}
        </div>
        <p className="mt-3 text-xs text-slate-400">
          {RARITIES.map((rarity) => `${rarity.name} ${rarity.chance}%`).join(" · ")}
        </p>
        <p className="mt-1 text-xs font-semibold text-violet-500">{PITY - dry}개 안에 영웅 이상 확정</p>
      </div>

      <section>
        <h2 className="flex justify-between px-1 text-sm font-bold text-strong">
          <span>젤리 도감 {found}/{JELLIES.length}</span>
          <span className="text-emerald-500">모든 수익 +{Math.round(dexBonus(jellies) * 100).toLocaleString()}%</span>
        </h2>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {JELLIES.map((jelly, i) => {
            const count = jellies[i];
            const level = jellyLevel(count);
            const look = RARITY_LOOKS[jelly.rarity];
            const from = countForLevel(level);
            const to = countForLevel(level + 1);
            return (
              <div key={jelly.name} className={`min-w-0 rounded-2xl p-1.5 text-center ring-1 ${look.ring} ${look.glow}`}>
                <Sprite name={`dex${i}`} hidden={count === 0} className="mx-auto h-14 w-14" />
                <p className="truncate text-xs font-bold text-strong">{count ? jelly.name : "???"}</p>
                <p className={`text-xs font-semibold tabular-nums ${look.text}`}>
                  {count ? `Lv.${level} +${level * RARITIES[jelly.rarity].bonus}%` : RARITIES[jelly.rarity].name}
                </p>
                <Bar value={(count - from) / (to - from)} />
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <h2 className="flex justify-between px-1 text-sm font-bold text-strong">
          <span>진화 앨범 {form + 1}/{FORMS.length}</span>
          <span className="text-emerald-500">모든 수익 ×{formBonus(form).toFixed(1)}</span>
        </h2>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {FORMS.map((item, i) => (
            <div key={item.name} className="min-w-0 rounded-2xl bg-slate-800 p-1.5 text-center ring-1 ring-veil/5">
              <Sprite name={`hero${i}`} hidden={i > form} className="mx-auto h-14 w-14" />
              <p className="truncate text-xs font-bold text-strong">{i > form ? `Lv.${item.level}` : item.name}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
});

/* ── 미션 ── */

type MissionProps = { factory: Factory; onClaim: (next: Factory | null) => void; onGift: () => void };

/** 받을 수 있는 보상을 모두 받는다 */
function claimAll(factory: Factory) {
  let now = factory;
  MISSIONS.forEach((_, i) => {
    for (let next = claim(now, i); next; next = claim(now, i)) now = next;
  });
  return now === factory ? null : now;
}

export function MissionPanel({ factory, onClaim, onGift }: MissionProps) {
  const gift = giftReady(factory);
  const days = gift ? giftDays(factory) : factory.giftStreak;
  const ready = MISSIONS.filter((_, i) => !missionOver(i, factory.claimed[i]) && missionReady(factory, i)).length;
  return (
    <div className="space-y-2">
      <Card className="bg-gradient-to-r from-pink-500/20 to-amber-400/20">
        <Sprite name="capsule3" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-strong">오늘의 선물 <span className="text-pink-500">{days}일째</span></p>
          <p className="text-xs text-slate-400">7일까지 이어서 오면 점점 커져요</p>
        </div>
        <Press tone="amber" disabled={!gift} onClick={onGift} label="오늘의 선물 받기" className="w-20 shrink-0 py-2.5 text-sm">
          {gift ? <Money icon="candy">{giftCandy(days)}</Money> : "내일 또!"}
        </Press>
      </Card>

      {ready > 1 && (
        <Press tone="amber" onClick={() => onClaim(claimAll(factory))} className="w-full py-3 text-sm">
          모두 받기 ({ready})
        </Press>
      )}

      {MISSIONS.map((mission, i) => {
        const step = factory.claimed[i];
        const over = missionOver(i, step);
        const goal = mission.goal(over ? step - 1 : step);
        const value = mission.value(factory);
        const done = !over && missionReady(factory, i);
        return (
          <Card key={i}>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-strong">{mission.text(formatCoins(goal))}</p>
              <p className="mb-1.5 text-xs tabular-nums text-slate-400">
                {over ? "모두 끝냈어요" : `${formatCoins(Math.min(value, goal))} / ${formatCoins(goal)} · ${step + 1}단계`}
              </p>
              <Bar value={value / goal} className={done ? "bg-amber-400" : "bg-emerald-500"} />
            </div>
            <Press
              tone="amber"
              disabled={!done}
              onClick={() => onClaim(claim(factory, i))}
              label="미션 보상 받기"
              className="w-20 shrink-0 py-2.5 text-sm"
            >
              {over ? "완료" : <Money icon="candy">{missionCandy(i, step)}</Money>}
            </Press>
          </Card>
        );
      })}
    </div>
  );
}

/* ── 이전 ── */

export function MovePanel({ factory, onMove }: { factory: Factory; onMove: () => void }) {
  const [asking, setAsking] = useState(false);
  const { stars, moves, run } = factory;
  const gain = starsToGain(factory);
  const next = (moves + 1) % ISLANDS.length;
  const lines = [
    ["1초 수익", `${formatCoins(incomeOf(factory))}원`],
    ["황금 별 보너스", `+${Math.round(starBonus(stars) * 100).toLocaleString()}%`],
    ["비운 동안 수익", `${awayPercent(factory)}% · 최대 ${AWAY_HOURS}시간`],
    ["지금까지 번 돈", `${formatCoins(factory.total)}원`],
  ];
  return (
    <div className="space-y-3">
      <div className="rounded-3xl bg-slate-800 p-4 text-center ring-1 ring-veil/5">
        <p className="text-xs font-semibold text-slate-400">다음 공장은</p>
        <p className="text-lg font-extrabold text-strong">{moves + 2}호점 · {ISLANDS[next]}</p>
        <Sprite name={`island${next}`} className="mx-auto my-3 h-24 w-full" />
        {gain > 0 ? (
          <>
            <p className="flex items-center justify-center gap-1.5 text-2xl font-extrabold tabular-nums text-amber-500">
              <Sprite name="star" className="h-8 w-8" />+{gain.toLocaleString()}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-300">
              모든 수익 +{(gain * STAR_BONUS).toLocaleString()}%가 영원히 붙어요
            </p>
          </>
        ) : (
          <>
            <p className="mb-2 text-sm font-semibold text-slate-300">이 공장에서 {formatCoins(MOVE_NEED)}원을 벌면 이전할 수 있어요</p>
            <Bar value={run / MOVE_NEED} className="bg-amber-400" />
          </>
        )}
        <p className="mt-3 text-xs leading-5 text-slate-400">
          돈, 기계, 주인공 레벨은 두고 떠나요.<br />진화한 모습, 연구, 도감, 사탕은 그대로 가져가요.
        </p>
        {asking && gain > 0 ? (
          <div className="mt-4 flex gap-2">
            <Press tone="gray" onClick={() => setAsking(false)} className="flex-1 py-3">조금 더 할래요</Press>
            <Press
              tone="amber"
              onClick={() => {
                setAsking(false);
                onMove();
              }}
              className="flex-1 py-3"
            >
              이전할게요
            </Press>
          </div>
        ) : (
          <Press tone="amber" disabled={gain < 1} onClick={() => setAsking(true)} className="mt-4 w-full py-3">공장 이전하기</Press>
        )}
      </div>

      <dl className="space-y-2 rounded-2xl bg-slate-800 p-4 text-sm ring-1 ring-veil/5">
        {lines.map(([name, value]) => (
          <div key={name} className="flex justify-between gap-3">
            <dt className="text-slate-400">{name}</dt>
            <dd className="truncate font-bold tabular-nums text-strong">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
