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
const SECTION_COUNT = 5;
export const HOLE_DEPTH = 0.9; // 결승선을 지나 구멍 속으로 사라지는 깊이

const STUCK_SEC = 1.6; // 이만큼 내려가지 못하면 톡 친다
const GHOST_SEC = 5; // 그래도 못 내려가면 잠깐 장애물을 통과시킨다
const GHOST_TIME = 0.3;

// 따라잡기: 무리보다 앞서면 천천히, 뒤처지면 빨리 떨어진다. 위치만 보므로 누구에게나 똑같다
const CATCH_UP = 0.13;
const PULL_MIN = 0.4;
const PULL_MAX = 2.2;

const TRAP_REST = 0.8; // 발판과 워프가 한 번 작동한 뒤 쉬는 시간(초)
const TRAP_TIRE = 0.35; // 작동할 때마다 늘어나는 쉬는 시간. 마지막 공이 끝없이 튕기는 일을 막는다
const TRAP_REST_MAX = 5;

export type WinMode = "first" | "last";
export type BallSpec = { name: string; color: string };

export type Ball = BallSpec & {
  id: number;
  body: planck.Body | null;
  x: number;
  y: number;
  best: number; // 지금까지 가장 많이 내려간 y
  stuck: number;
  anchor: { x: number; y: number }; // 결승 구간에서 멈춰 있는지 볼 때의 기준 자리
  ghost: number;
  rank: number | null; // 골인 순서 (1부터)
};

export type Piece = {
  kind: "peg" | "bumper" | "bar" | "spinner" | "slider" | "shutter" | "swing" | "kicker" | "warp";
  body: planck.Body;
  color: string;
  radius: number; // 원형(peg, bumper)일 때
  boxes: { hw: number; hh: number; angle: number; dx?: number }[]; // 막대형일 때. dx 는 회전축에서 떨어진 거리
  flash: number; // 1 = 방금 부딪힘
  slide: { x: number; amp: number; speed: number; phase: number } | null;
  /** flick 이면 평소 rest 각도로 내려가 있다가 순간적으로 쳐올린다 */
  swing: { amp: number; speed: number; phase: number; rest?: number; flick?: boolean } | null;
  warpTo: { x: number; y: number } | null;
  rest: number; // 발판·워프가 다시 작동하기까지 남은 시간
  uses: number; // 발판·워프가 작동한 횟수
};

type Section = (y: number, color: string) => number;

const SECTION_COLORS = ["#22d3ee", "#f472b6", "#facc15", "#4ade80", "#fb923c", "#a78bfa", "#60a5fa", "#e879f9", "#2dd4bf"];
const rand = (min: number, max: number) => min + Math.random() * (max - min);

// 지난 판에 나온 구간. 연달아 같은 구간이 나오지 않게 한다
let lastSections: string[] = [];
let lastFinale = -1;

export type Hit = { piece: Piece; ball: Ball; speed: number; x: number; y: number };

type UserData = { piece?: Piece; ball?: Ball };

export function createEngine(specs: BallSpec[], mode: WinMode) {
  const world = new planck.World({ gravity: planck.Vec2(0, GRAVITY) });
  const pieces: Piece[] = [];
  let hits: Hit[] = [];
  let time = 0;
  let finishedCount = 0;
  let winner: Ball | null = null;
  let flip = false; // 구간을 좌우로 뒤집을지

  /* ── 부품 ── */
  const addPiece = (
    kind: Piece["kind"],
    x: number,
    y: number,
    color: string,
    options: Partial<Pick<Piece, "radius" | "boxes" | "slide" | "swing" | "warpTo">> & { angle?: number; spin?: number }
  ) => {
    const moving = kind === "spinner" || kind === "slider" || kind === "shutter" || kind === "swing";
    const side = flip ? -1 : 1;
    const mirror = (value: number) => (flip ? WORLD_W - value : value);
    const position = planck.Vec2(mirror(x), y);
    const angle = (options.angle ?? 0) * side;
    const body = moving
      ? world.createKinematicBody({ position, angle, angularVelocity: (options.spin ?? 0) * side })
      : world.createBody({ position, angle });
    const piece: Piece = {
      kind, body, color,
      radius: options.radius ?? 0,
      boxes: (options.boxes ?? []).map((b) => ({ ...b, dx: (b.dx ?? 0) * side })),
      slide: options.slide ? { ...options.slide, x: mirror(options.slide.x), amp: options.slide.amp * side } : null,
      swing: options.swing ? { ...options.swing, amp: options.swing.amp * side, rest: (options.swing.rest ?? 0) * side } : null,
      warpTo: options.warpTo ?? null,
      flash: 0,
      rest: 0,
      uses: 0,
    };
    const surface = { isSensor: kind === "warp", friction: 0.05, restitution: kind === "bumper" ? 0.9 : kind === "peg" ? 0.5 : 0.25 };
    if (piece.radius > 0) body.createFixture(planck.Circle(piece.radius), surface);
    for (const b of piece.boxes) {
      body.createFixture(planck.Box(b.hw, b.hh, planck.Vec2(b.dx ?? 0, 0), b.angle), surface);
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

  const bumper = (x: number, y: number, color: string, radius = 0.6) => addPiece("bumper", x, y, color, { radius });

  /** 밟으면 위로 튕겨 올리는 발판. 한 번 작동하면 잠깐 쉬어서, 앞선 공이 밟는 사이 뒤 공이 지나간다 */
  const kicker = (x: number, y: number, angle: number, half = 0.75) =>
    addPiece("kicker", x, y, "#fb7185", { angle, boxes: [{ hw: half, hh: 0.14, angle: 0 }] });

  const swing = (x: number, y: number, arm: number, phase: number, color: string) =>
    addPiece("swing", x, y, color, {
      boxes: [{ hw: arm, hh: 0.1, angle: 0 }],
      swing: { amp: 0.75, speed: 2.4, phase },
    });

  /** 핀볼 플리퍼. dir 1 은 왼쪽에 달려 오른쪽을 향한다 */
  const flipper = (x: number, y: number, length: number, dir: 1 | -1, phase: number) =>
    addPiece("swing", x, y, "#facc15", {
      angle: 0.5 * dir,
      boxes: [{ hw: length / 2, hh: 0.13, angle: 0, dx: (length / 2) * dir }],
      swing: { amp: -1.05 * dir, speed: 2.1, phase, rest: 0.5 * dir, flick: true },
    });

  /** 지그재그로 엇갈린 못. holes 는 못이 빠질 확률 */
  const pegRows = (y: number, rows: number, color: string, holes = 0) => {
    for (let r = 0; r < rows; r++) {
      const odd = r % 2 === 1;
      for (let i = 0; i < (odd ? 7 : 8); i++) {
        if (Math.random() >= holes) peg((odd ? 1.25 : 0.625) + i * 1.25, y + r * 1.15, color);
      }
    }
  };

  /* ── 구간. 시작 y 를 받아 만들고 높이를 돌려준다 ── */
  const sections: Record<string, Section> = {
    pegs(y, color) {
      pegRows(y, 7, color, 0.12);
      return 6.9;
    },
    spinners(y, color) {
      const spin = rand(2.4, 3.4);
      spinner(2.6, y + 2, 1.7, spin, color);
      spinner(7.4, y + 2, 1.7, -spin, color);
      spinner(5, y + 5.4, 1.9, spin, color);
      for (const x of [0.7, 1.9, 8.1, 9.3]) peg(x, y + 5.4, color);
      return 7.6;
    },
    bumpers(y, color) {
      const spots = [[2, 0.8], [5, 0.3], [8, 0.8], [3.5, 3.1], [6.5, 3.1], [1.6, 5.2], [5, 5.6], [8.4, 5.2]];
      for (const [x, dy] of spots) bumper(x + rand(-0.25, 0.25), y + dy + rand(-0.2, 0.2), color, rand(0.45, 0.7));
      return 6.8;
    },
    zigzag(y, color) {
      for (let i = 0; i < 3; i++) {
        const top = y + i * 2.7;
        if (i % 2 === 0) bar(0, top, 7.7, top + 1.9, color);
        else bar(10, top, 2.3, top + 1.9, color);
      }
      return 7.8;
    },
    sliders(y, color) {
      for (let i = 0; i < 3; i++) {
        const row = y + 1 + i * 2.4;
        for (const x of i % 2 === 0 ? [0.8, 9.2] : [5]) peg(x, row - 1.2, color);
        for (const x of i % 2 === 0 ? [3, 7] : [2.2, 5, 7.8]) {
          addPiece("slider", x, row, color, {
            angle: Math.PI / 4, // 마름모라서 위에 공이 얹히지 않는다
            boxes: [{ hw: 0.48, hh: 0.48, angle: 0 }],
            slide: { x, amp: 1.3, speed: i % 2 === 0 ? 1.7 : -1.9, phase: i },
          });
        }
      }
      return 7.2;
    },
    windmill(y, color) {
      bar(0, y, 2.2, y + 1.6, color);
      bar(10, y, 7.8, y + 1.6, color);
      spinner(5, y + 4.6, 3.3, 1.5, color, 3);
      bar(0, y + 7.6, 1.6, y + 8.8, color);
      bar(10, y + 7.6, 8.4, y + 8.8, color);
      return 9;
    },
    hourglass(y, color) {
      bar(0, y, 3.8, y + 2.4, color);
      bar(10, y, 6.2, y + 2.4, color);
      spinner(5, y + 4.4, 1.6, 3, color);
      bar(5, y + 6.6, 2.6, y + 7.8, color);
      bar(5, y + 6.6, 7.4, y + 7.8, color);
      return 8.2;
    },
    fork(y, color) {
      // 한쪽은 못이 촘촘하고 한쪽은 범퍼가 튕긴다. 어느 길이 빠를지는 가 봐야 안다
      peg(5, y, color);
      bar(5, y + 0.3, 5, y + 7.4, color);
      for (let r = 0; r < 6; r++) for (const x of r % 2 === 0 ? [0.9, 2.4, 3.9] : [1.65, 3.15]) peg(x, y + 0.9 + r * 1.2, color);
      for (const [x, dy] of [[6.6, 1.2], [8.5, 2.6], [6.6, 4.2]]) bumper(x, y + dy, color, 0.55);
      kicker(8.4, y + 6.4, -0.35);
      return 7.8;
    },
    warps(y, color) {
      for (let r = 0; r < 4; r++) for (const x of r % 2 === 0 ? [1, 3, 5, 7, 9] : [2, 4, 6, 8]) peg(x, y + 0.6 + r * 1.3, color);
      // 하나는 앞으로, 둘은 뒤로 보낸다. 자리는 판마다 바뀐다
      const exits = shuffle([y + 8.2, y - 0.4, y + 1.2]);
      [2, 5, 8].forEach((x, i) =>
        addPiece("warp", x, y + 6.4, color, { radius: 0.62, warpTo: { x: rand(1.5, 8.5), y: exits[i] } })
      );
      return 8.2;
    },
    trampolines(y, color) {
      for (const x of [2, 5, 8]) kicker(x, y + 1.2, x === 5 ? 0.3 : (x - 5) * 0.1);
      for (const x of [0.5, 5, 9.5]) peg(x, y + 3.4, color);
      for (const x of [3.2, 6.8]) kicker(x, y + 3.9, (5 - x) * 0.17);
      for (const x of [1.6, 5, 8.4]) bumper(x, y + 6.2, color, 0.5);
      return 7;
    },
    swings(y, color) {
      swing(2.6, y + 1.2, 1.7, 0, color);
      swing(7.4, y + 1.2, 1.7, Math.PI, color);
      swing(5, y + 3.8, 2, 1, color);
      for (const x of [0.8, 9.2]) peg(x, y + 3.8, color);
      swing(2.6, y + 6.4, 1.7, 2, color);
      swing(7.4, y + 6.4, 1.7, 2 + Math.PI, color);
      return 7.8;
    },
    flower(y, color) {
      for (let i = 0; i < 14; i++) {
        const t = (i / 14) * Math.PI * 2;
        peg(5 + Math.cos(t) * 3.2, y + 3.8 + Math.sin(t) * 3.2, color);
      }
      spinner(5, y + 3.8, 1.7, 3.6, color, 3);
      for (const x of [0.9, 9.1]) for (const dy of [0.6, 7]) bumper(x, y + dy, color, 0.4);
      return 7.6;
    },
    shutters(y, color) {
      // 가로막힌 바닥에 구멍 하나가 왔다 갔다 한다
      for (let i = 0; i < 3; i++) {
        for (const part of [-1, 1]) {
          const x = 5 + part * 5.9;
          addPiece("shutter", x, y + 1 + i * 2.5, color, {
            boxes: [{ hw: 5, hh: 0.12, angle: 0 }],
            slide: { x, amp: 2.8, speed: 1.9, phase: i * 2.1 },
          });
        }
      }
      return 6.6;
    },
    chevrons(y, color) {
      for (let r = 0; r < 4; r++) {
        for (const x of r % 2 === 0 ? [2.5, 7.5] : [0, 5, 10]) {
          bar(x, y + r * 1.9, x - 1.25, y + r * 1.9 + 0.9, color);
          bar(x, y + r * 1.9, x + 1.25, y + r * 1.9 + 0.9, color);
        }
      }
      return 7;
    },
  };

  /* ── 결승 구간. 좁은 구멍, 넓은 구멍, 두 갈래가 판마다 섞여 나온다.
     끝에서도 뒤집히도록 되돌리는 장치를 넣는다 ── */
  let holes: [number, number][] = [];
  const RED = "#f87171";
  const finales: Section[] = [
    // 양쪽 내리막 → 가운데 구멍. 입구의 회전 막대가 순서를 뒤섞는다
    (y, color) => {
      pegRows(y, 3, color);
      kicker(2.6, y + 4, 0.5);
      kicker(7.4, y + 4, -0.5);
      bar(0, y + 4.6, 3.9, y + 8.1, RED);
      bar(10, y + 4.6, 6.1, y + 8.1, RED);
      spinner(5, y + 6.2, 1.25, 3.4, RED);
      bar(3.9, y + 8.1, 3.9, y + 10, RED);
      bar(6.1, y + 8.1, 6.1, y + 10, RED);
      holes = [[3.9, 6.1]];
      return 10;
    },
    // 핀볼대: 내리막 끝의 플리퍼 한 쌍이 구멍 앞에서 공을 쳐올린다
    (y, color) => {
      for (const [x, dy] of [[2.2, 1], [5, 0.2], [7.8, 1], [5, 3.2]]) bumper(x, y + dy, color, 0.62);
      bar(0, y + 4.8, 2.8, y + 6.9, RED);
      bar(10, y + 4.8, 7.2, y + 6.9, RED);
      flipper(2.9, y + 7, 1.75, 1, 0);
      flipper(7.1, y + 7, 1.75, -1, 1.3);
      bar(0, y + 7.7, 3.9, y + 9.7, RED);
      bar(10, y + 7.7, 6.1, y + 9.7, RED);
      holes = [[3.9, 6.1]];
      return 9.9;
    },
    // 긴 내리막 두 번 → 한쪽 구석의 구멍. 좌우는 판마다 바뀐다
    (y, color) => {
      for (const x of [1.5, 3.8, 6.1, 8.4]) peg(x, y, color);
      bar(10, y + 1.2, 2.4, y + 3.8, RED);
      kicker(5.2, y + 2.45, -0.33, 0.5);
      bar(0, y + 5, 7.6, y + 8.6, RED);
      kicker(4.6, y + 6.8, 0.44, 0.5);
      swing(8.3, y + 6.2, 1.1, 0, color);
      bar(7.6, y + 8.6, 7.6, y + 10, RED);
      holes = [flip ? [0, 2.4] : [7.6, 10]];
      return 10;
    },
    // 바닥 전체가 구멍: 발판 사이로 먼저 빠져나가는 공이 이긴다
    (y, color) => {
      for (const x of [1.6, 5, 8.4]) bumper(x, y + 0.8, color, 0.6);
      swing(3.2, y + 3.4, 1.6, 0, RED);
      swing(6.8, y + 3.4, 1.6, Math.PI, RED);
      for (const x of [0.6, 5, 9.4]) peg(x, y + 5, color);
      for (const x of [1.8, 5, 8.2]) kicker(x, y + 6.8, x === 5 ? 0.3 : (x - 5) * 0.1, 0.85);
      for (const x of [3.4, 6.6]) kicker(x, y + 9.2, (5 - x) * 0.2, 0.85);
      for (const x of [0.9, 5, 9.1]) bumper(x, y + 9.4, color, 0.4);
      holes = [[0, WORLD_W]];
      return 11.2;
    },
    // 두 갈래 구멍
    (y, color) => {
      pegRows(y, 3, color);
      spinner(5, y + 4.6, 1.8, 3, RED);
      bar(0, y + 5, 1.5, y + 7.6, RED);
      bar(10, y + 5, 8.5, y + 7.6, RED);
      bar(5, y + 7.2, 3.6, y + 8.4, RED);
      bar(5, y + 7.2, 6.4, y + 8.4, RED);
      for (const [x1, x2] of [[1.5, 3.6], [6.4, 8.5]]) {
        // 바깥벽은 내리막 끝(7.6)에서, 안쪽 벽은 가운데 지붕 끝(8.4)에서 이어진다
        bar(x1, y + (x1 < 5 ? 7.6 : 8.4), x1, y + 11.2, RED);
        bar(x2, y + (x1 < 5 ? 8.4 : 7.6), x2, y + 11.2, RED);
        kicker((x1 + x2) / 2, y + 9.9, x1 < 5 ? 0.35 : -0.35, 0.42);
      }
      holes = [[1.5, 3.6], [6.4, 8.5]];
      return 11.2;
    },
  ];

  /* ── 코스 조립: 구간 다섯 개 → 결승 ── */
  const colors = shuffle(SECTION_COLORS);
  const picked = shuffle(Object.keys(sections).filter((name) => !lastSections.includes(name))).slice(0, SECTION_COUNT);
  lastSections = picked;

  let cursor = GATE_Y + 1.8;
  picked.forEach((name, i) => {
    flip = Math.random() < 0.5;
    cursor += sections[name](cursor, colors[i]) + SECTION_GAP;
  });
  flip = Math.random() < 0.5;
  const finaleY = cursor;
  lastFinale = shuffle(finales.map((_, i) => i).filter((i) => i !== lastFinale))[0];
  cursor += finales[lastFinale](cursor, colors[SECTION_COUNT]);
  flip = false;
  const finishY = cursor;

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
    const ball: Ball = { ...spec, id: i, body, x, y, best: y, stuck: 0, anchor: { x, y }, ghost: 0, rank: null };
    body.setUserData({ ball } satisfies UserData);
    return ball;
  });

  world.on("begin-contact", (contact) => {
    const a = contact.getFixtureA().getBody().getUserData() as UserData | null;
    const b = contact.getFixtureB().getBody().getUserData() as UserData | null;
    const piece = a?.piece ?? b?.piece;
    const ball = a?.ball ?? b?.ball;
    if (!piece || !ball?.body || ball.ghost > 0) return;
    if (piece.kind === "warp" && piece.rest > 0) return;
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
    if (mode === "first") {
      winner = ball;
      return;
    }
    // 꼴찌 뽑기는 한 사람의 공만 남는 순간 정해진다. 그중 맨 뒤의 공을 당첨으로 보여 준다
    const left = balls.filter((b) => b.rank === null).sort((a, b) => a.y - b.y);
    if (left.every((b) => b.name === left[0].name)) winner = left[0] ?? ball;
  };

  /** 무리의 평균보다 앞선 공은 천천히, 뒤처진 공은 빨리 떨어지게 한다 */
  const catchUp = () => {
    const racing = balls.filter((b) => b.rank === null && b.body);
    if (racing.length < 2) return;
    const mean = racing.reduce((sum, b) => sum + b.y, 0) / racing.length;
    for (const ball of racing) {
      ball.body?.setGravityScale(Math.min(PULL_MAX, Math.max(PULL_MIN, 1 - (ball.y - mean) * CATCH_UP)));
    }
  };

  const tire = (piece: Piece) => {
    piece.rest = Math.min(TRAP_REST_MAX, TRAP_REST + piece.uses * TRAP_TIRE);
    piece.uses += 1;
  };

  /** 발판·워프·범퍼가 공을 움직인다. 물리 계산이 끝난 뒤에 불러야 한다 */
  const react = ({ piece, ball }: Hit) => {
    const body = ball.body;
    if (!body) return;
    const c = piece.body.getPosition();
    const p = body.getPosition();
    if (piece.kind === "bumper") {
      // 범퍼는 부딪힌 반대쪽으로 강하게 튕겨 낸다
      const d = Math.hypot(p.x - c.x, p.y - c.y) || 1;
      const power = 6.5 + Math.random() * 2;
      body.setLinearVelocity(planck.Vec2(((p.x - c.x) / d) * power, ((p.y - c.y) / d) * power));
    } else if (piece.kind === "kicker") {
      if (piece.rest > 0 || p.y > c.y) return;
      tire(piece);
      body.setLinearVelocity(planck.Vec2(rand(-3.5, 3.5), rand(-8.5, -6.5)));
      ball.stuck = -1.2; // 튀어 오른 공을 끼인 것으로 보지 않는다
    } else if (piece.kind === "warp" && piece.warpTo && piece.rest <= 0) {
      tire(piece);
      body.setTransform(planck.Vec2(piece.warpTo.x, piece.warpTo.y), 0);
      body.setLinearVelocity(planck.Vec2(rand(-2, 2), 1));
      ball.best = piece.warpTo.y;
      ball.stuck = 0;
    } else return;
    piece.flash = 1;
  };

  return {
    balls,
    holes,
    finale: lastFinale,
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
        piece.rest = Math.max(0, piece.rest - STEP);
        const w = piece.swing;
        if (w) {
          const wave = Math.sin(time * w.speed + w.phase);
          const target = (w.rest ?? 0) + (w.flick ? Math.pow(Math.max(0, wave), 8) : wave) * w.amp;
          piece.body.setAngularVelocity((target - piece.body.getAngle()) / STEP);
        }
        const s = piece.slide;
        if (s) {
          const target = s.x + Math.sin(time * s.speed + s.phase) * s.amp;
          piece.body.setLinearVelocity(planck.Vec2((target - piece.body.getPosition().x) / STEP, 0));
        }
      }

      if (!gate) {
        catchUp();
      }

      const firstNew = hits.length;
      world.step(STEP, 6, 3);

      for (let i = firstNew; i < hits.length; i++) {
        const { piece } = hits[i];
        if (piece.kind !== "kicker" && piece.kind !== "warp") piece.flash = 1;
        react(hits[i]);
      }

      for (const ball of balls) {
        const body = ball.body;
        if (!body) continue;
        const p = body.getPosition();
        ball.x = p.x;
        ball.y = p.y;

        if (ball.rank === null && p.y > finishY) {
          finish(ball);
          body.setLinearVelocity(planck.Vec2(0, 5)); // 옆으로 비껴 나가지 않고 구멍으로 쏙 들어간다
        }
        if (p.y > finishY + HOLE_DEPTH) {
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
        } else if (p.y > finaleY) {
          // 결승에서는 튕겨 오르느라 못 내려가는 일이 흔하다. 벽을 통과시키지 않고, 정말 멈춘 공만 톡 친다
          if (Math.hypot(p.x - ball.anchor.x, p.y - ball.anchor.y) > 0.6) {
            ball.anchor = { x: p.x, y: p.y };
            ball.stuck = 0;
          } else {
            ball.stuck += STEP;
            if (ball.stuck > STUCK_SEC) {
              ball.stuck = 0;
              body.setLinearVelocity(planck.Vec2((Math.random() - 0.5) * 8, -2 - Math.random() * 3));
            }
          }
          ball.best = p.y;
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
          } else if (before > 0 && Math.floor(before / STUCK_SEC) !== Math.floor(ball.stuck / STUCK_SEC)) {
            body.setLinearVelocity(planck.Vec2((Math.random() - 0.5) * 8, -2 - Math.random() * 3));
          }
        }
      }
    },
  };
}

export type Engine = ReturnType<typeof createEngine>;
