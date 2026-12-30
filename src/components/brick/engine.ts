import { shuffle } from "../../lib/shuffle";
import { familyCount, indexOfPerk, MASTER_AT, PERKS, rollPerks, SET_AT, type Family, type PerkId } from "./perks";

/** 벽돌깨기 규칙과 공의 움직임. 화면을 모르는 계산만 둔다. 길이 단위는 벽돌 한 칸 */

export const COLS = 7;
/** 맨 윗줄과 맨 아랫줄은 비워 둔다. 마지막 줄까지 온 벽돌은 장벽에 부딪혀 터진다 */
export const ROWS = 10;
export const STEP = 1 / 240;
export const MIN_ANGLE = 0.17;
export const BOSS_EVERY = 10;
export const CLEAR_BONUS = 2;
const RADIUS = 0.13;
const SPEED = 13;
const ITEM_RADIUS = 0.3;
/** 옆으로만 튕기는 공이 없도록 세로 속도를 이만큼은 남긴다 */
const MIN_VY = 0.1;
/** 이만큼 지나면(초) 남은 공을 모두 거둔다. 좁은 틈에 갇힌 공 때문에 끝나지 않는 일을 막는다 */
const FLY_MAX = 16;
const START_BALLS = 6;
const WALL = 100;
/** 폭탄, 번개, 불의 세기. 벽돌 체력보다 천천히 자라서 뒤로 갈수록 강화가 필요해진다 */
const forceAt = (round: number) => 1 + round * (1 + round / 30);
export const hpAt = (round: number) => Math.ceil(forceAt(round) * 1.09 ** round);
/** 보스 체력이 그 라운드 벽돌의 몇 배인지 */
const bossScale = (round: number) => 1 + round * 0.25;
/** 다음 레벨까지 필요한 경험치. 레벨에는 끝이 없고, 뒤로 갈수록 천천히 오른다 */
export const xpFor = (level: number) => 3 + Math.floor(level * 0.5);
const BOSS_XP = 10;
const shellDamage = (round: number) => Math.round(2 + round * 0.12);
const crashDamage = (round: number) => Math.round(8 + round * 0.3);

export type Kind = "brick" | "bomb" | "bolt" | "ball";
/** 라운드가 오르면 하나씩 섞여 나오는 벽돌의 특성 */
export const TRAITS = {
  turret: { name: "포탑", from: 5, hint: "매 턴 장벽을 쏴요" },
  regen: { name: "재생", from: 9, hint: "매 턴 체력을 회복해요" },
  armor: { name: "철갑", from: 14, hint: "공 피해를 절반만 받아요" },
  runner: { name: "돌진", from: 19, hint: "두 칸씩 내려와요" },
  splitter: { name: "분열", from: 24, hint: "깨지면 둘로 갈라져요" },
} as const;
export type Trait = keyof typeof TRAITS;
const TRAIT_LIST = Object.keys(TRAITS) as Trait[];
export type Cell = { kind: Kind; hp: number; trait?: Trait; burn?: boolean; frost?: boolean } | null;

/** 보스가 한 턴에 하는 일. 미리 보여 주므로 대비할 수 있다 */
export const PATTERNS = {
  summon: { name: "졸개 부르기", from: 0 },
  cannon: { name: "집중 포격", from: 0 },
  shield: { name: "방패", from: 0 },
  warp: { name: "순간 이동", from: 0 },
  heal: { name: "회복", from: 20 },
  rush: { name: "돌진", from: 20 },
  bless: { name: "졸개 강화", from: 30 },
} as const;
export type Pattern = keyof typeof PATTERNS;
export const BOSS_SKINS = ["ember", "cyclops", "king", "frost"] as const;
export type Side = "left" | "right" | "bottom";
export const BOSS_SIZE = 2;
/** 네 칸짜리 큰 벽돌. (x, y) 는 왼쪽 위 칸 */
export type Boss = { id: number; skin: number; x: number; y: number; hp: number; max: number; plan: Pattern[]; shield: Side | null; burn?: boolean };

export type Game = {
  round: number;
  balls: number;
  /** 공을 쏘는 자리 */
  x: number;
  cells: Cell[];
  boss: Boss | null;
  perks: number[];
  level: number;
  xp: number;
  /** 공 뒤에 선 장벽의 체력. 0 이 되면 끝난다 */
  wall: number;
  broken: number;
  slain: number;
  over: boolean;
};

const lvOf = (perks: number[], id: PerkId) => perks[indexOfPerk[id]];
const hasSet = (perks: number[], family: Family) => familyCount(perks, family) >= SET_AT;
const isMaster = (perks: number[], family: Family) => familyCount(perks, family) >= MASTER_AT;
export const radiusOf = (perks: number[]) => RADIUS * (1 + lvOf(perks, "big") * 0.14);
export const wallMax = (perks: number[]) => WALL + lvOf(perks, "wallHp") * 25 + lvOf(perks, "fortress") * 60;
export const isBrick = (cell: Cell): cell is NonNullable<Cell> => cell !== null && cell.kind !== "ball";
const rowOf = (index: number) => Math.floor(index / COLS);
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const pickOne = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const covers = (boss: Boss | null, index: number) => {
  if (!boss) return false;
  const col = index % COLS;
  const row = rowOf(index);
  return col >= boss.x && col < boss.x + BOSS_SIZE && row >= boss.y && row < boss.y + BOSS_SIZE;
};
/** 언 벽돌은 얼음 길 효과가 켜져 있으면 특성을 쓰지 못한다 */
const traitOf = (cell: NonNullable<Cell>, perks: number[]) => (cell.frost && hasSet(perks, "ice") ? undefined : cell.trait);
const openTraits = (round: number) => TRAIT_LIST.filter((trait) => TRAITS[trait].from <= round);

/** 새로 내려오는 줄. 공 하나는 반드시 섞여 있다 */
function newRow(game: Game): Cell[] {
  const { round, perks } = game;
  const hp = hpAt(round);
  const crowd = game.boss ? -1 : Math.random() < round / 50 ? 1 : 0;
  const count = clamp(2 + Math.floor(Math.random() * 3) + crowd - (round < 6 ? 1 : 0), 1, COLS - 1);
  const bomb = round < 3 ? 0 : 0.06 + lvOf(perks, "bombRate") * 0.07;
  const bolt = round < 5 ? 0 : 0.05 + lvOf(perks, "boltRate") * 0.07;
  const traits = openTraits(round);
  const fresh = traits.find((trait) => TRAITS[trait].from === round);
  const special = traits.length ? Math.min(0.6, 0.12 + round * 0.012) : 0;
  return shuffle(Array.from({ length: COLS }, (_, i): Cell => {
    if (i === 0) return { kind: "ball", hp: 1 };
    // 새 특성이 풀리는 라운드에는 그 벽돌이 반드시 하나 나온다
    if (i === 1 && fresh) return { kind: "brick", hp, trait: fresh };
    if (i > count) return null;
    const roll = Math.random();
    // 폭탄은 잘 깨져서 연쇄가 이어진다
    if (roll < bomb) return { kind: "bomb", hp: Math.ceil(hp / 2) };
    if (roll < bomb + bolt) return { kind: "bolt", hp };
    if (Math.random() < special) return { kind: "brick", hp, trait: pickOne(traits) };
    return { kind: "brick", hp: Math.random() < Math.min(0.2, round / 100) ? hp * 2 : hp };
  }));
}

/** 다음 턴에 할 일을 고른다. 깊이 갈수록 한 번에 여러 가지를 한다 */
function planBoss(boss: Boss, round: number): Boss {
  const names = (Object.keys(PATTERNS) as Pattern[]).filter((name) => PATTERNS[name].from <= round && !boss.plan.includes(name));
  const plan = shuffle(names).slice(0, round < 30 ? 1 : round < 60 ? 2 : 3);
  return { ...boss, plan, shield: plan.includes("shield") ? pickOne(["left", "right", "bottom"] as const) : null };
}

/** 장벽이 맞은 일 하나. 화면에서 포탄과 충돌을 그릴 때 쓴다 */
export type Attack = { type: "shell" | "crash" | "ram"; x: number; y: number; damage: number; blocked: boolean };
type Turn = { game: Game; held: boolean; arrived: boolean; attacks: Attack[]; fresh: Trait | null };

/** 턴 끝. 특성과 보스가 움직이고, 모두 한 줄 내려온 뒤 새 줄이나 보스를 놓는다 */
function endTurn(game: Game): Turn {
  const { perks, round } = game;
  const lv = (id: PerkId) => lvOf(perks, id);
  const max = wallMax(perks);
  let wall = Math.min(max, game.wall + lv("repair") * 2 + (hasSet(perks, "wall") ? 3 : 0));
  const attacks: Attack[] = [];
  if (Math.random() < lv("freeze") * 0.06 + (isMaster(perks, "ice") ? 0.15 : 0)) {
    return { game: { ...game, wall }, held: true, arrived: false, attacks, fresh: null };
  }
  const attack = (type: Attack["type"], x: number, y: number, amount: number) => {
    const blocked = type === "shell" && Math.random() < lv("intercept") * 0.18;
    const damage = blocked ? 0 : Math.ceil(amount * (type !== "shell" && isMaster(perks, "wall") ? 0.5 : 1));
    wall = Math.max(0, wall - damage);
    attacks.push({ type, x, y, damage, blocked });
  };

  const before = game.cells.map((cell, i): Cell => {
    if (!isBrick(cell)) return cell;
    const trait = traitOf(cell, perks);
    if (trait === "turret") attack("shell", (i % COLS) + 0.5, rowOf(i) + 0.8, shellDamage(round));
    return trait === "regen" ? { ...cell, hp: cell.hp + Math.ceil(hpAt(round) * 0.15) } : cell;
  });

  let { boss, balls } = game;
  const plan = boss?.plan ?? [];
  if (boss) {
    if (plan.includes("cannon")) for (let i = 0; i < 3; i++) attack("shell", boss.x + 0.4 + i * 0.6, boss.y + 1.8, shellDamage(round) + 1);
    if (plan.includes("heal")) boss = { ...boss, hp: Math.min(boss.max, boss.hp + Math.ceil(boss.max * 0.15)) };
  }

  let cells: Cell[] = Array(COLS * ROWS).fill(null);
  const last = COLS * (ROWS - 1);
  before.forEach((cell, i) => {
    if (!cell) return;
    if (i + COLS < last) cells[i + COLS] = cell;
    // 바닥까지 온 공은 주운 것으로 친다
    else if (cell.kind === "ball") balls++;
    else attack("crash", (i % COLS) + 0.5, rowOf(i) + 0.5, crashDamage(round));
  });
  // 돌진 벽돌은 앞이 비어 있으면 한 칸 더
  for (let i = last - 1; i >= 0; i--) {
    const cell = cells[i];
    if (!isBrick(cell) || traitOf(cell, perks) !== "runner" || (i + COLS < last && cells[i + COLS])) continue;
    cells[i] = null;
    if (i + COLS < last) cells[i + COLS] = cell;
    else attack("crash", (i % COLS) + 0.5, rowOf(i) + 0.5, crashDamage(round));
  }

  if (boss) {
    let { x, y } = boss;
    y += plan.includes("rush") ? 2 : 1;
    if (plan.includes("warp")) {
      x = pickOne(Array.from({ length: COLS - BOSS_SIZE + 1 }, (_, i) => i).filter((i) => i !== x));
      y = Math.max(1, y - Math.floor(Math.random() * 3));
    }
    // 장벽을 들이받고 다시 위로 튕겨 올라간다
    if (y + BOSS_SIZE >= ROWS) {
      attack("ram", x + 1, ROWS - 1.5, crashDamage(round) * 3);
      y = 1;
    }
    boss = { ...boss, x, y };
  }

  const arrived = round % BOSS_EVERY === 0 && !boss;
  if (arrived) {
    const hp = Math.round(hpAt(round) * bossScale(round));
    boss = {
      id: round, skin: Math.floor(Math.random() * BOSS_SKINS.length), x: 1 + Math.floor(Math.random() * (COLS - 3)), y: 1,
      hp, max: hp, plan: [], shield: null,
    };
  } else {
    newRow({ ...game, boss }).forEach((cell, i) => (cells[COLS + i] = cell));
  }
  if (boss) {
    const body = boss;
    // 보스가 지나는 자리의 벽돌은 부서진다. 공은 줍는다
    cells = cells.map((cell, i) => {
      if (!cell || !covers(body, i)) return cell;
      if (cell.kind === "ball") balls++;
      return null;
    });
    const near = (i: number) => rowOf(i) >= 1 && rowOf(i) <= Math.min(ROWS - 4, body.y + BOSS_SIZE);
    if (plan.includes("summon")) {
      const free = cells.map((_, i) => i).filter((i) => !cells[i] && near(i) && !covers(body, i));
      for (const i of shuffle(free).slice(0, 3)) cells[i] = { kind: "brick", hp: Math.ceil(hpAt(round) / 2) };
    }
    if (plan.includes("bless")) {
      const plain = cells.map((_, i) => i).filter((i) => cells[i]?.kind === "brick" && !cells[i]?.trait);
      for (const i of shuffle(plain).slice(0, 3)) cells[i] = { kind: "brick", hp: 1, ...cells[i], trait: pickOne(openTraits(round)) };
    }
    boss = planBoss(body, round);
  }
  const fresh = arrived ? null : TRAIT_LIST.find((trait) => TRAITS[trait].from === round) ?? null;
  return { game: { ...game, cells, balls, boss, wall, over: wall <= 0 }, held: false, arrived, attacks, fresh };
}

export const newGame = (): Game =>
  endTurn({
    round: 1, balls: START_BALLS, x: COLS / 2, cells: Array(COLS * ROWS).fill(null), boss: null,
    perks: PERKS.map(() => 0), level: 1, xp: 0, wall: WALL, broken: 0, slain: 0, over: false,
  }).game;

/* ── 한 번 쏘기 ── */

type Ball = { x: number; y: number; vx: number; vy: number; fresh: boolean; ghost: boolean; bounced: boolean };

export type ShotEvent =
  | { type: "hit"; index: number; x: number; y: number; crit: boolean }
  | { type: "break"; index: number; kind: Kind; frost: boolean }
  | { type: "bossHit"; x: number; y: number; crit: boolean; blocked: boolean }
  | { type: "bossBreak" | "bossBurn"; boss: Boss }
  | { type: "level"; level: number }
  | { type: "blast"; x: number; y: number; big: boolean }
  | { type: "meteor" | "bolt" | "split" | "rebound"; x: number; y: number }
  | { type: "burn" | "item" | "swept" | "spawn" | "freeze"; index: number };

/** 방금 부딪힌 면의 방향. 매번 새 객체를 만들지 않으려고 하나를 돌려 쓴다 */
const contact = { nx: 0, ny: 0, wall: false };
const BOSS_HIT = 1000;

/** 벽에 튕기고, 가장 가까운 벽돌이나 보스 하나에 튕긴다. 칸 번호(보스는 BOSS_HIT)를 돌려준다. -1 이면 없음 */
function bounce(ball: Ball, cells: Cell[], boss: Boss | null, radius: number) {
  contact.wall = false;
  if (ball.x < radius) {
    ball.x = radius;
    ball.vx = Math.abs(ball.vx);
    contact.wall = true;
  } else if (ball.x > COLS - radius) {
    ball.x = COLS - radius;
    ball.vx = -Math.abs(ball.vx);
    contact.wall = true;
  }
  if (ball.y < radius) {
    ball.y = radius;
    ball.vy = Math.abs(ball.vy);
    contact.wall = true;
  }
  let hit = -1;
  let best = radius;
  const test = (left: number, top: number, w: number, h: number, code: number) => {
    const dx = ball.x - clamp(ball.x, left, left + w);
    const dy = ball.y - clamp(ball.y, top, top + h);
    const distance = Math.hypot(dx, dy);
    if (distance >= best) return;
    best = distance;
    hit = code;
    if (distance > 1e-6) {
      contact.nx = dx / distance;
      contact.ny = dy / distance;
      return;
    }
    // 안으로 파고들었으면 가장 가까운 면으로 내보낸다
    const gaps = [ball.x - left, left + w - ball.x, ball.y - top, top + h - ball.y];
    const near = gaps.indexOf(Math.min(...gaps));
    contact.nx = near === 0 ? -1 : near === 1 ? 1 : 0;
    contact.ny = near === 2 ? -1 : near === 3 ? 1 : 0;
    best = -gaps[near];
  };
  const col = Math.floor(ball.x);
  const row = Math.floor(ball.y);
  for (let r = Math.max(0, row - 1); r <= Math.min(ROWS - 1, row + 1); r++) {
    for (let c = Math.max(0, col - 1); c <= Math.min(COLS - 1, col + 1); c++) {
      if (isBrick(cells[r * COLS + c])) test(c, r, 1, 1, r * COLS + c);
    }
  }
  if (boss) test(boss.x, boss.y, BOSS_SIZE, BOSS_SIZE, BOSS_HIT);
  if (hit < 0) return -1;
  const { nx, ny } = contact;
  ball.x += nx * (radius - best);
  ball.y += ny * (radius - best);
  const along = ball.vx * nx + ball.vy * ny;
  if (along >= 0) return -1;
  ball.vx -= 2 * along * nx;
  ball.vy -= 2 * along * ny;
  if (Math.abs(ball.vy) < SPEED * MIN_VY) {
    ball.vy = (ball.vy < 0 ? -1 : 1) * SPEED * MIN_VY;
    ball.vx = Math.sign(ball.vx || 1) * SPEED * Math.sqrt(1 - MIN_VY * MIN_VY);
  }
  return hit;
}

const launch = (x: number, angle: number, radius: number): Ball => ({
  x, y: ROWS - radius, vx: Math.cos(angle) * SPEED, vy: -Math.sin(angle) * SPEED, fresh: true, ghost: false, bounced: false,
});

/** 조준선. 첫 벽돌에 부딪힌 뒤 조금 더 간 곳까지 */
export function trace(game: Game, angle: number) {
  const radius = radiusOf(game.perks);
  const ball = launch(game.x, angle, radius);
  const points = [{ x: ball.x, y: ball.y }];
  let left = 1.6 * ROWS;
  let hit: { x: number; y: number } | null = null;
  while (left > 0) {
    const { vx, vy } = ball;
    ball.x += vx * STEP;
    ball.y += vy * STEP;
    left -= SPEED * STEP;
    if (bounce(ball, game.cells, game.boss, radius) >= 0 && !hit) {
      hit = { x: ball.x, y: ball.y };
      left = Math.min(left, 1.3);
    }
    if (vx !== ball.vx || vy !== ball.vy) points.push({ x: ball.x, y: ball.y });
    if (ball.y > ROWS - radius) break;
  }
  points.push({ x: ball.x, y: ball.y });
  return { points, hit };
}

export type Shot = ReturnType<typeof createShot>;

/** 강화에서 나오는 수치. 쏘는 도중에 강화를 골라도 바로 바뀐다 */
function statsOf(perks: number[], round: number) {
  const lv = (id: PerkId) => lvOf(perks, id);
  const force = forceAt(round);
  const all = hasSet(perks, "power") ? 1.25 : 1;
  return {
    radius: radiusOf(perks),
    ball: (1 + lv("power") * 0.25) * (1 + lv("big") * 0.2) * all,
    crit: lv("crit") * 0.07 + (isMaster(perks, "power") ? 0.2 : 0),
    critPower: 4 + lv("critPower") * 2,
    blast: force * 1.05 * (1 + lv("bombPower") * 0.4) * all,
    bolt: force * 0.5 * (1 + lv("boltPower") * 0.4) * (isMaster(perks, "bolt") ? 2 : 1) * all,
    burn: force * 0.7 * (1 + lv("fireHot") * 0.6) * all,
    burnShare: isMaster(perks, "fire") ? 0.15 : 0,
    shatter: force * 1.2 * lv("shatter") * 0.4 * all,
    boss: 1 + lv("hunter") * 0.6,
    reach: isMaster(perks, "bomb") ? 2 : 1,
    chain: hasSet(perks, "bomb"),
    diagonal: hasSet(perks, "bolt"),
    kindle: hasSet(perks, "fire") ? 1.5 : 1,
    balls: isMaster(perks, "ball") ? 1.4 : hasSet(perks, "ball") ? 1.15 : 1,
  };
}

export function createShot(game: Game, angle: number) {
  const cells = game.cells.map((cell) => cell && { ...cell });
  let boss = game.boss && { ...game.boss };
  const balls: Ball[] = [];
  const events: ShotEvent[] = [];
  let perks = [...game.perks];
  let stats = statsOf(perks, game.round);
  const lv = (id: PerkId) => lvOf(perks, id);

  let { level, xp, wall } = game;
  /** 아직 고르지 않은 강화. true 는 보스를 잡고 받은 전설 */
  const waiting: boolean[] = [];
  let pick: { cards: number[]; legend: boolean } | null = null;

  let queue = Math.round(game.balls * stats.balls);
  // 공이 많아도 4초 안에는 모두 나간다
  const gap = Math.min(0.075, 4 / queue);
  let meteors = lv("meteor") * 3;
  let storms = lv("storm") * 3;
  let nuke = lv("nuke") > 0;
  let time = 0;
  let nextAt = 0;
  let skyAt = 0.25;
  let landing: number | null = null;
  let gained = 0;
  let broken = 0;
  let slain = 0;
  let hits = 0;
  let recalled = false;
  let burned = false;

  /** 소수점은 확률로 올린다 */
  const roll = (amount: number) => Math.floor(amount) + (Math.random() < amount % 1 ? 1 : 0);

  const openPick = () => {
    while (!pick && waiting.length) {
      const legend = waiting.shift() === true;
      const cards = rollPerks(perks, legend);
      if (cards.length) pick = { cards, legend };
    }
  };

  const earn = (amount: number) => {
    xp += amount;
    while (xp >= xpFor(level)) {
      xp -= xpFor(level);
      level++;
      waiting.push(false);
      events.push({ type: "level", level });
    }
    openPick();
  };

  const hurtBoss = (amount: number) => {
    if (!boss) return;
    boss.hp -= Math.max(1, roll(amount * stats.boss));
    if (boss.hp > 0) return;
    events.push({ type: "bossBreak", boss });
    boss = null;
    slain++;
    waiting.push(true);
    earn(BOSS_XP);
    openPick();
  };

  /** 여러 칸을 한꺼번에. 보스는 몇 칸이 겹쳐도 한 번만 맞는다 */
  const hurtArea = (targets: number[], amount: number, detonate = false) => {
    const struck = targets.some((index) => covers(boss, index));
    for (const index of targets) damage(index, detonate && cells[index]?.kind === "bomb" ? cells[index].hp : amount);
    if (struck) hurtBoss(amount * 1.5);
  };

  const around = (index: number, reach: number, corners: boolean) => {
    const list: number[] = [];
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const col = (index % COLS) + dx;
        const row = rowOf(index) + dy;
        if ((corners || !dx || !dy) && (dx || dy) && col >= 0 && col < COLS && row >= 0 && row < ROWS) list.push(row * COLS + col);
      }
    }
    return list;
  };

  const blast = (index: number, type: "blast" | "meteor", times = 1) => {
    const x = (index % COLS) + 0.5;
    const y = rowOf(index) + 0.5;
    const reach = times > 1 ? 2 : stats.reach;
    events.push(type === "meteor" ? { type, x, y } : { type, x, y, big: reach > 1 });
    hurtArea([index, ...around(index, reach, true)], stats.blast * times, stats.chain);
  };

  const strike = (index: number) => {
    const col = index % COLS;
    const row = rowOf(index);
    events.push({ type: "bolt", x: col + 0.5, y: row + 0.5 });
    const line = cells.map((_, i) => i).filter((i) => {
      const dx = Math.abs((i % COLS) - col);
      const dy = Math.abs(rowOf(i) - row);
      return !dx || !dy || (stats.diagonal && dx === dy);
    });
    hurtArea(line, stats.bolt);
  };

  const freeze = (count: number) => {
    const warm = cells.map((_, i) => i).filter((i) => isBrick(cells[i]) && !cells[i]?.frost);
    for (const index of shuffle(warm).slice(0, count)) {
      const cell = cells[index];
      if (cell) cell.frost = true;
      events.push({ type: "freeze", index });
    }
  };
  freeze(lv("zero") * 4);

  function damage(index: number, amount: number) {
    const cell = cells[index];
    if (!isBrick(cell)) return;
    cell.hp -= Math.max(1, roll(amount * (cell.frost ? 1.6 : 1)));
    if (cell.hp > 0) return;
    cells[index] = null;
    broken++;
    events.push({ type: "break", index, kind: cell.kind, frost: cell.frost === true });
    if (traitOf(cell, perks) === "splitter") {
      const free = around(index, 1, true).filter((i) => !cells[i] && rowOf(i) >= 1 && rowOf(i) < ROWS - 2 && !covers(boss, i));
      for (const i of shuffle(free).slice(0, 2)) {
        cells[i] = { kind: "brick", hp: Math.ceil(hpAt(game.round) * 0.3) };
        events.push({ type: "spawn", index: i });
      }
    }
    earn(cell.trait ? 2 : 1);
    if (cell.frost && lv("shatter")) hurtArea(around(index, 1, false), stats.shatter);
    if (cell.kind === "bomb") blast(index, "blast");
    if (cell.kind === "bolt") strike(index);
  }

  /** 맞힐 때 가끔 터지는 폭발과 번개 */
  const extra = (index: number) => {
    if (nuke) {
      nuke = false;
      blast(index, "blast", lv("nuke") * 4);
    }
    if (Math.random() < lv("bombBall") * 0.01) blast(index, "blast");
    if (Math.random() < lv("boltBall") * 0.01) strike(index);
  };

  const hitBoss = (ball: Ball, target: Boss) => {
    const { nx, ny } = contact;
    const side = Math.abs(nx) > Math.abs(ny) ? (nx < 0 ? "left" : "right") : ny > 0 ? "bottom" : null;
    const blocked = side !== null && side === target.shield;
    const crit = !blocked && Math.random() < stats.crit;
    events.push({ type: "bossHit", x: ball.x, y: ball.y, crit, blocked });
    if (blocked) return;
    if (Math.random() < lv("fire") * 0.14) target.burn = true;
    hurtBoss(stats.ball * (crit ? stats.critPower : 1));
    extra(clamp(Math.floor(ball.y), 0, ROWS - 1) * COLS + clamp(Math.floor(ball.x), 0, COLS - 1));
  };

  const hitBrick = (ball: Ball, index: number, vx: number, vy: number) => {
    const cell = cells[index];
    if (!cell) return;
    const crit = Math.random() < stats.crit;
    events.push({ type: "hit", index, x: ball.x, y: ball.y, crit });
    if (Math.random() < lv("fire") * 0.14) cell.burn = true;
    if (Math.random() < lv("frost") * 0.1) cell.frost = true;
    const armor = traitOf(cell, perks) === "armor" ? 0.5 : 1;
    damage(index, stats.ball * armor * (crit ? stats.critPower : 1) * (cell.burn ? stats.kindle : 1));
    if (cells[index] !== cell && Math.random() < lv("pierce") * 0.5) {
      ball.vx = vx;
      ball.vy = vy;
    }
    extra(index);
  };

  /** 벽에 튕긴 공을 가장 가까운 벽돌이나 보스 쪽으로 돌린다 */
  const home = (ball: Ball) => {
    let near = Infinity;
    let tx = 0;
    let ty = 0;
    const look = (x: number, y: number) => {
      const distance = Math.hypot(x - ball.x, y - ball.y);
      if (distance >= near) return;
      near = distance;
      tx = x;
      ty = y;
    };
    cells.forEach((cell, i) => isBrick(cell) && look((i % COLS) + 0.5, rowOf(i) + 0.5));
    if (boss) look(boss.x + 1, boss.y + 1);
    if (near === Infinity) return;
    ball.vx = ((tx - ball.x) / near) * SPEED;
    ball.vy = ((ty - ball.y) / near) * SPEED;
  };

  /** 날아다니는 공을 모두 떨어뜨린다 */
  const recall = () => {
    recalled = true;
    queue = 0;
    for (const ball of balls) {
      ball.ghost = true;
      ball.vx = 0;
      ball.vy = SPEED * 2;
    }
  };

  return {
    cells,
    balls,
    /** 화면이 읽고 비운다 */
    events,
    get boss() { return boss; },
    get queue() { return queue; },
    get hits() { return hits; },
    get landing() { return landing; },
    get perks() { return perks; },
    get level() { return level; },
    get xp() { return xp; },
    get wall() { return wall; },
    /** 레벨이 올라 고를 차례. 고를 때까지 모든 것이 멈춘다 */
    get pick() { return pick; },
    get done() { return !pick && queue === 0 && balls.length === 0 && meteors === 0 && storms === 0; },
    choose(index: number) {
      if (!pick?.cards.includes(index)) return;
      pick = null;
      perks = perks.map((value, i) => (i === index ? value + 1 : value));
      stats = statsOf(perks, game.round);
      const { id } = PERKS[index];
      const flying = !recalled && !burned;
      if (id === "balls" || id === "gold") {
        const more = id === "gold" ? 15 : 4;
        gained += more;
        // 새 공은 이번 턴에도 바로 나간다
        if (flying) {
          queue += more;
          nextAt = Math.max(nextAt, time);
        }
      }
      if (id === "wallHp") wall += 25;
      if (id === "fortress") wall = wallMax(perks);
      if (id === "zero") freeze(4);
      if (id === "nuke") nuke = true;
      if (flying && id === "meteor") meteors += 3;
      if (flying && id === "storm") storms += 3;
      skyAt = Math.max(skyAt, time + 0.1);
      if (id === "sweep") {
        const bottom = cells.reduce((max, cell, i) => (isBrick(cell) ? Math.max(max, rowOf(i)) : max), 0);
        cells.forEach((cell, i) => {
          if (!isBrick(cell) || rowOf(i) <= bottom - 2) return;
          cells[i] = null;
          events.push({ type: "swept", index: i });
        });
      }
      openPick();
    },
    step() {
      if (pick) return;
      time += STEP;
      if (time > FLY_MAX) recall();
      while (queue > 0 && time >= nextAt) {
        balls.push(launch(game.x, angle, stats.radius));
        queue--;
        nextAt += gap;
      }
      if (meteors + storms > 0 && time >= skyAt) {
        const targets = cells.map((_, i) => i).filter((i) => isBrick(cells[i]) || covers(boss, i));
        skyAt += 0.14;
        if (!targets.length) meteors = storms = 0;
        else if (meteors > 0) {
          meteors--;
          blast(pickOne(targets), "meteor");
        } else {
          storms--;
          strike(pickOne(targets));
        }
      }
      for (let i = balls.length - 1; i >= 0; i--) {
        const ball = balls[i];
        const { vx, vy } = ball;
        ball.x += vx * STEP;
        ball.y += vy * STEP;
        if (!ball.ghost) {
          const code = bounce(ball, cells, boss, stats.radius);
          if (code >= 0) {
            hits++;
            if (ball.fresh && Math.random() < lv("split") * 0.15) {
              balls.push({ ...ball, vx: -ball.vx, fresh: false });
              events.push({ type: "split", x: ball.x, y: ball.y });
            }
            ball.fresh = false;
            if (code === BOSS_HIT && boss) hitBoss(ball, boss);
            else hitBrick(ball, code, vx, vy);
          } else if (contact.wall && Math.random() < lv("homing") * 0.25) home(ball);
          const at = Math.floor(ball.y) * COLS + Math.floor(ball.x);
          if (cells[at]?.kind === "ball" &&
            Math.hypot(ball.x - (at % COLS) - 0.5, ball.y - Math.floor(ball.y) - 0.5) < ITEM_RADIUS + stats.radius) {
            cells[at] = null;
            gained++;
            events.push({ type: "item", index: at });
          }
        }
        if (ball.vy > 0 && ball.y >= ROWS - stats.radius) {
          if (!ball.ghost && !ball.bounced && Math.random() < lv("rebound") * 0.16) {
            ball.bounced = true;
            ball.y = ROWS - stats.radius;
            ball.vy = -ball.vy;
            events.push({ type: "rebound", x: ball.x, y: ball.y });
            continue;
          }
          landing ??= clamp(ball.x, stats.radius, COLS - stats.radius);
          balls[i] = balls[balls.length - 1];
          balls.pop();
        }
      }
    },
    recall,
    /** 공이 다 떨어진 뒤 불붙은 벽돌이 탄다. 탄 벽돌이 있으면 true */
    burn() {
      burned = true;
      const burning = cells.map((_, i) => i).filter((i) => isBrick(cells[i]) && cells[i]?.burn);
      for (const index of burning) {
        events.push({ type: "burn", index });
        for (const next of around(index, 1, false)) {
          const cell = cells[next];
          if (isBrick(cell) && Math.random() < lv("fireSpread") * 0.25) cell.burn = true;
        }
        damage(index, stats.burn + (cells[index]?.hp ?? 0) * stats.burnShare);
      }
      if (boss?.burn) {
        events.push({ type: "bossBurn", boss });
        hurtBoss(stats.burn * 4 + boss.hp * stats.burnShare * 0.5);
        return true;
      }
      return burning.length > 0;
    },
    /** 다음 라운드 */
    settle() {
      const cleared = !cells.some(isBrick) && !boss;
      const turn = endTurn({
        ...game, cells, boss, perks, level, xp, wall, round: game.round + 1, x: landing ?? game.x,
        broken: game.broken + broken, slain: game.slain + slain, balls: game.balls + gained + (cleared ? CLEAR_BONUS : 0),
      });
      return { ...turn, cleared };
    },
  };
}
