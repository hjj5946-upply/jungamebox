import { EVOLUTIONS, FAMILIES, indexOfPerk, familyCount, MASTER_AT, PERKS, RARITY_NAMES, SET_AT, type Family } from "./perks";
import type { PickFrom } from "./engine";
import { FAMILY_TONES, PERK_ICONS } from "./looks";

const FRAMES = {
  common: "ring-1 ring-veil/15",
  rare: "ring-2 ring-sky-500",
  legend: "ring-2 ring-amber-400 shadow-lg shadow-amber-500/40",
  evolve: "ring-4 ring-fuchsia-500 shadow-lg shadow-fuchsia-500/50",
} as const;
const TAGS = { common: "text-slate-400", rare: "text-sky-500", legend: "text-amber-500", evolve: "text-fuchsia-500" } as const;

const Badge = ({ index }: { index: number }) => {
  const { id, family } = PERKS[index];
  const Icon = PERK_ICONS[id];
  return (
    <span className={`flex shrink-0 items-center justify-center bg-gradient-to-br text-white ${FAMILY_TONES[family]} h-7 w-7 rounded-lg`}>
      <Icon size={16} strokeWidth={2.5} />
    </span>
  );
};

/** 이 길을 얼마나 걸었는지. 3번째와 6번째 칸에서 효과가 켜진다 */
const Path = ({ count, next }: { count: number; next?: boolean }) => (
  <span className="flex gap-0.5">
    {Array.from({ length: MASTER_AT }, (_, i) => (
      <span
        key={i}
        className={`h-1.5 rounded-full ${i + 1 === SET_AT || i + 1 === MASTER_AT ? "w-4" : "w-2"} ${
          i < count ? "bg-pink-500" : next && i === count ? "animate-pulse bg-pink-400" : "bg-slate-600"
        }`}
      />
    ))}
  </span>
);

const TITLES: Record<PickFrom, { title: string; hint: string; tone: string }> = {
  level: { title: "레벨 업!", hint: "어느 길로 갈까요?", tone: "text-strong" },
  chest: { title: "보물 상자!", hint: "강화 하나를 덤으로 골라요", tone: "text-amber-500" },
  boss: { title: "보스 보상!", hint: "전설 강화를 하나 고르세요", tone: "text-amber-500" },
};

/** 레벨이 오르거나, 보물 상자를 깨거나, 보스를 잡으면 뜨는 창 */
export function PerkPopup({ cards, from, level, perks, onPick }: {
  cards: number[]; from: PickFrom; level: number; perks: number[]; onPick: (index: number) => void;
}) {
  const { title, hint, tone } = TITLES[from];
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center overflow-y-auto bg-slate-900/95 px-4 py-3">
      {/* my-auto: justify-center 로 가운데 두면 낮은 화면에서 위쪽이 잘려 스크롤로도 볼 수 없다 */}
      <div className="my-auto w-full max-w-xs">
        <p className={`animate-forge-pop text-center text-4xl font-black ${tone}`}>{title}</p>
        <p className="mb-3 text-center text-sm font-bold text-slate-400">{from === "level" && `Lv.${level} · `}{hint}</p>
        <div className="space-y-2">
          {cards.map((index, order) => {
            const perk = PERKS[index];
            const count = familyCount(perks, perk.family);
            const family = FAMILIES[perk.family];
            // 이 강화가 재료인 진화. 아직 못 얻었을 때만 알려 준다
            const evolution = EVOLUTIONS.find(({ id, needs }) => !perks[indexOfPerk[id]] && needs.some(([need, lv]) => need === perk.id && perks[index] < lv));
            const Icon = PERK_ICONS[perk.id];
            const goal = count < SET_AT ? SET_AT : MASTER_AT;
            const reached = count + 1 === SET_AT || count + 1 === MASTER_AT;
            return (
              <button
                key={perk.id}
                onClick={() => onPick(index)}
                style={{ animationDelay: `${order * 70}ms`, animationFillMode: "backwards" }}
                className={`flex w-full animate-forge-pop overflow-hidden rounded-2xl bg-slate-800 text-left transition active:scale-95 ${FRAMES[perk.rarity]}`}
              >
                <span className={`flex w-16 shrink-0 flex-col items-center justify-center gap-1 bg-gradient-to-br text-white ${FAMILY_TONES[perk.family]}`}>
                  <Icon size={30} strokeWidth={2.4} />
                  <span className="text-[0.7rem] font-extrabold">{family.name}</span>
                </span>
                <span className="min-w-0 flex-1 p-3">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-extrabold text-strong">
                      {perk.name}{perks[index] > 0 && <span className="text-pink-500"> {perks[index] + 1}</span>}
                    </span>
                    <span className={`shrink-0 text-xs font-bold ${TAGS[perk.rarity]}`}>{RARITY_NAMES[perk.rarity]}</span>
                  </span>
                  <span className="block break-keep text-[0.8rem] leading-snug text-slate-300">{perk.effect(perks[index] + 1)}</span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-[0.7rem] font-bold text-slate-400">
                    <Path count={count} next />
                  </span>
                  {evolution && (
                    <span className="mt-1 block break-keep text-[0.7rem] font-bold leading-snug text-fuchsia-500">
                      진화 재료: {PERKS[indexOfPerk[evolution.id]].name} ({evolution.needs.map(([need, lv]) => `${PERKS[indexOfPerk[need]].name} ${Math.min(lv, perks[indexOfPerk[need]] + (need === perk.id ? 1 : 0))}/${lv}`).join(", ")})
                    </span>
                  )}
                  {count < MASTER_AT && (
                    <span className={`mt-0.5 block break-keep text-[0.7rem] leading-snug ${reached ? "font-bold text-pink-500" : "text-slate-400"}`}>
                      {reached ? "지금 켜짐: " : `${goal}단계: `}{goal === SET_AT ? family.bonus : family.master}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex justify-center"><BuildStrip perks={perks} /></div>
      </div>
    </div>
  );
}

/** 지금까지 모은 강화를 작은 그림으로. 누르면 자세히 */
export function BuildStrip({ perks, onOpen, max = 18 }: { perks: number[]; onOpen?: () => void; max?: number }) {
  const owned = perks.map((lv, index) => ({ lv, index })).filter(({ lv }) => lv > 0);
  if (!owned.length) return null;
  return (
    <button onClick={onOpen} disabled={!onOpen} aria-label="내 강화 보기" className="flex max-w-full flex-wrap justify-center gap-1">
      {owned.length > max && <span className="self-center pr-0.5 text-xs font-bold tabular-nums text-slate-400">+{owned.length - max}</span>}
      {owned.slice(-max).map(({ lv, index }) => (
        <span key={index} className="relative">
          <Badge index={index} />
          {lv > 1 && (
            <span className="absolute -bottom-1 -right-1 rounded-full bg-slate-900 px-1 text-[0.6rem] font-black tabular-nums text-strong ring-1 ring-veil/20">{lv}</span>
          )}
        </span>
      ))}
    </button>
  );
}

/** 진화까지 얼마나 모았는지 */
function EvolutionList({ perks }: { perks: number[] }) {
  return (
    <section className="rounded-2xl bg-slate-800 p-3 text-left ring-1 ring-veil/10">
      <p className="text-sm font-extrabold text-strong">진화</p>
      <ul className="mt-2 space-y-2">
        {EVOLUTIONS.map(({ id, needs }) => {
          const index = indexOfPerk[id];
          const done = perks[index] > 0;
          return (
            <li key={id} className="flex items-center gap-2">
              <span className={done ? "" : "opacity-40 grayscale"}><Badge index={index} /></span>
              <span className="min-w-0 text-xs text-slate-400">
                <span className={`block text-sm font-bold ${done ? "text-fuchsia-500" : "text-strong"}`}>{PERKS[index].name}</span>
                {done ? PERKS[index].effect(1) : needs.map(([need, lv]) => `${PERKS[indexOfPerk[need]].name} ${Math.min(lv, perks[indexOfPerk[need]])}/${lv}`).join(", ")}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** 강화 자세히 보기 */
export function BuildList({ perks }: { perks: number[] }) {
  const families = (Object.keys(FAMILIES) as Family[]).filter((family) => familyCount(perks, family) > 0);
  return (
    <div className="space-y-3 text-left">
      <EvolutionList perks={perks} />
      {families.map((family) => {
        const count = familyCount(perks, family);
        return (
          <section key={family} className="rounded-2xl bg-slate-800 p-3 ring-1 ring-veil/10">
            <p className="flex items-center justify-between gap-2 text-sm font-extrabold text-strong">
              {FAMILIES[family].name}의 길 <Path count={count} />
            </p>
            {[[SET_AT, FAMILIES[family].bonus], [MASTER_AT, FAMILIES[family].master]].map(([need, text]) => (
              <p key={need} className={`mt-1 text-xs ${count >= Number(need) ? "font-bold text-pink-500" : "text-slate-500"}`}>
                {need}단계: {text}
              </p>
            ))}
            <ul className="mt-2 space-y-1.5">
              {PERKS.map((perk, index) => perk.family === family && perks[index] > 0 && (
                <li key={perk.id} className="flex items-center gap-2 text-sm">
                  <Badge index={index} />
                  <span className="shrink-0 font-bold text-strong">{perk.name} {perks[index]}</span>
                  <span className="min-w-0 text-xs text-slate-400">{perk.effect(perks[index])}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
