import { shuffle } from "../../lib/shuffle";

/** 벽돌깨기 규칙과 공의 움직임. 화면을 모르는 계산만 둔다. 길이 단위는 벽돌 한 칸 */

export const COLS = 7;
/** 맨 윗줄은 비워 두고, 벽돌이 마지막 줄에 닿으면 끝난다 */
export const ROWS = 10;
export const RADIUS = 0.13;
export const STEP = 1 / 240;
const SPEED = 13;
const ITEM_RADIUS = 0.3;
/** 옆으로만 튕기는 공이 없도록 세로 속도를 이만큼은 남긴다 */
const MIN_VY = 0.1;
/** 이보다 오래 날면 1초마다 피해가 1씩 커진다. 좁은 틈에 갇힌 공도 곧 빠져나온다 */
const HEAT_AFTER = 10;
export const MIN_ANGLE = 0.17;
export const PICK_EVERY = 10;
const CRIT = 5;
export const CLEAR_BONUS = 3;
const PERK_BALLS = 8;
const START_BALLS = 5;
/** 라운드가 오를수록 공이 느는 것보다 조금 빠르게 단단해진다 */
export const hpAt = (round: number) => Math.ceil(round * (1 + round / 42));

export type Kind = "brick" | "bomb" | "bolt" | "ball";
export type Cell = { kind: Kind; hp: number } | null;

export const PERKS = [
  { id: "balls", name: "공 추가", max: 99, effect: () => `공이 바로 ${PERK_BALLS}개 늘어요` },
  { id: "crit", name: "치명타", max: 6, effect: (lv: number) => `${lv * 5}% 확률로 피해 ×${CRIT}` },
  { id: "split", name: "분열", max: 6, effect: (lv: number) => `첫 벽돌에서 ${lv * 10}% 확률로 공이 둘로` },
  { id: "bomb", name: "폭탄 강화", max: 5, effect: (lv: number) => `폭탄이 자주 나오고 피해 +${lv * 50}%` },
  { id: "bolt", name: "번개 강화", max: 5, effect: (lv: number) => `번개가 자주 나오고 피해 +${lv * 50}%` },
  { id: "sweep", name: "긴급 청소", max: 99, effect: () => "아래쪽 벽돌 세 줄을 지금 지워요" },
] as const;
export type PerkId = (typeof PERKS)[number]["id"];

export type Game = {
  round: number;
  balls: number;
  /** 공을 쏘는 자리 */
  x: number;
  cells: Cell[];
  perks: number[];
  broken: number;
  /** 고를 수 있는 능력(PERKS 의 번호). 고르기 전에는 쏠 수 없다 */
  pick: number[] | null;
  over: boolean;
};

const perkOf = (game: Game, id: PerkId) => game.perks[PERKS.findIndex((perk) => perk.id === id)];
export const isBrick = (cell: Cell): cell is NonNullable<Cell> => cell !== null && cell.kind !== "ball";

/** 새로 내려오는 줄. 공 하나는 반드시 섞여 있다 */
function newRow(game: Game): Cell[] {
  const { round } = game;
  const count = Math.min(COLS - 1, 2 + Math.floor(Math.random() * 3) + (Math.random() < round / 60 ? 1 : 0) - (round < 8 ? 1 : 0));
  const row: Cell[] = Array.from({ length: COLS }, (_, i) => {
    if (i === 0) return { kind: "ball", hp: 1 };
    if (i > count) return null;
    const hp = hpAt(round);
    const roll = Math.random();
    const bomb = round < 4 ? 0 : 0.07 + perkOf(game, "bomb") * 0.03;
    const bolt = round < 7 ? 0 : 0.06 + perkOf(game, "bolt") * 0.03;
    const kind = roll < bomb ? "bomb" : roll < bomb + bolt ? "bolt" : "brick";
    return { kind, hp: kind === "brick" && Math.random() < Math.min(0.2, round / 100) ? hp * 2 : hp };
  });
  return shuffle(row);
}

/** 모두 한 줄 내리고 맨 위에 새 줄을 놓는다. 바닥까지 온 공은 주운 것으로 친다 */
function descend(game: Game): Game {
  const cells: Cell[] = Array(COLS * ROWS).fill(null);
  let { balls } = game;
  let over = false;
  game.cells.forEach((cell, i) => {
    const next = i + COLS;
    if (!cell) return;
    if (next < COLS * (ROWS - 1)) cells[next] = cell;
    else if (cell.kind === "ball") balls++;
    else {
      over = true;
      if (next < cells.length) cells[next] = cell;
    }
  });
  newRow(game).forEach((cell, i) => (cells[COLS + i] = cell));
  return { ...game, cells, balls, over };
}

export const newGame = (): Game =>
  descend({
    round: 1, balls: START_BALLS, x: COLS / 2, cells: Array(COLS * ROWS).fill(null),
    perks: PERKS.map(() => 0), broken: 0, pick: null, over: false,
  });

export function choose(game: Game, index: number): Game {
  if (!game.pick?.includes(index)) return game;
  const id = PERKS[index].id;
  const next = { ...game, pick: null, perks: game.perks.map((lv, i) => (i === index ? lv + 1 : lv)) };
  if (id === "balls") next.balls += PERK_BALLS;
  if (id === "sweep") {
    const bottom = game.cells.reduce((max, cell, i) => (isBrick(cell) ? Math.max(max, Math.floor(i / COLS)) : max), 0);
    next.cells = game.cells.map((cell, i) => (isBrick(cell) && Math.floor(i / COLS) > bottom - 3 ? null : cell));
  }
  return next;
}

/* ── 한 번 쏘기 ── */

export type Ball = { x: number; y: number; vx: number; vy: number; fresh: boolean; ghost: boolean };

export type ShotEvent =
  | { type: "hit"; index: number; x: number; y: number; crit: boolean }
  | { type: "break"; index: number; kind: Kind; hp: number }
  | { type: "item"; index: number }
  | { type: "split" | "land"; x: number; y: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** 벽에 튕기고, 가장 가까운 벽돌 하나에 튕긴다. 부딪힌 칸 번호를 돌려준다(-1 이면 없음) */
function bounce(ball: Ball, cells: Cell[]) {
  if (ball.x < RADIUS) {
    ball.x = RADIUS;
    ball.vx = Math.abs(ball.vx);
  } else if (ball.x > COLS - RADIUS) {
    ball.x = COLS - RADIUS;
    ball.vx = -Math.abs(ball.vx);
  }
  if (ball.y < RADIUS) {
    ball.y = RADIUS;
    ball.vy = Math.abs(ball.vy);
  }
  let hit = -1;
  let best = RADIUS;
  let nx = 0;
  let ny = 0;
  const col = Math.floor(ball.x);
  const row = Math.floor(ball.y);
  for (let r = Math.max(0, row - 1); r <= Math.min(ROWS - 1, row + 1); r++) {
    for (let c = Math.max(0, col - 1); c <= Math.min(COLS - 1, col + 1); c++) {
      if (!isBrick(cells[r * COLS + c])) continue;
      const dx = ball.x - clamp(ball.x, c, c + 1);
      const dy = ball.y - clamp(ball.y, r, r + 1);
      const distance = Math.hypot(dx, dy);
      if (distance >= best) continue;
      best = distance;
      hit = r * COLS + c;
      if (distance > 1e-6) {
        nx = dx / distance;
        ny = dy / distance;
      } else {
        // 안으로 파고들었으면 온 방향으로 되돌린다
        const speed = Math.hypot(ball.vx, ball.vy);
        nx = -ball.vx / speed;
        ny = -ball.vy / speed;
      }
    }
  }
  if (hit < 0) return -1;
  ball.x += nx * (RADIUS - best);
  ball.y += ny * (RADIUS - best);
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

const launch = (x: number, angle: number): Ball => ({
  x, y: ROWS - RADIUS, vx: Math.cos(angle) * SPEED, vy: -Math.sin(angle) * SPEED, fresh: true, ghost: false,
});

/** 조준선. 첫 벽돌에 부딪힌 뒤 조금 더 간 곳까지 */
export function trace(game: Game, angle: number) {
  const ball = launch(game.x, angle);
  const points = [{ x: ball.x, y: ball.y }];
  let left = 1.6 * ROWS;
  let hit: { x: number; y: number } | null = null;
  while (left > 0) {
    const { vx, vy } = ball;
    ball.x += vx * STEP;
    ball.y += vy * STEP;
    left -= SPEED * STEP;
    const index = bounce(ball, game.cells);
    if (index >= 0 && !hit) {
      hit = { x: ball.x, y: ball.y };
      left = Math.min(left, 1.3);
    }
    if (vx !== ball.vx || vy !== ball.vy) points.push({ x: ball.x, y: ball.y });
    if (ball.y > ROWS - RADIUS) break;
  }
  points.push({ x: ball.x, y: ball.y });
  return { points, hit };
}

export type Shot = ReturnType<typeof createShot>;

export function createShot(game: Game, angle: number) {
  const cells = game.cells.map((cell) => cell && { ...cell });
  const balls: Ball[] = [];
  const events: ShotEvent[] = [];
  const crit = perkOf(game, "crit") * 0.05;
  const split = perkOf(game, "split") * 0.1;
  const blast = Math.ceil(hpAt(game.round) * (1 + perkOf(game, "bomb") * 0.5));
  const shock = Math.ceil(hpAt(game.round) * 0.6 * (1 + perkOf(game, "bolt") * 0.5));
  // 공이 많아도 4초 안에는 모두 나간다
  const gap = Math.min(0.075, 4 / game.balls);
  let queue = game.balls;
  let time = 0;
  let nextAt = 0;
  let landing: number | null = null;
  let gained = 0;
  let broken = 0;
  let hits = 0;

  const damage = (index: number, amount: number) => {
    const cell = cells[index];
    if (!isBrick(cell)) return;
    cell.hp -= amount;
    if (cell.hp > 0) return;
    cells[index] = null;
    broken++;
    const { kind } = cell;
    events.push({ type: "break", index, kind, hp: cell.hp });
    const row = Math.floor(index / COLS);
    const col = index % COLS;
    if (kind === "bomb") {
      for (let r = Math.max(0, row - 1); r <= Math.min(ROWS - 1, row + 1); r++) {
        for (let c = Math.max(0, col - 1); c <= Math.min(COLS - 1, col + 1); c++) damage(r * COLS + c, blast);
      }
    } else if (kind === "bolt") {
      for (let c = 0; c < COLS; c++) damage(row * COLS + c, shock);
      for (let r = 0; r < ROWS; r++) damage(r * COLS + col, shock);
    }
  };

  return {
    cells,
    balls,
    /** 화면이 읽고 비운다 */
    events,
    get queue() { return queue; },
    get hits() { return hits; },
    get landing() { return landing; },
    get done() { return queue === 0 && balls.length === 0; },
    step() {
      time += STEP;
      while (queue > 0 && time >= nextAt) {
        balls.push(launch(game.x, angle));
        queue--;
        nextAt += gap;
      }
      for (let i = balls.length - 1; i >= 0; i--) {
        const ball = balls[i];
        ball.x += ball.vx * STEP;
        ball.y += ball.vy * STEP;
        if (!ball.ghost) {
          const index = bounce(ball, cells);
          if (index >= 0) {
            hits++;
            const strong = Math.random() < crit;
            events.push({ type: "hit", index, x: ball.x, y: ball.y, crit: strong });
            damage(index, (strong ? CRIT : 1) * (1 + Math.max(0, Math.floor(time - HEAT_AFTER))));
            if (ball.fresh && Math.random() < split) {
              balls.push({ ...ball, vx: -ball.vx, fresh: false });
              events.push({ type: "split", x: ball.x, y: ball.y });
            }
            ball.fresh = false;
          }
          const at = Math.floor(ball.y) * COLS + Math.floor(ball.x);
          if (cells[at]?.kind === "ball" &&
            Math.hypot(ball.x - (at % COLS) - 0.5, ball.y - Math.floor(ball.y) - 0.5) < ITEM_RADIUS + RADIUS) {
            cells[at] = null;
            gained++;
            events.push({ type: "item", index: at });
          }
        }
        if (ball.vy > 0 && ball.y >= ROWS - RADIUS) {
          landing ??= clamp(ball.x, RADIUS, COLS - RADIUS);
          events.push({ type: "land", x: ball.x, y: ROWS - RADIUS });
          balls[i] = balls[balls.length - 1];
          balls.pop();
        }
      }
    },
    /** 날아다니는 공을 모두 떨어뜨린다 */
    recall() {
      queue = 0;
      for (const ball of balls) {
        ball.ghost = true;
        ball.vx = 0;
        ball.vy = SPEED * 2;
      }
    },
    /** 다 떨어진 뒤의 다음 라운드 */
    settle(): { game: Game; cleared: boolean } {
      const cleared = !cells.some(isBrick);
      const round = game.round + 1;
      const next = descend({
        ...game, cells, round, x: landing ?? game.x, broken: game.broken + broken,
        balls: game.balls + gained + (cleared ? CLEAR_BONUS : 0),
      });
      if (!next.over && round % PICK_EVERY === 0) {
        next.pick = shuffle(PERKS.map((_, i) => i).filter((i) => game.perks[i] < PERKS[i].max)).slice(0, 3);
      }
      return { game: next, cleared };
    },
  };
}

/* ── 저장. 쏘기 전 상태를 남겨 껐다 켜도 그 라운드부터 이어진다 ── */

export const BRICK_KEY = "jgb-brick-save";
export type BrickSave = { game: Game; best: number };

const whole = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? clamp(Math.floor(value), min, max) : min;

export function readBrick(): BrickSave {
  try {
    const saved = JSON.parse(localStorage.getItem(BRICK_KEY) ?? "null") as BrickSave | null;
    const best = whole(saved?.best, 0, 1e6);
    const game = saved?.game;
    if (!game || game.over || !Array.isArray(game.cells) || game.cells.length !== COLS * ROWS) return { game: newGame(), best };
    const pick = Array.isArray(game.pick) ? game.pick.filter((i) => Number.isInteger(i) && i >= 0 && i < PERKS.length) : [];
    return {
      best,
      game: {
        round: whole(game.round, 1, 1e6),
        balls: whole(game.balls, 1, 1e5),
        x: typeof game.x === "number" && Number.isFinite(game.x) ? clamp(game.x, RADIUS, COLS - RADIUS) : COLS / 2,
        cells: game.cells.map((cell) =>
          cell && ["brick", "bomb", "bolt", "ball"].includes(cell.kind) ? { kind: cell.kind, hp: whole(cell.hp, 1, 1e7) } : null),
        perks: PERKS.map((perk, i) => whole(game.perks?.[i], 0, perk.max)),
        broken: whole(game.broken, 0, 1e9),
        pick: pick.length ? pick : null,
        over: false,
      },
    };
  } catch {
    return { game: newGame(), best: 0 };
  }
}

export function writeBrick(save: BrickSave) {
  try {
    localStorage.setItem(BRICK_KEY, JSON.stringify(save));
  } catch {
    // 저장할 수 없는 환경에서도 게임은 계속한다
  }
}
