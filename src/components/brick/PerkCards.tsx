import { FAMILIES, familyCount, MASTER_AT, PERKS, RARITY_NAMES, SET_AT, type Family } from "./perks";
import { FAMILY_TONES, PERK_ICONS } from "./looks";

const FRAMES = {
  common: "ring-1 ring-veil/15",
  rare: "ring-2 ring-sky-500",
  legend: "ring-2 ring-amber-400 shadow-lg shadow-amber-500/40",
} as const;
const TAGS = { common: "text-slate-400", rare: "text-sky-500", legend: "text-amber-500" } as const;

const Badge = ({ index, small }: { index: number; small?: boolean }) => {
  const { id, family } = PERKS[index];
  const Icon = PERK_ICONS[id];
  return (
    <span className={`flex shrink-0 items-center justify-center bg-gradient-to-br text-white ${FAMILY_TONES[family]} ${small ? "h-7 w-7 rounded-lg" : "h-11 w-11 rounded-2xl"}`}>
      <Icon size={small ? 16 : 25} strokeWidth={2.5} />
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

/** 레벨이 오르거나 보스를 잡으면 뜨는 창 */
export function PerkPopup({ cards, legend, level, perks, onPick }: {
  cards: number[]; legend: boolean; level: number; perks: number[]; onPick: (index: number) => void;
}) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center overflow-y-auto bg-slate-900/85 px-4 py-3">
      <div className="w-full max-w-xs animate-forge-pop">
        <p className={`text-center text-3xl font-black ${legend ? "text-amber-500" : "text-strong"}`}>{legend ? "보스 보상!" : "레벨 업!"}</p>
        <p className="mb-3 text-center text-sm font-bold text-slate-400">{legend ? "전설 강화를 하나 고르세요" : `Lv.${level} · 어느 길로 갈까요?`}</p>
        <div className="space-y-2">
          {cards.map((index) => {
            const perk = PERKS[index];
            const count = familyCount(perks, perk.family);
            const family = FAMILIES[perk.family];
            const goal = count < SET_AT ? SET_AT : MASTER_AT;
            const reached = count + 1 === SET_AT || count + 1 === MASTER_AT;
            return (
              <button
                key={perk.id}
                onClick={() => onPick(index)}
                className={`flex w-full items-center gap-3 rounded-2xl bg-slate-800 p-3 text-left transition active:scale-95 ${FRAMES[perk.rarity]}`}
              >
                <Badge index={index} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate font-extrabold text-strong">
                      {perk.name}{perks[index] > 0 && <span className="text-pink-500"> {perks[index] + 1}</span>}
                    </span>
                    <span className={`shrink-0 text-xs font-bold ${TAGS[perk.rarity]}`}>{RARITY_NAMES[perk.rarity]}</span>
                  </span>
                  <span className="block break-keep text-[0.8rem] leading-snug text-slate-300">{perk.effect(perks[index] + 1)}</span>
                  <span className="mt-1.5 flex items-center gap-1.5 text-[0.7rem] font-bold text-slate-400">
                    <span className="shrink-0">{family.name}의 길</span>
                    <Path count={count} next />
                  </span>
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
      {owned.slice(0, max).map(({ lv, index }) => (
        <span key={index} className="relative">
          <Badge index={index} small />
          {lv > 1 && (
            <span className="absolute -bottom-1 -right-1 rounded-full bg-slate-900 px-1 text-[0.6rem] font-black tabular-nums text-strong ring-1 ring-veil/20">{lv}</span>
          )}
        </span>
      ))}
    </button>
  );
}

/** 강화 자세히 보기 */
export function BuildList({ perks }: { perks: number[] }) {
  const families = (Object.keys(FAMILIES) as Family[]).filter((family) => familyCount(perks, family) > 0);
  return (
    <div className="space-y-3 text-left">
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
                  <Badge index={index} small />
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
