import { BOSS_SIZE, BOSSES, COLS, FOCUS_MAX, newGame, PATTERNS, ROWS, TRAITS, wallMax, type Boss, type Cell, type Game } from "./engine";
import { isRow, ZONES } from "./field";
import { PERKS } from "./perks";

/** 쏘기 전 상태를 남겨 껐다 켜도 그 라운드부터 이어진다 */

export const BRICK_KEY = "jgb-brick-run";
/** 강화와 보스가 없던 때의 저장. 규칙이 달라 이어서 할 수 없으므로 지운다 */
const OLD_KEY = "jgb-brick-save";

export type BrickSave = { game: Game; best: number };

const whole = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : min;

const readCell = (cell: Cell): Cell =>
  cell && ["brick", "bomb", "bolt", "chest", "pouch", "prism", "ball", "gate", "bumper", "heart", "arrow", "portal"].includes(cell.kind)
    ? { kind: cell.kind, hp: whole(cell.hp, 1, 1e12), max: cell.max === undefined ? undefined : whole(cell.max, 1, 1e12), trait: cell.trait && cell.trait in TRAITS ? cell.trait : undefined, burn: cell.burn === true, frost: cell.frost === true }
    : null;

const readBoss = (boss: Boss | null | undefined): Boss | null => {
  if (!boss || typeof boss !== "object") return null;
  const max = whole(boss.max, 1, 1e13);
  return {
    id: whole(boss.id, 0, 1e6), skin: whole(boss.skin, 0, BOSSES.length - 1), max, hp: whole(boss.hp, 1, max),
    x: whole(boss.x, 0, COLS - BOSS_SIZE), y: whole(boss.y, 1, ROWS - 1 - BOSS_SIZE),
    plan: Array.isArray(boss.plan) ? boss.plan.filter((name) => name in PATTERNS) : [],
    shield: ["left", "right", "bottom"].includes(boss.shield ?? "") ? boss.shield : null,
    burn: boss.burn === true, rage: boss.rage === true,
  };
};

export function readBrick(): BrickSave {
  try {
    localStorage.removeItem(OLD_KEY);
    const saved = JSON.parse(localStorage.getItem(BRICK_KEY) ?? "null") as BrickSave | null;
    const best = whole(saved?.best, 0, 1e6);
    const game = saved?.game;
    // 레벨이 없으면 규칙이 바뀌기 전의 판이다
    if (!game || game.over || typeof game.level !== "number" || !Array.isArray(game.cells) || game.cells.length !== COLS * ROWS) return { game: newGame(), best };
    const perks = PERKS.map((perk, i) => whole(game.perks?.[i], 0, perk.max));
    return {
      best,
      game: {
        round: whole(game.round, 1, 1e6),
        balls: whole(game.balls, 1, 1e5),
        x: typeof game.x === "number" && Number.isFinite(game.x) ? Math.min(COLS - 0.2, Math.max(0.2, game.x)) : COLS / 2,
        cells: game.cells.map(readCell),
        boss: readBoss(game.boss),
        perks,
        level: whole(game.level, 1, 1e5),
        xp: whole(game.xp, 0, 1e6),
        wall: whole(game.wall, 1, wallMax(perks)),
        broken: whole(game.broken, 0, 1e9),
        slain: whole(game.slain, 0, 1e6),
        over: false,
        zone: whole(game.zone, 0, ZONES.length - 1),
        form: -1,
        rows: Array.isArray(game.rows) ? game.rows.filter(isRow) : [],
        surgeAt: whole(game.surgeAt, 2, 1e6),
        focus: whole(game.focus, 0, FOCUS_MAX),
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
