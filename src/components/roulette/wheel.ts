/**
 * 돌려돌림판의 규칙: 명단, 칸 색, 회전 물리, 당첨 뽑기.
 *
 * 물리는 고정 시간 간격(FIXED_DT)으로 계산한다. 미리 계산한 결과와 화면의 회전이 항상 같아야 하기 때문이다.
 */

export type Entry = {
  id: number;
  name: string;
  /** 뽑혀서 이번에는 빠진 이름 */
  out?: boolean;
  /** 아직 이름을 넣지 않은 기본 옵션 */
  isPlaceholder?: boolean;
};

export const MAX_ENTRIES = 24;
export const MAX_NAME = 20;

export const defaultEntries = (): Entry[] => [
  { id: 1, name: "옵션 1", isPlaceholder: true },
  { id: 2, name: "옵션 2", isPlaceholder: true },
];

/** 이름을 넣는다. 기본 옵션이 남아 있으면 새 칸을 만들지 않고 그 자리를 바꾼다. */
export function addName(entries: Entry[], name: string): Entry[] {
  const at = entries.findIndex((e) => e.isPlaceholder);
  if (at >= 0) return entries.map((e, i) => (i === at ? { id: e.id, name } : e));
  if (entries.length >= MAX_ENTRIES) return entries;
  return [...entries, { id: Math.max(0, ...entries.map((e) => e.id)) + 1, name }];
}

/* ── 색 ───────────────────────────────────────────────────────── */
const COLORS = ["#e11d48", "#2563eb", "#d97706", "#7c3aed", "#15803d", "#db2777", "#0e7490", "#c2410c"];

/** 자리로 색을 정해 옆 칸과 같은 색이 되지 않게 한다. */
export function colorAt(index: number, count: number) {
  const last = index === count - 1 && index > 0 && index % COLORS.length === 0;
  return COLORS[(index + (last ? 3 : 0)) % COLORS.length];
}

/* ── 물리 (단위: 도, 초) ──────────────────────────────────────── */
export const FIXED_DT = 1 / 120;
const START_SPAN = 600; // 출발 속도 범위. 모든 칸에 닿을 만큼 넓어야 한다
const START_MIN = 1350;
const FLICK_MIN = 1050; // 살살 튕겼을 때
const FLICK_MAX = 1750; // 세게 튕겼을 때
const MAX_PICKS = 1000;
const AIR_DECAY = 0.72; // 1초 뒤 남는 속도 비율(공기저항)
const AXLE_KINETIC = 12; // 도는 동안의 축 마찰. 낮게 둬야 끝에서 한 칸씩 아쉽게 밀린다
const AXLE_STATIC = 300; // 멎었을 때 버티는 힘. 핀이 미는 힘이 이보다 작으면 그대로 선다
const CREST_LOSS = 0.99; // 핀을 넘을 때마다 남는 속도 비율
const CATCH_VEL = 70; // 이보다 느리면 핀에 걸리는 손실이 커진다
const CATCH_LOSS = 0.96;
const REST_VEL = 3; // 이보다 느리면 멈췄는지 판정한다

// 핀 사이 한 칸을 [평평한 홈] → [완만한 오르막] → [가파른 낙차] 로 본다.
// 높이차가 위치에너지라서 오를 때는 원판을 되밀고, 내려갈 때는 진행 방향으로 민다.
const RIDGE_START = 0.75;
const RIDGE_DROP = 0.08;
const RIDGE_ACCEL = 100;
const RIDGE_PRELOAD = 0.25; // 화살표가 평소에 누르고 있는 정도
// 내려갈 때 되돌려받는 힘의 비율. 1 이면 적분 오차로 에너지를 얻어 원판이 영원히 돌 수 있다.
// 1 보다 작아야 칸마다 에너지를 잃어 반드시 멈추고, 마지막 칸을 못 넘고 되굴러오는 마무리도 생긴다.
const RIDGE_DROP_RETURN = 0.45;
const MIN_CELLS = 24; // 핀 최소 개수

/** 칸 안 위치(0~1)에서의 턱 높이와 기울기 */
export function ridgeAt(phase: number) {
  if (phase < RIDGE_START) return { h: 0, slope: 0 };
  const crest = 1 - RIDGE_DROP;
  if (phase < crest) {
    const w = crest - RIDGE_START;
    return { h: (phase - RIDGE_START) / w, slope: 1 / w };
  }
  return { h: 1 - (phase - crest) / RIDGE_DROP, slope: -1 / RIDGE_DROP };
}

export const phaseOf = (rotation: number, cell: number) => (((rotation % cell) + cell) % cell) / cell;

/** 핀 개수. 항상 색칸 경계에 핀이 오도록 칸 수의 배수로 잡는다. */
export const cellCountFor = (count: number) => (count <= 0 ? MIN_CELLS : count * Math.ceil(MIN_CELLS / count));

/** 화면 회전각이 rotation 일 때 12시 화살표가 가리키는 칸 */
export function sectorAt(rotation: number, count: number) {
  const normalized = (((-rotation % 360) + 360) % 360) / (360 / count);
  return Math.min(count - 1, Math.floor(normalized));
}

/** 물리는 늘 양의 방향으로 계산하고, 반대로 돌 때는 화면 각도의 부호만 뒤집는다(dir). */
export type Spin = { rot: number; vel: number; done: boolean };

/** 한 스텝 진행시키고 이번에 넘은 핀 수를 돌려준다. */
export function stepWheel(wheel: Spin, cell: number): number {
  const { h, slope } = ridgeAt(phaseOf(wheel.rot, cell));
  const ridgeForce = -RIDGE_ACCEL * (RIDGE_PRELOAD + h) * slope;
  let accel = ridgeForce;
  if (Math.sign(wheel.vel) * slope < 0) accel *= RIDGE_DROP_RETURN;
  wheel.vel *= Math.pow(AIR_DECAY, FIXED_DT);

  if (Math.abs(wheel.vel) > REST_VEL) {
    accel -= Math.sign(wheel.vel) * AXLE_KINETIC;
  } else if (Math.abs(ridgeForce) <= AXLE_STATIC) {
    wheel.vel = 0;
    wheel.done = true;
    return 0;
  } else {
    accel = ridgeForce - Math.sign(ridgeForce) * AXLE_STATIC;
  }

  wheel.vel += accel * FIXED_DT;
  const prev = wheel.rot;
  wheel.rot += wheel.vel * FIXED_DT;
  const crossed = Math.floor(wheel.rot / cell) - Math.floor(prev / cell);
  if (crossed <= 0) return 0;
  wheel.vel *= Math.pow(CREST_LOSS, crossed);
  if (wheel.vel < CATCH_VEL) wheel.vel *= CATCH_LOSS;
  return crossed;
}

/**
 * 당첨 칸을 먼저 고르게 뽑고, 그 칸에 멈추는 출발 속도를 찾는다.
 * 튕긴 세기(power 0~1, 버튼은 null)와 방향은 도는 모습만 바꾸고 확률에는 영향이 없다.
 */
export function pickSpin(rotation: number, count: number, dir: 1 | -1, power: number | null): Spin {
  const cell = 360 / cellCountFor(count);
  const winner = Math.floor(Math.random() * count);
  const min = power === null ? START_MIN : FLICK_MIN + (FLICK_MAX - FLICK_MIN) * power;
  const rot = rotation * dir;
  let vel = min;
  for (let i = 0; i < MAX_PICKS; i++) {
    vel = min + Math.random() * START_SPAN;
    const wheel: Spin = { rot, vel, done: false };
    while (!wheel.done) stepWheel(wheel, cell);
    if (sectorAt(wheel.rot * dir, count) === winner) break;
  }
  return { rot, vel, done: false };
}
