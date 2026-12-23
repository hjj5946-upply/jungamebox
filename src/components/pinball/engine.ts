import planck from "planck-js";
import { safeDestroy } from "../../lib/physics";
import { shuffle } from "../../lib/shuffle";

/**
 * 핀볼룰렛의 물리와 규칙. 화면(캔버스)을 전혀 모른다.
 *
 * 좌표는 폭 10 의 세로로 긴 세계이고 y 는 아래로 커진다.
 * 고정 시간 간격으로만 계산하므로 화면 주사율에 따라 결과가 달라지지 않는다.
 */

export const WORLD_W = 10;
export const BALL_R = 0.24;
export const STEP = 1 / 120;
const GRAVITY = 9;
const MAX_SPEED = 13;
const GATE_Y = 4.6;
const SECTION_GAP = 1.6;

const STUCK_SEC = 1.6; // 이만큼 내려가지 못하면 톡 친다
const GHOST_SEC = 5; // 그래도 못 내려가면 잠깐 장애물을 통과시킨다
const GHOST_TIME = 0.3;

export type WinMode = "first" | "last";
export type BallSpec = { name: string; color: string };

export type Ball = BallSpec & {
  id: number;
  body: planck.Body | null;
  x: number;
  y: number;
  best: number; // 지금까지 가장 많이 내려간 y
  stuck: number;
  ghost: number;
  rank: number | null; // 골인 순서 (1부터)
};

export type Piece = {
  kind: "peg" | "bumper" | "bar" | "spinner" | "slider";
  body: planck.Body;
  color: string;
  radius: number; // 원형(peg, bumper)일 때
  boxes: { hw: number; hh: number; angle: number }[]; // 막대형일 때
  flash: number; // 1 = 방금 부딪힘
  slide: { x: number; amp: number; speed: number; phase: number } | null;
};

export type Hit = { piece: Piece; ball: Ball; speed: number; x: number; y: number };

type UserData = { piece?: Piece; ball?: Ball };

export function createEngine(specs: BallSpec[], mode: WinMode) {
  const world = new planck.World({ gravity: planck.Vec2(0, GRAVITY) });
  const pieces: Piece[] = [];
  let hits: Hit[] = [];
  let time = 0;
  let finishedCount = 0;
  let winner: Ball | null = null;

  /* ── 부품 ── */
  const addPiece = (
    kind: Piece["kind"],
    x: number,
    y: number,
    color: string,
    options: Partial<Pick<Piece, "radius" | "boxes" | "slide">> & { angle?: number; spin?: number }
  ) => {
    const moving = kind === "spinner" || kind === "slider";
    const position = planck.Vec2(x, y);
    const body = moving
      ? world.createKinematicBody({ position, angle: options.angle ?? 0, angularVelocity: options.spin ?? 0 })
      : world.createBody({ position, angle: options.angle ?? 0 });
    const piece: Piece = {
      kind, body, color,
      radius: options.radius ?? 0,
      boxes: options.boxes ?? [],
      slide: options.slide ?? null,
      flash: 0,
    };
    const surface = { friction: 0.05, restitution: kind === "bumper" ? 0.9 : kind === "peg" ? 0.5 : 0.25 };
    if (piece.radius > 0) body.createFixture(planck.Circle(piece.radius), surface);
    for (const b of piece.boxes) {
      body.createFixture(planck.Box(b.hw, b.hh, planck.Vec2(0, 0), b.angle), surface);
    }
    body.setUserData({ piece } satisfies UserData);
    pieces.push(piece);
  };

  /** 두 점을 잇는 막대 */
  const bar = (x1: number, y1: number, x2: number, y2: number, color: string) =>
    addPiece("bar", (x1 + x2) / 2, (y1 + y2) / 2, color, {
      angle: Math.atan2(y2 - y1, x2 - x1),
      boxes: [{ hw: Math.hypot(x2 - x1, y2 - y1) / 2, hh: 0.1, angle: 0 }],
    });

  const peg = (x: number, y: number, color: string) => addPiece("peg", x, y, color, { radius: 0.14 });

  const spinner = (x: number, y: number, arm: number, spin: number, color: string, arms = 2) =>
    addPiece("spinner", x, y, color, {
      spin,
      angle: Math.random() * Math.PI,
      boxes: Array.from({ length: arms }, (_, i) => ({ hw: arm, hh: 0.1, angle: (i * Math.PI) / arms })),
    });

  const pegRows = (y: number, rows: number, color: string) => {
    for (let r = 0; r < rows; r++) {
      const odd = r % 2 === 1;
      for (let i = 0; i < (odd ? 7 : 8); i++) peg((odd ? 1.25 : 0.625) + i * 1.25, y + r * 1.15, color);
    }
  };

  /* ── 구간. 시작 y 를 받아 만들고 높이를 돌려준다 ── */
  const pegField = (y: number) => {
    pegRows(y, 9, "#22d3ee");
    return 9.2;
  };

  const spinnerField = (y: number) => {
    spinner(2.6, y + 2, 1.7, 2.6, "#f472b6");
    spinner(7.4, y + 2, 1.7, -2.6, "#f472b6");
    spinner(5, y + 5.4, 1.9, 3.2, "#e879f9");
    for (const x of [0.7, 1.9, 8.1, 9.3]) peg(x, y + 5.4, "#f472b6");
    spinner(2.4, y + 8.6, 1.5, -3, "#f472b6");
    spinner(7.6, y + 8.6, 1.5, 3, "#f472b6");
    return 10.4;
  };

  const bumperField = (y: number) => {
    const spots = [[2, 0.8], [5, 0.3], [8, 0.8], [3.5, 3.1], [6.5, 3.1], [1.6, 5.2], [5, 5.6], [8.4, 5.2], [3.3, 7.8], [6.7, 7.8]];
    for (const [x, dy] of spots) addPiece("bumper", x, y + dy, "#facc15", { radius: 0.6 });
    return 9;
  };

  const zigzag = (y: number) => {
    for (let i = 0; i < 4; i++) {
      const top = y + i * 2.7;
      if (i % 2 === 0) bar(0, top, 7.7, top + 1.9, "#4ade80");
      else bar(10, top, 2.3, top + 1.9, "#4ade80");
    }
    return 10.4;
  };

  const sliderField = (y: number) => {
    for (let i = 0; i < 4; i++) {
      const row = y + 1 + i * 2.4;
      for (const x of i % 2 === 0 ? [0.8, 9.2] : [5]) peg(x, row - 1.2, "#fb923c");
      for (const x of i % 2 === 0 ? [3, 7] : [2.2, 5, 7.8]) {
        addPiece("slider", x, row, "#fb923c", {
          angle: Math.PI / 4, // 마름모라서 위에 공이 얹히지 않는다
          boxes: [{ hw: 0.48, hh: 0.48, angle: 0 }],
          slide: { x, amp: 1.3, speed: i % 2 === 0 ? 1.7 : -1.9, phase: i },
        });
      }
    }
    return 9.6;
  };

  const windmill = (y: number) => {
    bar(0, y, 2.2, y + 1.6, "#a78bfa");
    bar(10, y, 7.8, y + 1.6, "#a78bfa");
    spinner(5, y + 4.6, 3.3, Math.random() < 0.5 ? 1.5 : -1.5, "#a78bfa", 3);
    bar(0, y + 7.6, 1.6, y + 8.8, "#a78bfa");
    bar(10, y + 7.6, 8.4, y + 8.8, "#a78bfa");
    return 9.4;
  };

  /* ── 코스 조립: 첫 구간과 마지막 구간만 고정, 가운데는 판마다 다르다 ── */
  let cursor = GATE_Y + 1.8;
  const sections = [
    pegField,
    ...shuffle([spinnerField, bumperField, zigzag, sliderField, windmill]).slice(0, 4),
  ];
  for (const build of sections) cursor += build(cursor) + SECTION_GAP;

  // 결승: 깔때기 → 좁은 목. 입구의 회전 막대가 마지막까지 순서를 뒤섞는다
  pegRows(cursor, 3, "#60a5fa");
  cursor += 4;
  bar(0, cursor, 4, cursor + 3.6, "#f87171");
  bar(10, cursor, 6, cursor + 3.6, "#f87171");
  spinner(5, cursor + 1.7, 1.25, 3.4, "#f87171");
  bar(4, cursor + 3.6, 4, cursor + 6.6, "#f87171");
  bar(6, cursor + 3.6, 6, cursor + 6.6, "#f87171");
  peg(5, cursor + 5, "#f87171");
  const finishY = cursor + 6.8;

  // 양옆 벽
  const walls = world.createBody();
  for (const x of [-0.5, WORLD_W + 0.5]) {
    walls.createFixture(planck.Box(0.5, finishY, planck.Vec2(x, finishY / 2), 0), { friction: 0, restitution: 0.4 });
  }

  // 출발 문
  let gate: planck.Body | null = world.createBody({ position: planck.Vec2(WORLD_W / 2, GATE_Y) });
  gate.createFixture(planck.Box(WORLD_W / 2, 0.1), { friction: 0.2, restitution: 0.1 });

  /* ── 공: 놓는 순서를 섞어 이름 순서가 유리하지 않게 한다 ── */
  const perRow = 16;
  const balls: Ball[] = shuffle(specs).map((spec, i) => {
    const row = Math.floor(i / perRow);
    const inRow = Math.min(perRow, specs.length - row * perRow);
    const x = WORLD_W / 2 + ((i % perRow) - (inRow - 1) / 2) * 0.58 + (Math.random() - 0.5) * 0.06;
    const y = GATE_Y - 0.5 - row * 0.56;
    const body = world.createDynamicBody({ position: planck.Vec2(x, y), linearDamping: 0.05, angularDamping: 0.5 });
    body.createFixture(planck.Circle(BALL_R), { density: 1, friction: 0.05, restitution: 0.42 });
    const ball: Ball = { ...spec, id: i, body, x, y, best: y, stuck: 0, ghost: 0, rank: null };
    body.setUserData({ ball } satisfies UserData);
    return ball;
  });

  world.on("begin-contact", (contact) => {
    const a = contact.getFixtureA().getBody().getUserData() as UserData | null;
    const b = contact.getFixtureB().getBody().getUserData() as UserData | null;
    const piece = a?.piece ?? b?.piece;
    const ball = a?.ball ?? b?.ball;
    if (!piece || !ball?.body || ball.ghost > 0) return;
    const v = ball.body.getLinearVelocity();
    const p = ball.body.getPosition();
    hits.push({ piece, ball, speed: Math.hypot(v.x, v.y), x: p.x, y: p.y });
  });

  const setGhost = (ball: Ball, on: boolean) => {
    for (let f = ball.body?.getFixtureList() ?? null; f; f = f.getNext()) f.setSensor(on);
  };

  const finish = (ball: Ball) => {
    finishedCount += 1;
    ball.rank = finishedCount;
    if (winner) return;
    if (mode === "first") winner = ball;
    // 꼴찌 뽑기는 하나만 남는 순간 정해진다
    else if (finishedCount >= balls.length - 1) winner = balls.find((b) => b.rank === null) ?? ball;
  };

  return {
    balls,
    pieces,
    finishY,
    gateY: GATE_Y,
    get winner() {
      return winner;
    },
    get gateOpen() {
      return gate === null;
    },
    openGate() {
      safeDestroy(world, gate);
      gate = null;
    },
    /** 지난번 호출 뒤 일어난 충돌. 한 번 꺼내면 비워진다. */
    takeHits(): Hit[] {
      const out = hits;
      hits = [];
      return out;
    },
    /** 골인한 순서, 그다음은 많이 내려간 순서 */
    standings(): Ball[] {
      return [...balls].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity) || b.y - a.y);
    },
    step() {
      time += STEP;
      for (const piece of pieces) {
        piece.flash = Math.max(0, piece.flash - STEP * 3.2);
        const s = piece.slide;
        if (s) {
          const target = s.x + Math.sin(time * s.speed + s.phase) * s.amp;
          piece.body.setLinearVelocity(planck.Vec2((target - piece.body.getPosition().x) / STEP, 0));
        }
      }

      const firstNew = hits.length;
      world.step(STEP, 6, 3);

      for (let i = firstNew; i < hits.length; i++) {
        const { piece, ball } = hits[i];
        piece.flash = 1;
        if (piece.kind === "bumper" && ball.body) {
          // 범퍼는 부딪힌 반대쪽으로 강하게 튕겨 낸다
          const c = piece.body.getPosition();
          const p = ball.body.getPosition();
          const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
          const power = 6.5 + Math.random() * 2;
          ball.body.setLinearVelocity(planck.Vec2(((p.x - c.x) / d) * power, ((p.y - c.y) / d) * power));
        }
      }

      for (const ball of balls) {
        const body = ball.body;
        if (!body) continue;
        const p = body.getPosition();
        ball.x = p.x;
        ball.y = p.y;

        if (ball.rank === null && p.y > finishY) finish(ball);
        if (p.y > finishY + 9) {
          safeDestroy(world, body);
          ball.body = null;
          continue;
        }

        const v = body.getLinearVelocity();
        const speed = Math.hypot(v.x, v.y);
        if (speed > MAX_SPEED) body.setLinearVelocity(planck.Vec2((v.x / speed) * MAX_SPEED, (v.y / speed) * MAX_SPEED));

        if (gate) continue;
        // 끼임 방지
        if (ball.ghost > 0) {
          ball.ghost -= STEP;
          body.setLinearVelocity(planck.Vec2(0, 5));
          if (ball.ghost <= 0) setGhost(ball, false);
        } else if (p.y > ball.best + 0.3) {
          ball.best = p.y;
          ball.stuck = 0;
        } else {
          const before = ball.stuck;
          ball.stuck += STEP;
          if (ball.stuck > GHOST_SEC) {
            ball.stuck = 0;
            ball.best = p.y;
            ball.ghost = GHOST_TIME;
            setGhost(ball, true);
          } else if (Math.floor(before / STUCK_SEC) !== Math.floor(ball.stuck / STUCK_SEC)) {
            body.setLinearVelocity(planck.Vec2((Math.random() - 0.5) * 8, -2 - Math.random() * 3));
          }
        }
      }
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
