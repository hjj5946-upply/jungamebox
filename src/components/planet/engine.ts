import planck from "planck-js";
import { safeDestroy } from "../../lib/physics";

/**
 * 행성 합치기의 규칙과 물리. 화면을 모르는 계산만 둔다.
 *
 * 가운데가 (0, 0) 이고 y 는 아래로 커진다. 모든 것이 가운데로 끌려간다.
 * 고정 시간 간격으로만 계산하므로 화면 주사율에 따라 결과가 달라지지 않는다.
 */

/** 실제 지름이 작은 것부터. r 은 게임 속 반지름 */
export const PLANETS = [
  { name: "운석", r: 0.28 },
  { name: "달", r: 0.36 },
  { name: "수성", r: 0.47 },
  { name: "화성", r: 0.6 },
  { name: "금성", r: 0.74 },
  { name: "지구", r: 0.9 },
  { name: "해왕성", r: 1.1 },
  { name: "토성", r: 1.31 },
  { name: "목성", r: 1.55 },
  { name: "태양", r: 1.82 },
] as const;
export const SUN = PLANETS.length - 1;
/** 태양 둘이 합쳐지면 블랙홀이 된다. 도감에서는 태양 다음 번호 */
export const HOLE = PLANETS.length;
/** 혜성은 닿은 천체를 한 단계 키우고 사라진다 */
export const COMET = -1;
const COMET_R = 0.32;

export const STEP = 1 / 120;
/** 이 원 밖에 오래 머무르는 천체가 있으면 끝난다 */
export const LIMIT = 4.25;
/** 쏘는 자리가 도는 궤도 */
export const ORBIT = 4.85;
const PULL = 15;
const SHOT_SPEED = 9;
/** 쏜 것이 자리를 잡을 때까지는 선 밖에 있어도 봐준다(초) */
const GRACE = 1.3;
export const OUT_SECONDS = 2.2;
export const RELOAD = 0.42;
const CHAIN_SECONDS = 0.7;
export const GAUGE_MAX = 60;
export const COMET_MAX = 3;
export const HOLE_SECONDS = 2.8;
/** 유성우가 오기까지 쏘는 수. 블랙홀을 만들 때마다 잦아진다 */
const showerGap = (holes: number) => Math.max(14, 28 - holes * 4);
const SHOWER_COUNT = 6;
/** 쏘는 천체가 나올 비중. 다섯째까지만 나온다 */
const WEIGHTS = [30, 28, 20, 14, 8];

export const radiusOf = (tier: number) => (tier === COMET ? COMET_R : PLANETS[tier].r);
/** 합쳐져 만들어진 천체의 점수 */
const pointsOf = (tier: number) => (tier * (tier + 1) * 10) / 2;
export const chainRate = (chain: number) => Math.min(5, 1 + (chain - 1) * 0.5);

export type Star = {
  id: number;
  tier: number;
  body: planck.Body;
  age: number;
  /** 선 밖에 머문 시간 */
  out: number;
  /** 쏘아 넣은 것이 아니라 합쳐져 태어났다 */
  born: boolean;
  dead: boolean;
};
/** 블랙홀에 빨려 드는 천체 */
export type Debris = { tier: number; x: number; y: number; size: number };
export type PlanetEvent =
  | { type: "merge"; tier: number; x: number; y: number; chain: number; points: number }
  | { type: "comet"; tier: number; x: number; y: number }
  | { type: "bump"; id: number; power: number; x: number; y: number }
  | { type: "hole" | "bang"; x: number; y: number; points: number }
  | { type: "absorb"; tier: number; x: number; y: number }
  | { type: "charge" | "shower" | "over" };

/** 껐다 켜도 이어지게 남기는 값 */
export type PlanetSnapshot = {
  stars: { tier: number; x: number; y: number; angle: number }[];
  score: number; current: number; next: number; gauge: number; comets: number; shots: number; holes: number; top: number; showerIn: number;
};

const rollTier = (shots: number) => {
  // 처음 몇 개는 작은 것만 나와 자리를 잡기 쉽다
  const weights = shots < 4 ? WEIGHTS.slice(0, 3) : WEIGHTS;
  let roll = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
  return Math.max(0, weights.findIndex((weight) => (roll -= weight) < 0));
};

export type PlanetEngine = ReturnType<typeof createEngine>;

export function createEngine(saved: PlanetSnapshot | null) {
  const world = new planck.World({ gravity: planck.Vec2(0, 0) });
  let stars: Star[] = [];
  let debris: Debris[] = [];
  const events: PlanetEvent[] = [];
  let pairs: [Star, Star][] = [];
  let nextId = 1;
  let score = saved?.score ?? 0;
  let shots = saved?.shots ?? 0;
  let current = saved?.current ?? rollTier(0);
  let next = saved?.next ?? rollTier(0);
  let gauge = saved?.gauge ?? 0;
  let comets = saved?.comets ?? 1;
  let holes = saved?.holes ?? 0;
  let top = saved?.top ?? 0;
  let hole: { x: number; y: number; age: number } | null = null;
  let chain = 0;
  let sinceMerge = 9;
  let reload = 0;
  let over = false;
  let showerIn = saved?.showerIn ?? showerGap(0);

  const add = (tier: number, x: number, y: number, vx = 0, vy = 0, born = false): Star => {
    const body = world.createBody({ type: "dynamic", position: planck.Vec2(x, y), linearDamping: 0.5, angularDamping: 0.9, bullet: !born });
    body.createFixture(planck.Circle(radiusOf(tier)), { density: 1, friction: 0.35, restitution: 0.15 });
    body.setLinearVelocity(planck.Vec2(vx, vy));
    const star: Star = { id: nextId++, tier, body, age: 0, out: 0, born, dead: false };
    body.setUserData(star);
    stars.push(star);
    if (tier > top) top = tier;
    return star;
  };

  const remove = (star: Star) => {
    star.dead = true;
    safeDestroy(world, star.body);
  };

  for (const { tier, x, y, angle } of saved?.stars ?? []) add(tier, x, y, 0, 0, true).body.setAngle(angle);

  world.on("begin-contact", (contact) => {
    const a = contact.getFixtureA().getBody().getUserData() as Star;
    const b = contact.getFixtureB().getBody().getUserData() as Star;
    if ((a.tier === b.tier && a.tier !== COMET) || (a.tier === COMET) !== (b.tier === COMET)) pairs.push([a, b]);
  });
  world.on("post-solve", (contact, impulse) => {
    const power = impulse.normalImpulses[0] ?? 0;
    if (power < 1.2 || events.length > 80) return;
    for (const fixture of [contact.getFixtureA(), contact.getFixtureB()]) {
      const star = fixture.getBody().getUserData() as Star;
      const at = star.body.getPosition();
      events.push({ type: "bump", id: star.id, power: power / star.body.getMass(), x: at.x, y: at.y });
    }
  });

  const charge = (amount: number) => {
    if (comets >= COMET_MAX) return;
    gauge += amount;
    if (gauge < GAUGE_MAX) return;
    comets++;
    gauge = comets >= COMET_MAX ? 0 : gauge - GAUGE_MAX;
    events.push({ type: "charge" });
  };

  /** 태양 둘이 합쳐졌다. 남은 천체를 모두 물리에서 떼어 소용돌이로 끌어들인다 */
  const collapse = (x: number, y: number) => {
    hole = { x, y, age: 0 };
    holes++;
    top = HOLE;
    const points = 1000;
    score += points;
    events.push({ type: "hole", x, y, points });
    debris = stars.filter((star) => !star.dead).map((star) => {
      const at = star.body.getPosition();
      return { tier: star.tier, x: at.x, y: at.y, size: 1 };
    });
    for (const star of stars) if (!star.dead) remove(star);
    stars = [];
    pairs = [];
  };

  /** 새 천체가 부풀며 둘레를 살짝 밀어낸다 */
  const push = (x: number, y: number, reach: number) => {
    for (const star of stars) {
      if (star.dead) continue;
      const at = star.body.getPosition();
      const far = Math.hypot(at.x - x, at.y - y) || 1;
      if (far > reach + radiusOf(star.tier)) continue;
      const v = star.body.getLinearVelocity();
      star.body.setLinearVelocity(planck.Vec2(v.x + ((at.x - x) / far) * 1.3, v.y + ((at.y - y) / far) * 1.3));
    }
  };

  const merge = (a: Star, b: Star) => {
    const pa = a.body.getPosition();
    const pb = b.body.getPosition();
    const va = a.body.getLinearVelocity();
    const vb = b.body.getLinearVelocity();
    const comet = a.tier === COMET || b.tier === COMET;
    // 혜성은 닿은 천체가 그 자리에서 커지고, 같은 천체끼리는 가운데서 만난다
    const host = comet ? (a.tier === COMET ? b : a) : null;
    const at = host ? host.body.getPosition() : { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
    const { x, y } = at;
    const tier = Math.max(a.tier, b.tier) + 1;
    remove(a);
    remove(b);
    chain = sinceMerge < CHAIN_SECONDS ? chain + 1 : 1;
    sinceMerge = 0;
    if (tier > SUN) {
      collapse(x, y);
      return;
    }
    push(x, y, radiusOf(tier) + 0.4);
    add(tier, x, y, (va.x + vb.x) / 2, (va.y + vb.y) / 2, true);
    const points = Math.round(pointsOf(tier) * chainRate(chain));
    score += points;
    if (comet) events.push({ type: "comet", tier, x, y });
    else charge(tier);
    events.push({ type: "merge", tier, x, y, chain, points });
  };

  const stepHole = () => {
    if (!hole) return;
    hole.age += STEP;
    // 갈수록 세게 끌어당긴다. 마지막까지 남은 것도 끝나기 전에 모두 삼킨다
    const t = hole.age / HOLE_SECONDS;
    const pull = 0.6 + t * t * 9;
    for (let i = debris.length - 1; i >= 0; i--) {
      const item = debris[i];
      const dx = hole.x - item.x;
      const dy = hole.y - item.y;
      const far = Math.hypot(dx, dy);
      if (far < 0.35 || t > 0.94) {
        const points = Math.max(10, pointsOf(Math.max(0, item.tier)) * 2);
        score += points;
        events.push({ type: "absorb", tier: item.tier, x: item.x, y: item.y });
        debris.splice(i, 1);
        continue;
      }
      const swirl = pull * 1.3;
      item.x += ((dx / far) * pull - (dy / far) * swirl) * STEP;
      item.y += ((dy / far) * pull + (dx / far) * swirl) * STEP;
      item.size = Math.min(1, far / 1.6);
    }
    if (hole.age >= HOLE_SECONDS) {
      events.push({ type: "bang", x: hole.x, y: hole.y, points: 0 });
      hole = null;
    }
  };

  return {
    /** 화면이 읽고 비운다 */
    events,
    get stars() { return stars; },
    get debris() { return debris; },
    get hole() { return hole; },
    get score() { return score; },
    get current() { return current; },
    get next() { return next; },
    get gauge() { return gauge; },
    get comets() { return comets; },
    get holes() { return holes; },
    get top() { return top; },
    get shots() { return shots; },
    get over() { return over; },
    get ready() { return !over && !hole && reload <= 0; },
    /** 다음 유성우까지 남은 발 수 */
    get showerIn() { return showerIn; },

    launch(angle: number) {
      if (over || hole || reload > 0) return false;
      add(current, Math.cos(angle) * ORBIT, Math.sin(angle) * ORBIT, -Math.cos(angle) * SHOT_SPEED, -Math.sin(angle) * SHOT_SPEED);
      shots++;
      current = next;
      next = rollTier(shots);
      reload = RELOAD;
      if (--showerIn <= 0) {
        showerIn = showerGap(holes);
        // 사방에서 운석이 날아든다
        events.push({ type: "shower" });
        const turn = Math.random() * Math.PI * 2;
        for (let i = 0; i < SHOWER_COUNT; i++) {
          const way = turn + ((i + Math.random() * 0.5) / SHOWER_COUNT) * Math.PI * 2;
          const far = ORBIT + 1.5 + Math.random() * 2;
          add(Math.random() < 0.6 ? 0 : 1, Math.cos(way) * far, Math.sin(way) * far, -Math.cos(way) * 7, -Math.sin(way) * 7);
        }
      }
      return true;
    },

    /** 손에 든 천체를 혜성으로 바꾼다. 들고 있던 것은 다음 차례로 미룬다 */
    useComet() {
      if (over || comets <= 0 || current === COMET) return false;
      comets--;
      next = current;
      current = COMET;
      return true;
    },

    step() {
      reload = Math.max(0, reload - STEP);
      sinceMerge += STEP;
      if (hole) {
        stepHole();
        return;
      }
      for (const star of stars) {
        star.age += STEP;
        const at = star.body.getPosition();
        const far = Math.hypot(at.x, at.y);
        // 가운데에서는 힘을 줄여 떨리지 않게 한다. 끝나면 거꾸로 흩어진다
        const force = (over ? -5 : PULL * Math.min(1, far / 0.7)) * star.body.getMass();
        if (far > 1e-4) star.body.applyForceToCenter(planck.Vec2((-at.x / far) * force, (-at.y / far) * force), true);
        if (over) continue;
        const outside = far + radiusOf(star.tier) > LIMIT && (star.born || star.age > GRACE);
        star.out = outside ? star.out + STEP : Math.max(0, star.out - STEP * 2);
        if (star.out >= OUT_SECONDS) {
          over = true;
          events.push({ type: "over" });
        }
      }
      world.step(STEP, 8, 4);
      if (!pairs.length) return;
      const found = pairs;
      pairs = [];
      if (over) return;
      for (const [a, b] of found) if (!a.dead && !b.dead && !hole) merge(a, b);
      stars = stars.filter((star) => !star.dead);
    },

    snapshot(): PlanetSnapshot {
      const round = (value: number) => Math.round(value * 1000) / 1000;
      return {
        stars: stars.map(({ tier, body }) => {
          const at = body.getPosition();
          return { tier, x: round(at.x), y: round(at.y), angle: round(body.getAngle()) };
        }),
        score, current, next, gauge, comets, shots, holes, top, showerIn,
      };
    },
  };
}
