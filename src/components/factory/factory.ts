/** 젤리키우기 규칙. 화면을 모르는 순수 계산만 둔다 */

/* ── 기계 ── */

export const MACHINES = [
  { name: "꼬마 젤리", cost: 15, rate: 1 },
  { name: "젤리 틀", cost: 200, rate: 7 },
  { name: "젤리 오븐", cost: 4_000, rate: 60 },
  { name: "컨베이어", cost: 100_000, rate: 600 },
  { name: "젤리 트럭", cost: 4e6, rate: 8_000 },
  { name: "젤리 백화점", cost: 2e8, rate: 120_000 },
  { name: "젤리 로켓", cost: 1.5e10, rate: 2.5e6 },
  { name: "젤리 행성", cost: 1.5e12, rate: 6e7 },
  { name: "젤리 위성", cost: 2e14, rate: 1.8e9 },
  { name: "젤리 태양", cost: 3e16, rate: 6e10 },
  { name: "젤리 은하", cost: 6e18, rate: 2.4e12 },
  { name: "젤리 블랙홀", cost: 1.5e21, rate: 1.1e14 },
  { name: "시간의 모래시계", cost: 5e23, rate: 6e15 },
  { name: "차원의 문", cost: 2e26, rate: 3.6e17 },
  { name: "젤리 신전", cost: 1e29, rate: 2.6e19 },
  { name: "젤리 유니버스", cost: 1e32, rate: 3.6e21 },
] as const;

const GROWTH = 1.15; // 한 대 살 때마다 오르는 값

/** 10, 25, 50대, 그 뒤로는 50대마다 그 기계의 수익이 2배가 된다 */
const bonusSteps = (count: number) =>
  (count >= 10 ? 1 : 0) + (count >= 25 ? 1 : 0) + Math.floor(count / 50);

export const lastBonusAt = (count: number) =>
  count < 10 ? 0 : count < 25 ? 10 : count < 50 ? 25 : Math.floor(count / 50) * 50;
export const nextBonusAt = (count: number) =>
  count < 10 ? 10 : count < 25 ? 25 : (Math.floor(count / 50) + 1) * 50;

/* ── 주인공 ── */

/** 주인공 젤리의 모습. level 은 진화에 필요한 레벨 */
export const FORMS = [
  { name: "딸기 젤리", level: 1 },
  { name: "새싹 포도 젤리", level: 10 },
  { name: "고양이 젤리", level: 25 },
  { name: "토끼 젤리", level: 50 },
  { name: "꼬마 악마 젤리", level: 80 },
  { name: "마법사 젤리", level: 120 },
  { name: "임금님 젤리", level: 170 },
  { name: "우주 젤리", level: 230 },
  { name: "꼬마 용 젤리", level: 300 },
  { name: "천사 젤리", level: 380 },
  { name: "무지개 유니콘 젤리", level: 470 },
  { name: "태양의 신 젤리", level: 600 },
] as const;

const LEVEL_COST = 50;
const LEVEL_GROWTH = 1.16;

/* ── 연구(사탕으로 사고, 이전해도 남는다) ── */

export const RESEARCH = [
  { id: "tap", name: "묵직한 손맛", max: 100, cost: 5, growth: 1.12, effect: (lv: number) => `누르기 +${lv * 25}%` },
  { id: "work", name: "공장 효율", max: 200, cost: 8, growth: 1.09, effect: (lv: number) => `모든 기계 +${lv * 10}%` },
  { id: "crit", name: "대박 손가락", max: 25, cost: 10, growth: 1.22, effect: (lv: number) => `${lv}% 확률로 누르기 ×${CRIT}` },
  { id: "auto", name: "자동 손", max: 15, cost: 20, growth: 1.45, effect: (lv: number) => `1초에 ${lv}번 저절로 누름` },
  { id: "sale", name: "기계 할인", max: 30, cost: 12, growth: 1.2, effect: (lv: number) => `기계 가격 -${lv}%` },
  { id: "feverTime", name: "긴 피버", max: 12, cost: 15, growth: 1.35, effect: (lv: number) => `피버 ${8 + lv}초` },
  { id: "feverPower", name: "뜨거운 피버", max: 20, cost: 15, growth: 1.3, effect: (lv: number) => `피버 누르기 ×${5 + lv}` },
  { id: "goldRate", name: "황금 자석", max: 10, cost: 20, growth: 1.45, effect: (lv: number) => `황금 젤리 ${lv * 5}% 더 자주` },
  { id: "goldPower", name: "황금 시간", max: 20, cost: 20, growth: 1.3, effect: (lv: number) => `황금 시간 ×${7 + lv}` },
  { id: "night", name: "야간 근무", max: 16, cost: 10, growth: 1.35, effect: (lv: number) => `비운 동안 수익의 ${10 + lv}%` },
] as const;
export type ResearchId = (typeof RESEARCH)[number]["id"];
export const CRIT = 10;

/* ── 도감 ── */

export const RARITIES = [
  { name: "일반", chance: 74, bonus: 2 },
  { name: "희귀", chance: 22, bonus: 5 },
  { name: "영웅", chance: 3.6, bonus: 15 },
  { name: "전설", chance: 0.4, bonus: 60 },
] as const;

const SHAPES = ["곰", "별", "하트", "구름", "꽃", "물고기", "유령", "달", "오리", "버섯", "고래", "선인장"];
const EPIC = ["곰", "별", "하트", "물고기", "유령", "달", "고래", "꽃"];
const LEGEND = ["곰", "오리", "하트", "별"];
export const JELLIES: { name: string; rarity: 0 | 1 | 2 | 3 }[] = [
  ...SHAPES.map((name) => ({ name: `${name} 젤리`, rarity: 0 as const })),
  ...SHAPES.map((name) => ({ name: `반짝 ${name}`, rarity: 1 as const })),
  ...EPIC.map((name) => ({ name: `은하 ${name}`, rarity: 2 as const })),
  ...LEGEND.map((name) => ({ name: `황금 ${name}`, rarity: 3 as const })),
];

export const DRAW_COST = 30;
/** 이만큼 뽑는 동안 영웅 이상이 없었으면 다음은 반드시 영웅 이상 */
export const PITY = 50;

/** 같은 젤리를 1, 3, 6, 10…마리 모으면 레벨 1, 2, 3, 4… */
export const jellyLevel = (count: number) => Math.floor((Math.sqrt(8 * count + 1) - 1) / 2);
export const countForLevel = (level: number) => (level * (level + 1)) / 2;

/* ── 이전 ── */

export const ISLANDS = ["딸기 케이크", "민트 초코", "레몬 타르트", "얼음 빙수", "은하수 무스"];
const MOVE_FROM = 1e12;
export const STAR_BONUS = 5; // 황금 별 하나마다 모든 수익 +5%

/* ── 상태 ── */

export const COUNTERS = ["tap", "buy", "gold", "fever", "draw", "level", "evolve", "move"] as const;
export type Counter = (typeof COUNTERS)[number];

export type Factory = {
  coins: number;
  /** 이번 공장에서 번 돈 */
  run: number;
  /** 지금까지 모든 공장에서 번 돈 */
  total: number;
  counts: number[];
  level: number;
  form: number;
  candy: number;
  stars: number;
  moves: number;
  research: number[];
  jellies: number[];
  /** 영웅 이상이 나오지 않은 뽑기 수 */
  dry: number;
  /** 미션에 쓰는 누적 횟수 */
  done: Record<Counter, number>;
  /** 미션마다 보상을 받은 단계 */
  claimed: number[];
  giftDay: string;
  giftStreak: number;
  /** 여기까지 수익을 계산했다(Date.now). 꺼 둔 시간도 재야 해서 실제 시각을 쓴다 */
  at: number;
};

const zeros = (length: number) => Array.from({ length }, () => 0);

export const newFactory = (): Factory => ({
  coins: 0, run: 0, total: 0, counts: zeros(MACHINES.length), level: 1, form: 0,
  candy: 0, stars: 0, moves: 0, research: zeros(RESEARCH.length), jellies: zeros(JELLIES.length), dry: 0,
  done: { tap: 0, buy: 0, gold: 0, fever: 0, draw: 0, level: 0, evolve: 0, move: 0 },
  claimed: zeros(MISSIONS.length), giftDay: "", giftStreak: 0, at: Date.now(),
});

const mark = (factory: Factory, counter: Counter, amount = 1): Factory => ({
  ...factory, done: { ...factory.done, [counter]: factory.done[counter] + amount },
});
export const countUp = mark;

/* ── 수익 ── */

const researchIndex = Object.fromEntries(RESEARCH.map((r, i) => [r.id, i])) as Record<ResearchId, number>;
export const researchOf = (factory: Factory, id: ResearchId) => factory.research[researchIndex[id]];

/** 진화할 때마다 모든 수익이 1.4배 */
export const formBonus = (form: number) => 1.4 ** form;
export const dexBonus = (jellies: number[]) =>
  jellies.reduce((sum, count, i) => sum + (jellyLevel(count) * RARITIES[JELLIES[i].rarity].bonus) / 100, 0);
export const starBonus = (stars: number) => (stars * STAR_BONUS) / 100;

/** 모든 기계에 곱해지는 배율 */
export const globalBonus = (factory: Factory) =>
  formBonus(factory.form) * (1 + dexBonus(factory.jellies)) * (1 + starBonus(factory.stars)) *
  (1 + researchOf(factory, "work") * 0.1);

const rawRate = (index: number, count: number) => MACHINES[index].rate * count * 2 ** bonusSteps(count);
export const machineRate = (factory: Factory, index: number, count = factory.counts[index]) =>
  rawRate(index, count) * globalBonus(factory);

/** 1초에 버는 돈 */
export const incomeOf = (factory: Factory) =>
  factory.counts.reduce((sum, count, i) => sum + rawRate(i, count), 0) * globalBonus(factory);

/** 25레벨마다 누르기가 2배. 여기에 1초 수익의 일부를 더한다 */
export const tapValue = (factory: Factory, income = incomeOf(factory)) => {
  const { level } = factory;
  const own = level * 2 ** Math.floor(level / 25);
  const share = income * (0.01 + Math.min(0.04, level * 0.0001));
  return Math.floor((own + share) * (1 + researchOf(factory, "tap") * 0.25));
};

export const feverMs = (factory: Factory) => (8 + researchOf(factory, "feverTime")) * 1000;
export const feverPower = (factory: Factory) => 5 + researchOf(factory, "feverPower");
export const goldenPower = (factory: Factory) => 7 + researchOf(factory, "goldPower");
export const goldenPace = (factory: Factory) => 1 / (1 + researchOf(factory, "goldRate") * 0.05);
/** 비운 동안에는 수익의 일부만, 정해진 시간까지만 쌓인다. 직접 하는 쪽이 늘 이득이어야 한다 */
export const AWAY_HOURS = 8;
export const awayPercent = (factory: Factory) => 10 + researchOf(factory, "night");
/** 이보다 오래 멈춰 있으면 비운 것으로 본다. 잠깐 다른 앱을 보고 온 시간은 그대로 쳐 준다 */
export const AWAY_MS = 60_000;
export const GOLDEN_MS = 20_000;
/** 한 번 누를 때 차는 피버 게이지 */
export const FEVER_STEP = 1 / 40;

export const earn = (factory: Factory, coins: number): Factory => ({
  ...factory, coins: factory.coins + coins, run: factory.run + coins, total: factory.total + coins,
});

/** now 까지의 수익을 더한다. 비운 시간은 처음 1분만 그대로, 그 뒤로는 줄여서 친다 */
export function advance(factory: Factory, now: number, boost = 1): Factory {
  const gap = Math.min(AWAY_HOURS * 3_600_000, Math.max(0, now - factory.at));
  const ms = Math.min(gap, AWAY_MS) + (Math.max(0, gap - AWAY_MS) * awayPercent(factory)) / 100;
  return { ...earn(factory, (incomeOf(factory) * boost * ms) / 1000), at: now };
}

/* ── 사기. 돈이 모자라거나 할 수 없으면 null ── */

const unitCost = (factory: Factory, index: number) =>
  MACHINES[index].cost * GROWTH ** factory.counts[index] * (1 - researchOf(factory, "sale") * 0.01);

/** amount 대를 한꺼번에 사는 값 */
export const buyCost = (factory: Factory, index: number, amount: number) =>
  Math.ceil((unitCost(factory, index) * (GROWTH ** amount - 1)) / (GROWTH - 1));

const affordable = (first: number, growth: number, coins: number) =>
  Math.max(0, Math.floor(Math.log((coins * (growth - 1)) / first + 1) / Math.log(growth)));

export function maxAmount(factory: Factory, index: number) {
  let amount = affordable(unitCost(factory, index), GROWTH, factory.coins);
  while (amount > 0 && buyCost(factory, index, amount) > factory.coins) amount--; // 반올림 오차
  return amount;
}

export function buyMachine(factory: Factory, index: number, amount: number): Factory | null {
  const cost = buyCost(factory, index, amount);
  if (amount < 1 || cost > factory.coins) return null;
  return mark({
    ...factory,
    coins: factory.coins - cost,
    counts: factory.counts.map((count, i) => (i === index ? count + amount : count)),
  }, "buy", amount);
}

export const levelCost = ({ level }: Factory, amount: number) =>
  Math.ceil((LEVEL_COST * LEVEL_GROWTH ** (level - 1) * (LEVEL_GROWTH ** amount - 1)) / (LEVEL_GROWTH - 1));

export function maxLevels(factory: Factory) {
  let amount = affordable(LEVEL_COST * LEVEL_GROWTH ** (factory.level - 1), LEVEL_GROWTH, factory.coins);
  while (amount > 0 && levelCost(factory, amount) > factory.coins) amount--;
  return amount;
}

export function levelUp(factory: Factory, amount: number): Factory | null {
  const cost = levelCost(factory, amount);
  if (amount < 1 || cost > factory.coins) return null;
  return mark({ ...factory, coins: factory.coins - cost, level: factory.level + amount }, "level", amount);
}

export const canEvolve = ({ form, level }: Factory) =>
  form < FORMS.length - 1 && level >= FORMS[form + 1].level;
export const evolveCandy = (form: number) => 15 + form * 10;
export const evolve = (factory: Factory): Factory | null =>
  canEvolve(factory)
    ? mark({ ...factory, form: factory.form + 1, candy: factory.candy + evolveCandy(factory.form) }, "evolve")
    : null;

export const researchCost = (index: number, level: number) =>
  Math.ceil(RESEARCH[index].cost * RESEARCH[index].growth ** level);

export function study(factory: Factory, index: number): Factory | null {
  const level = factory.research[index];
  const cost = researchCost(index, level);
  if (level >= RESEARCH[index].max || cost > factory.candy) return null;
  return {
    ...factory, candy: factory.candy - cost,
    research: factory.research.map((lv, i) => (i === index ? lv + 1 : lv)),
  };
}

/** 10마리를 한꺼번에 뽑으면 1마리 값을 깎아 준다 */
export const drawCost = (amount: number) => DRAW_COST * (amount >= 10 ? amount - 1 : amount);

export function draw(factory: Factory, amount: number): { factory: Factory; got: number[] } | null {
  const cost = drawCost(amount);
  if (cost > factory.candy) return null;
  const jellies = [...factory.jellies];
  const got: number[] = [];
  let { dry } = factory;
  for (let n = 0; n < amount; n++) {
    let roll = Math.random() * 100;
    let rarity: number = RARITIES.length - 1;
    if (dry >= PITY - 1) {
      // 영웅과 전설 사이의 비율은 평소와 같다
      const epic = RARITIES[2].chance;
      rarity = Math.random() * (epic + RARITIES[3].chance) < epic ? 2 : 3;
    } else {
      for (let r = 0; r < RARITIES.length; r++) {
        roll -= RARITIES[r].chance;
        if (roll < 0) {
          rarity = r;
          break;
        }
      }
    }
    dry = rarity >= 2 ? 0 : dry + 1;
    const pool = JELLIES.flatMap((jelly, i) => (jelly.rarity === rarity ? [i] : []));
    const pick = pool[Math.floor(Math.random() * pool.length)];
    jellies[pick]++;
    got.push(pick);
  }
  return { factory: mark({ ...factory, candy: factory.candy - cost, jellies, dry }, "draw", amount), got };
}

/* ── 이전: 돈, 기계, 주인공 레벨을 두고 떠나는 대신 황금 별을 받는다 ── */

/** 지금 이전하면 새로 받는 별 */
export const starsToGain = ({ run }: Factory) =>
  run < MOVE_FROM ? 0 : Math.floor(5 * (run / MOVE_FROM) ** 0.1);
export const MOVE_NEED = MOVE_FROM;

export function move(factory: Factory): Factory | null {
  const gain = starsToGain(factory);
  if (gain < 1) return null;
  return mark({
    ...factory,
    coins: 0, run: 0, counts: zeros(MACHINES.length), level: 1,
    stars: factory.stars + gain, moves: factory.moves + 1, candy: factory.candy + 50,
  }, "move");
}

/* ── 미션: 받을 때마다 다음 단계가 나온다 ── */

type Mission = { text: (goal: string) => string; value: (f: Factory) => number; goal: (step: number) => number; candy: number };

/** first 의 1, 2, 5, 10, 20, 50…배로 커지는 목표 */
const ladder = (first: number) => (step: number) => first * [1, 2, 5][step % 3] * 10 ** Math.floor(step / 3);

export const MISSIONS: Mission[] = [
  { text: (n) => `젤리 ${n}번 누르기`, value: (f) => f.done.tap, goal: ladder(200), candy: 8 },
  { text: (n) => `기계 ${n}대 사기`, value: (f) => f.done.buy, goal: ladder(25), candy: 8 },
  { text: (n) => `주인공 레벨 ${n}번 올리기`, value: (f) => f.done.level, goal: ladder(10), candy: 8 },
  { text: (n) => `피버 ${n}번 터뜨리기`, value: (f) => f.done.fever, goal: ladder(1), candy: 12 },
  { text: (n) => `황금 젤리 ${n}마리 잡기`, value: (f) => f.done.gold, goal: ladder(1), candy: 15 },
  { text: (n) => `지금까지 ${n}원 벌기`, value: (f) => f.total, goal: (step) => 1000 * 1000 ** step, candy: 8 },
  { text: (n) => `캡슐 ${n}개 뽑기`, value: (f) => f.done.draw, goal: ladder(5), candy: 8 },
  { text: (n) => `젤리 ${n}종 모으기`, value: (f) => f.jellies.filter((c) => c > 0).length, goal: (step) => (step + 1) * 4, candy: 20 },
  { text: (n) => `${n}번 진화하기`, value: (f) => f.done.evolve, goal: (step) => step + 1, candy: 20 },
  { text: (n) => `공장 ${n}번 이전하기`, value: (f) => f.done.move, goal: (step) => step + 1, candy: 40 },
];

export const missionCandy = (index: number, step: number) => MISSIONS[index].candy + step * 3;
export const missionReady = (factory: Factory, index: number) =>
  MISSIONS[index].value(factory) >= MISSIONS[index].goal(factory.claimed[index]);
/** 도감 36종, 진화 11번처럼 끝이 있는 미션이 끝났는지 */
export const missionOver = (index: number, step: number) =>
  (index === 7 && step * 4 >= JELLIES.length) || (index === 8 && step >= FORMS.length - 1);

export function claim(factory: Factory, index: number): Factory | null {
  const step = factory.claimed[index];
  if (missionOver(index, step) || !missionReady(factory, index)) return null;
  return {
    ...factory, candy: factory.candy + missionCandy(index, step),
    claimed: factory.claimed.map((s, i) => (i === index ? s + 1 : s)),
  };
}

/* ── 오늘의 선물 ── */

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
export const giftReady = (factory: Factory, now = new Date()) => factory.giftDay !== dayKey(now);
/** 이어서 며칠째인지. 하루라도 거르면 1일째로 돌아간다 */
export function giftDays(factory: Factory, now = new Date()) {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return factory.giftDay === dayKey(yesterday) ? factory.giftStreak + 1 : 1;
}
export const giftCandy = (days: number) => 15 + Math.min(7, days) * 5;
export function takeGift(factory: Factory, now = new Date()): Factory | null {
  if (!giftReady(factory, now)) return null;
  const days = giftDays(factory, now);
  return { ...factory, giftDay: dayKey(now), giftStreak: days, candy: factory.candy + giftCandy(days) };
}

/* ── 숫자 표시 ── */

/** 천 단위마다 K, M, B, T, 그 뒤로는 aa, ab, ac… */
function suffixOf(group: number) {
  if (group < 5) return ["", "K", "M", "B", "T"][group];
  const n = group - 5;
  return String.fromCharCode(97 + Math.floor(n / 26), 97 + (n % 26));
}

/** 가진 돈처럼 넓은 자리. 100억 전까지는 모두 적고, 넘으면 긴 숫자는 그대로 두고 단위만 올린다 */
export function formatLong(value: number) {
  if (!Number.isFinite(value)) return "∞"; // 그대로 두면 아래 반복이 끝나지 않는다
  let group = 0;
  let rest = value;
  while (rest >= 1e10) {
    rest /= 1000;
    group++;
  }
  return `${Math.floor(rest).toLocaleString()}${suffixOf(group)}`;
}

/** 버튼처럼 좁은 자리. 1234567 → 1.23M. 가진 돈이 부풀어 보이지 않게 버림한다 */
export function formatCoins(value: number) {
  if (!Number.isFinite(value)) return "∞";
  if (value < 1e6) return Math.floor(value).toLocaleString();
  let group = 0;
  let rest = value;
  // 나누다 생긴 오차로 1000 바로 아래에 걸리면 단위가 올라가지 않으므로 조금 여유를 둔다
  while (rest >= 1000 - 1e-9) {
    rest /= 1000;
    group++;
  }
  const digits = rest < 10 ? 2 : rest < 100 ? 1 : 0;
  return `${Math.floor(rest * 10 ** digits + 1e-9) / 10 ** digits}${suffixOf(group)}`;
}

export function formatTime(seconds: number) {
  if (seconds <= 59) return `${Math.max(1, Math.ceil(seconds))}초`;
  const minutes = Math.max(1, Math.floor(seconds / 60));
  if (minutes < 60) return `${minutes}분`;
  const hours = Math.floor(minutes / 60);
  if (hours >= 24 * 365) return "아주 오래";
  if (hours >= 24) return `${Math.floor(hours / 24)}일`;
  return minutes % 60 ? `${hours}시간 ${minutes % 60}분` : `${hours}시간`;
}

/* ── 저장 ── */

export const FACTORY_KEY = "jgb-jelly-factory";

const amountOf = (value: unknown) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
const wholeOf = (value: unknown, max = Number.MAX_SAFE_INTEGER) => Math.min(max, Math.floor(amountOf(value)));
const listOf = (value: unknown, length: number, max: (index: number) => number) =>
  Array.from({ length }, (_, i) => wholeOf(Array.isArray(value) ? value[i] : 0, max(i)));

/** 저장된 공장이 없거나 읽을 수 없으면 null */
export function readFactory(): Factory | null {
  try {
    const saved = JSON.parse(localStorage.getItem(FACTORY_KEY) ?? "null") as Partial<Factory> | null;
    if (!saved || typeof saved !== "object") return null;
    const coins = amountOf(saved.coins);
    const total = Math.max(coins, amountOf(saved.total));
    const empty = newFactory();
    return {
      coins,
      total,
      run: Math.max(coins, amountOf(saved.run)),
      counts: listOf(saved.counts, MACHINES.length, () => 4000),
      level: Math.max(1, wholeOf(saved.level, 4000)),
      form: wholeOf(saved.form, FORMS.length - 1),
      candy: wholeOf(saved.candy),
      stars: wholeOf(saved.stars),
      moves: wholeOf(saved.moves),
      research: listOf(saved.research, RESEARCH.length, (i) => RESEARCH[i].max),
      jellies: listOf(saved.jellies, JELLIES.length, () => 1e6),
      dry: wholeOf(saved.dry, PITY),
      done: Object.fromEntries(COUNTERS.map((c) => [c, wholeOf(saved.done?.[c])])) as Factory["done"],
      claimed: listOf(saved.claimed, MISSIONS.length, () => 200),
      giftDay: typeof saved.giftDay === "string" ? saved.giftDay : empty.giftDay,
      giftStreak: wholeOf(saved.giftStreak),
      at: amountOf(saved.at) || Date.now(),
    };
  } catch {
    return null;
  }
}

export function writeFactory(factory: Factory) {
  try {
    localStorage.setItem(FACTORY_KEY, JSON.stringify(factory));
  } catch {
    // 저장소를 못 쓰는 환경에서는 이번 방문 동안만 유지된다
  }
}
