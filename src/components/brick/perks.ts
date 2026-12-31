/** 레벨이 오를 때 고르는 강화. 일곱 갈래 길이 있고, 한 길을 깊이 갈수록 효과가 더 켜진다 */

export const FAMILIES = {
  ball: { name: "공", bonus: "쏘는 공 +15%", master: "쏘는 공 +40%" },
  power: { name: "힘", bonus: "모든 피해 +25%", master: "치명타 확률 +20%" },
  bomb: { name: "폭탄", bonus: "폭발에 닿은 폭탄도 바로 터짐", master: "폭발 범위가 두 칸으로" },
  bolt: { name: "번개", bonus: "번개가 대각선으로도 침", master: "번개 피해 2배" },
  fire: { name: "불", bonus: "불붙은 벽돌은 공 피해 +50%", master: "불이 남은 체력의 15%를 더 태움" },
  ice: { name: "얼음", bonus: "언 벽돌은 특성을 못 씀", master: "안 내려올 확률 +15%" },
  wall: { name: "장벽", bonus: "매 턴 장벽 +3 회복", master: "부딪히는 피해 절반" },
} as const;
export type Family = keyof typeof FAMILIES;
export const SET_AT = 3;
export const MASTER_AT = 6;

export type Rarity = "common" | "rare" | "legend" | "evolve";
export const RARITY_NAMES: Record<Rarity, string> = { common: "일반", rare: "희귀", legend: "전설", evolve: "진화" };

/** 끝없이 올릴 수 있는 것. 길마다 하나 이상 있어 레벨이 계속 올라도 고를 것이 남는다 */
const ENDLESS = 999;

export const PERKS = [
  { id: "balls", name: "공 추가", family: "ball", rarity: "common", max: ENDLESS, effect: () => "공 +4개" },
  { id: "split", name: "분열", family: "ball", rarity: "rare", max: 4, effect: (lv: number) => `첫 벽돌에서 ${lv * 15}%로 둘이 돼요` },
  { id: "rebound", name: "통통 바닥", family: "ball", rarity: "rare", max: 4, effect: (lv: number) => `바닥에서 ${lv * 16}%로 다시 튀어요` },
  { id: "homing", name: "유도탄", family: "ball", rarity: "rare", max: 3, effect: (lv: number) => `벽에 튕기면 ${lv * 25}%로 벽돌을 찾아가요` },
  { id: "gold", name: "황금 공", family: "ball", rarity: "legend", max: ENDLESS, effect: () => "공 +15개" },

  { id: "power", name: "묵직한 공", family: "power", rarity: "common", max: ENDLESS, effect: (lv: number) => `공 피해 +${lv * 25}%` },
  { id: "crit", name: "치명타", family: "power", rarity: "common", max: 5, effect: (lv: number) => `${lv * 7}%로 큰 피해` },
  { id: "critPower", name: "급소", family: "power", rarity: "rare", max: 4, effect: (lv: number) => `치명타 피해 ×${4 + lv * 2}` },
  { id: "big", name: "큰 공", family: "power", rarity: "rare", max: 3, effect: (lv: number) => `크기 +${lv * 14}%, 피해 +${lv * 20}%` },
  { id: "pierce", name: "관통", family: "power", rarity: "legend", max: 2, effect: (lv: number) => `깬 벽돌을 ${lv * 50}%로 뚫어요` },
  { id: "hunter", name: "보스 사냥꾼", family: "power", rarity: "legend", max: 3, effect: (lv: number) => `보스 피해 +${lv * 60}%` },

  { id: "bombRate", name: "폭탄 배달", family: "bomb", rarity: "common", max: 4, effect: (lv: number) => `폭탄 벽돌 +${lv * 7}%` },
  { id: "bombPower", name: "큰 화약", family: "bomb", rarity: "common", max: ENDLESS, effect: (lv: number) => `폭발 피해 +${lv * 40}%` },
  { id: "bombBall", name: "폭발탄", family: "bomb", rarity: "rare", max: 4, effect: (lv: number) => `맞힐 때 ${lv}%로 폭발` },
  { id: "nuke", name: "핵폭탄", family: "bomb", rarity: "legend", max: 3, effect: (lv: number) => `쏠 때마다 처음 맞힌 곳에 ${lv * 4}배 대폭발` },

  { id: "boltRate", name: "번개 구름", family: "bolt", rarity: "common", max: 4, effect: (lv: number) => `번개 벽돌 +${lv * 7}%` },
  { id: "boltPower", name: "고전압", family: "bolt", rarity: "common", max: ENDLESS, effect: (lv: number) => `번개 피해 +${lv * 40}%` },
  { id: "boltBall", name: "감전", family: "bolt", rarity: "rare", max: 4, effect: (lv: number) => `맞힐 때 ${lv}%로 번개` },
  { id: "storm", name: "천둥", family: "bolt", rarity: "legend", max: 3, effect: (lv: number) => `쏠 때마다 번개가 ${lv * 3}번 쳐요` },

  { id: "fire", name: "불공", family: "fire", rarity: "common", max: 5, effect: (lv: number) => `${lv * 14}%로 불붙어 턴 끝에 타요` },
  { id: "fireHot", name: "뜨거운 불", family: "fire", rarity: "common", max: ENDLESS, effect: (lv: number) => `불 피해 +${lv * 60}%` },
  { id: "fireSpread", name: "번지는 불", family: "fire", rarity: "rare", max: 4, effect: (lv: number) => `턴 끝에 ${lv * 25}%로 옆에 번져요` },
  { id: "meteor", name: "유성우", family: "fire", rarity: "legend", max: 3, effect: (lv: number) => `쏠 때마다 유성 ${lv * 3}개` },

  { id: "frost", name: "서리공", family: "ice", rarity: "common", max: 5, effect: (lv: number) => `${lv * 10}%로 얼려 피해 +60%` },
  { id: "freeze", name: "얼음 땡", family: "ice", rarity: "common", max: 5, effect: (lv: number) => `${lv * 6}%로 벽돌이 한 턴 멈춰요` },
  { id: "shatter", name: "산산조각", family: "ice", rarity: "rare", max: ENDLESS, effect: (lv: number) => `언 벽돌이 깨지면 옆에 폭발 ${lv * 40}%` },
  { id: "zero", name: "절대 영도", family: "ice", rarity: "legend", max: 3, effect: (lv: number) => `쏠 때마다 벽돌 ${lv * 4}개를 얼려요` },

  { id: "wallHp", name: "튼튼한 장벽", family: "wall", rarity: "common", max: ENDLESS, effect: () => "최대 체력 +25, 바로 회복" },
  { id: "repair", name: "자동 수리", family: "wall", rarity: "common", max: 5, effect: (lv: number) => `매 턴 장벽 +${lv * 2}` },
  { id: "intercept", name: "요격", family: "wall", rarity: "rare", max: 4, effect: (lv: number) => `포탄을 ${lv * 18}%로 막아요` },
  { id: "sweep", name: "긴급 청소", family: "wall", rarity: "rare", max: 5, effect: () => "아래 벽돌 두 줄을 지금 지워요" },
  { id: "fortress", name: "강철 성벽", family: "wall", rarity: "legend", max: ENDLESS, effect: () => "최대 체력 +60, 모두 회복" },

  // 저장된 판이 번호로 강화를 기억하므로 새 강화는 언제나 끝에 더한다
  { id: "gateRate", name: "쌍둥이 문", family: "ball", rarity: "common", max: 4, effect: (lv: number) => `×2 문 +${lv * 8}%` },
  { id: "focus", name: "명사수", family: "power", rarity: "rare", max: 3, effect: (lv: number) => `집중 사격이 ${lv * 40}% 빨리 차요` },

  // 진화. 재료가 모이면 반드시 카드로 나온다
  { id: "galaxy", name: "은하수", family: "ball", rarity: "evolve", max: 1, effect: () => "맞힐 때마다 6%로 공이 둘로 늘어요" },
  { id: "comet", name: "혜성", family: "power", rarity: "evolve", max: 1, effect: () => "8번째마다 6배 센 거대한 공이 뚫고 가요" },
  { id: "chain", name: "연쇄 폭발", family: "bomb", rarity: "evolve", max: 1, effect: () => "모든 벽돌이 깨질 때 25%로 폭발해요" },
  { id: "thunder", name: "번개의 신", family: "bolt", rarity: "evolve", max: 1, effect: () => "25번 맞힐 때마다 번개가 내리쳐요" },
  { id: "inferno", name: "지옥불", family: "fire", rarity: "evolve", max: 1, effect: () => "공이 나는 내내 불이 쉬지 않고 타요" },
  { id: "iceage", name: "빙하기", family: "ice", rarity: "evolve", max: 1, effect: () => "언 벽돌이 깨지면 둘레가 모두 얼어요" },
  { id: "citadel", name: "움직이는 성", family: "wall", rarity: "evolve", max: 1, effect: () => "쏠 때마다 장벽이 대포 8발을 쏴요" },
] as const satisfies readonly {
  id: string; name: string; family: Family; rarity: Rarity; max: number; effect: (lv: number) => string;
}[];
export type PerkId = (typeof PERKS)[number]["id"];

export const indexOfPerk = Object.fromEntries(PERKS.map((perk, i) => [perk.id, i])) as Record<PerkId, number>;

/** 진화에 필요한 강화와 레벨 */
export const EVOLUTIONS: readonly { id: PerkId; needs: readonly (readonly [PerkId, number])[] }[] = [
  { id: "galaxy", needs: [["balls", 2], ["split", 1]] },
  { id: "comet", needs: [["power", 2], ["big", 1]] },
  { id: "chain", needs: [["bombPower", 2], ["bombBall", 1]] },
  { id: "thunder", needs: [["boltPower", 2], ["boltBall", 1]] },
  { id: "inferno", needs: [["fireHot", 2], ["fire", 2]] },
  { id: "iceage", needs: [["frost", 2], ["shatter", 1]] },
  { id: "citadel", needs: [["wallHp", 2], ["repair", 2]] },
];
const isReady = (perks: number[], index: number) =>
  EVOLUTIONS.some(({ id, needs }) => id === PERKS[index].id && needs.every(([need, lv]) => perks[indexOfPerk[need]] >= lv));

/** 이미 모으기 시작한 진화의 남은 재료 */
const isMissing = (perks: number[], index: number) =>
  EVOLUTIONS.some(({ id, needs }) => !perks[indexOfPerk[id]] && needs.some(([need]) => perks[indexOfPerk[need]] > 0) &&
    needs.some(([need, lv]) => need === PERKS[index].id && perks[index] < lv));

export const familyCount = (perks: number[], family: Family) =>
  perks.reduce((sum, lv, i) => (PERKS[i].family === family ? sum + lv : sum), 0);

const WEIGHTS: Record<Rarity, number> = { common: 11, rare: 7, legend: 0.5, evolve: 0 };

/** 서로 다른 길 셋. 첫 장은 지금까지 걸어온 길에서 나와, 가던 길을 언제나 이어 갈 수 있다 */
export function rollPerks(perks: number[], legend: boolean): number[] {
  const open = PERKS.map((_, i) => i).filter((i) => perks[i] < PERKS[i].max && PERKS[i].rarity !== "evolve");
  const evolved = PERKS.map((_, i) => i).filter((i) => perks[i] === 0 && isReady(perks, i));
  const legends = open.filter((i) => PERKS[i].rarity === "legend");
  let pool = legend && legends.length ? legends : open;
  const picked: number[] = [];
  if (evolved.length) {
    const index = evolved[Math.floor(Math.random() * evolved.length)];
    picked.push(index);
    pool = pool.filter((i) => PERKS[i].family !== PERKS[index].family);
  }
  while (picked.length < 3 && pool.length) {
    const weights = pool.map((i) => {
      const depth = familyCount(perks, PERKS[i].family);
      return WEIGHTS[PERKS[i].rarity] * (isMissing(perks, i) ? 3 : 1) * (picked.length ? 1 : 0.001 + depth ** 2);
    });
    let roll = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
    const index = pool[Math.max(0, weights.findIndex((weight) => (roll -= weight) < 0))];
    picked.push(index);
    pool = pool.filter((i) => PERKS[i].family !== PERKS[index].family);
  }
  // 첫 자리가 늘 가던 길이면 티가 나므로 자리를 섞는다
  return picked.map((index) => ({ index, key: Math.random() })).sort((a, b) => a.key - b.key).map(({ index }) => index);
}
