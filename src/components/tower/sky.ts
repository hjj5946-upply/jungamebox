/**
 * 탑이 높아질수록 지나치는 하늘. 낮 → 노을(15층) → 밤(25층) → 우주(40층)로 바뀐다.
 * 하늘은 테마와 상관없이 같은 색이고, 풍경은 탑보다 천천히 흘러 멀리 있는 것처럼 보인다
 */

type Ctx = CanvasRenderingContext2D;
type Thing = { floor: number; x: number; size: number; draw: (ctx: Ctx, dark: boolean, now: number) => void };

const TAU = Math.PI * 2;
const circle = (ctx: Ctx, x: number, y: number, r: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
};
const oval = (ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, turn = 0) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, TAU);
  ctx.fill();
};
const shape = (ctx: Ctx, color: string, points: number[][]) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
};

/* 모두 가로 약 2, 가운데가 원점인 크기로 그린다 */

const cloud: Thing["draw"] = (ctx, dark) => {
  for (const [dy, color] of [[0.08, dark ? "#4a4488" : "#cfe2fb"], [0, dark ? "#6a62ae" : "#ffffff"]] as const) {
    circle(ctx, -0.55, 0.12 + dy, 0.3, color);
    circle(ctx, -0.12, -0.1 + dy, 0.42, color);
    circle(ctx, 0.4, 0.05 + dy, 0.34, color);
    circle(ctx, 0.75, 0.2 + dy, 0.22, color);
    oval(ctx, 0.08, 0.3 + dy, 0.85, 0.16, color);
  }
};

const birds: Thing["draw"] = (ctx, dark, now) => {
  ctx.strokeStyle = dark ? "#c9c3f2" : "#4b5f9e";
  ctx.lineWidth = 0.07;
  ctx.lineCap = "round";
  for (const [x, y] of [[-0.6, 0.1], [0, -0.25], [0.55, 0.15]]) {
    const flap = Math.sin(now / 160 + x * 4) * 0.12;
    ctx.beginPath();
    ctx.moveTo(x - 0.26, y - 0.08 - flap);
    ctx.quadraticCurveTo(x - 0.1, y - 0.12, x, y + 0.04);
    ctx.quadraticCurveTo(x + 0.1, y - 0.12, x + 0.26, y - 0.08 - flap);
    ctx.stroke();
  }
};

const balloon: Thing["draw"] = (ctx) => {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -0.3, 0.72, 0.8, 0, 0, TAU);
  ctx.clip();
  ["#f43f5e", "#fbbf24", "#f43f5e", "#fbbf24", "#f43f5e"].forEach((color, i) => {
    ctx.fillStyle = color;
    ctx.fillRect(-0.72 + i * 0.288, -1.2, 0.29, 1.8);
  });
  oval(ctx, -0.3, -0.65, 0.16, 0.3, "rgba(255,255,255,0.4)", 0.4);
  ctx.restore();
  ctx.strokeStyle = "#a16207";
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  ctx.moveTo(-0.4, 0.34);
  ctx.lineTo(-0.17, 0.78);
  ctx.moveTo(0.4, 0.34);
  ctx.lineTo(0.17, 0.78);
  ctx.stroke();
  ctx.fillStyle = "#b45309";
  ctx.beginPath();
  ctx.roundRect(-0.2, 0.76, 0.4, 0.28, 0.06);
  ctx.fill();
};

const plane: Thing["draw"] = (ctx, dark) => {
  shape(ctx, dark ? "#64748b" : "#94a3b8", [[-0.05, -0.05], [-0.35, -0.6], [-0.15, -0.6], [0.35, -0.05]]);
  shape(ctx, "#3b82f6", [[-0.75, -0.05], [-1, -0.45], [-0.8, -0.45], [-0.5, -0.05]]);
  oval(ctx, 0, 0, 0.95, 0.19, dark ? "#dbe4f5" : "#eef3ff");
  oval(ctx, 0, 0.09, 0.8, 0.09, dark ? "#a9b7d6" : "#c5d2ee");
  for (let i = 0; i < 6; i++) circle(ctx, -0.45 + i * 0.19, -0.04, 0.045, "#3b82f6");
  shape(ctx, dark ? "#7d8cab" : "#a5b4d0", [[0, 0.05], [-0.42, 0.62], [-0.2, 0.62], [0.35, 0.05]]);
};

const rocket: Thing["draw"] = (ctx, _dark, now) => {
  ctx.save();
  ctx.rotate(0.45);
  const flame = 0.3 + Math.sin(now / 45) * 0.08;
  shape(ctx, "#f97316", [[-0.16, 0.6], [0, 0.72 + flame * 1.5], [0.16, 0.6]]);
  shape(ctx, "#fde047", [[-0.08, 0.6], [0, 0.65 + flame * 0.8], [0.08, 0.6]]);
  shape(ctx, "#e11d48", [[-0.24, 0.1], [-0.55, 0.7], [-0.2, 0.55]]);
  shape(ctx, "#e11d48", [[0.24, 0.1], [0.55, 0.7], [0.2, 0.55]]);
  oval(ctx, 0, -0.1, 0.3, 0.75, "#f1f5f9");
  oval(ctx, 0.1, -0.1, 0.18, 0.68, "#d5dded");
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, -0.1, 0.3, 0.75, 0, 0, TAU);
  ctx.clip();
  ctx.fillStyle = "#e11d48";
  ctx.fillRect(-0.4, -0.9, 0.8, 0.35);
  ctx.restore();
  circle(ctx, 0, -0.18, 0.15, "#1e3a8a");
  circle(ctx, 0, -0.18, 0.1, "#67e8f9");
  ctx.restore();
};

const ufo: Thing["draw"] = (ctx, _dark, now) => {
  ctx.save();
  ctx.translate(0, Math.sin(now / 420) * 0.12);
  oval(ctx, 0, -0.16, 0.42, 0.42, "#86efac");
  circle(ctx, -0.13, -0.26, 0.06, "#14532d");
  circle(ctx, 0.13, -0.26, 0.06, "#14532d");
  oval(ctx, 0, 0.12, 1, 0.27, "#7c3aed");
  oval(ctx, 0, 0.05, 0.86, 0.17, "#a78bfa");
  for (let i = 0; i < 5; i++) circle(ctx, -0.64 + i * 0.32, 0.17, 0.065, Math.floor(now / 200 + i) % 2 ? "#fde047" : "#f472b6");
  ctx.restore();
};

const planet: Thing["draw"] = (ctx) => {
  ctx.lineWidth = 0.13;
  ctx.strokeStyle = "#fcd34d";
  const ring = (from: number, to: number) => {
    ctx.beginPath();
    ctx.ellipse(0, 0, 1.05, 0.3, -0.3, from, to);
    ctx.stroke();
  };
  ring(Math.PI, TAU);
  circle(ctx, 0, 0, 0.62, "#fb923c");
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 0.62, 0, TAU);
  ctx.clip();
  oval(ctx, 0.1, -0.2, 0.8, 0.1, "#fdba74", -0.3);
  oval(ctx, 0.1, 0.18, 0.8, 0.12, "#ea7a2b", -0.3);
  circle(ctx, 0.4, 0.35, 0.62, "rgba(124,45,18,0.22)");
  ctx.restore();
  ring(0, Math.PI);
};

const moon: Thing["draw"] = (ctx) => {
  circle(ctx, 0, 0, 1, "#fde68a");
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, TAU);
  ctx.clip();
  circle(ctx, 0.45, 0.4, 1, "rgba(217,119,6,0.18)");
  for (const [x, y, r] of [[-0.4, -0.3, 0.2], [0.35, -0.45, 0.13], [0.25, 0.25, 0.26], [-0.35, 0.45, 0.15], [0.65, 0.1, 0.1]]) {
    circle(ctx, x, y, r, "#eab94f");
    circle(ctx, x + r * 0.15, y + r * 0.18, r * 0.8, "#f6d374");
  }
  ctx.restore();
};

const galaxy: Thing["draw"] = (ctx, _dark, now) => {
  ctx.save();
  ctx.scale(1, 0.55);
  ctx.rotate(now / 9000);
  for (let i = 0; i < 90; i++) {
    const t = i / 90;
    const angle = t * 7 + (i % 2) * Math.PI;
    circle(ctx, Math.cos(angle) * t, Math.sin(angle) * t, 0.03 + (1 - t) * 0.07, ["#a78bfa", "#f472b6", "#67e8f9"][i % 3]);
  }
  circle(ctx, 0, 0, 0.17, "#fff3c4");
  ctx.restore();
};

const THINGS: Thing[] = [
  { floor: 4, x: 0.9, size: 0.14, draw: cloud }, { floor: 5, x: 0.13, size: 0.09, draw: birds },
  { floor: 9, x: 0.08, size: 0.15, draw: cloud }, { floor: 12, x: 0.87, size: 0.11, draw: balloon },
  { floor: 15, x: 0.13, size: 0.09, draw: birds }, { floor: 18, x: 0.92, size: 0.17, draw: cloud },
  { floor: 21, x: 0.15, size: 0.13, draw: plane }, { floor: 25, x: 0.06, size: 0.14, draw: cloud },
  { floor: 28, x: 0.92, size: 0.13, draw: cloud }, { floor: 33, x: 0.85, size: 0.1, draw: plane },
  { floor: 42, x: 0.14, size: 0.12, draw: rocket }, { floor: 55, x: 0.84, size: 0.16, draw: moon },
  { floor: 67, x: 0.14, size: 0.11, draw: ufo }, { floor: 80, x: 0.83, size: 0.15, draw: planet },
  { floor: 95, x: 0.14, size: 0.11, draw: rocket }, { floor: 112, x: 0.86, size: 0.11, draw: ufo },
  { floor: 130, x: 0.13, size: 0.11, draw: planet }, { floor: 150, x: 0.83, size: 0.17, draw: galaxy },
  { floor: 172, x: 0.14, size: 0.11, draw: ufo }, { floor: 200, x: 0.17, size: 0.17, draw: galaxy },
];

/** 층마다의 하늘색. 사이는 섞어서 잇는다 */
const COLORS: [number, number[]][] = [
  [-6, [222, 244, 255]], [2, [150, 214, 255]], [9, [116, 184, 250]], [13, [196, 170, 236]], [17, [255, 160, 140]],
  [21, [190, 84, 154]], [25, [88, 56, 152]], [31, [38, 36, 98]], [40, [18, 17, 56]], [55, [9, 9, 30]],
  [80, [24, 11, 48]], [110, [8, 12, 38]], [150, [34, 12, 52]], [200, [5, 5, 14]],
];

function skyColor(floor: number) {
  const next = COLORS.findIndex(([at]) => at > floor);
  if (next === 0) return `rgb(${COLORS[0][1]})`;
  if (next < 0) return `rgb(${COLORS[COLORS.length - 1][1]})`;
  const [low, a] = COLORS[next - 1];
  const [high, b] = COLORS[next];
  const t = (floor - low) / (high - low);
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t))})`;
}

/** 화면 위쪽이 어두워 흰 글자를 써야 하는지. 끝나면 물러나서 보므로 기준이 조금 다르다 */
export const isNight = (count: number, over: boolean) => count >= (over ? 15 : 11);

const STARS_FROM = 20;
const noise = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

export type View = {
  width: number;
  height: number;
  /** 화면 가운데에 놓인 층(소수) */
  eye: number;
  /** 풍경에서 한 층의 높이(px) */
  unit: number;
  /** 끝나고 물러난 정도 0~1. 1 이면 탑의 바닥부터 꼭대기까지의 하늘이 한 화면에 들어온다 */
  pull: number;
  /** 풍경의 크기 0~1. 물러나면 작아진다 */
  scale: number;
  /** 쌓은 층수 */
  count: number;
};

export function drawSky(ctx: Ctx, { width, height, eye, unit, pull, scale, count }: View, now: number) {
  const altitude = (y: number) =>
    (eye + 9 - y * 10) * (1 - pull) + ((count * (0.6 - y)) / 0.44) * pull;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  for (let i = 0; i <= 12; i++) sky.addColorStop(i / 12, skyColor(altitude(i / 12)));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  const reach = height / 2 / unit + 6;
  for (let floor = Math.max(STARS_FROM, Math.floor(eye - reach)); floor < eye + reach; floor++) {
    // 별은 우주에 가까울수록 많아진다
    const many = floor < 30 ? 1 : floor < 40 ? 2 : 4;
    for (let i = 0; i < many; i++) {
      const seed = floor * 5 + i;
      const y = height / 2 - (floor + noise(seed + 0.5) - eye) * unit;
      // 아직 밝은 하늘에서는 보이지 않는다
      const dusk = Math.min(1, Math.max(0, (altitude(y / height) - 21) / 9));
      if (dusk <= 0) continue;
      const r = 0.7 + noise(seed + 0.2) ** 2 * 2.3;
      ctx.globalAlpha = dusk * (0.55 + Math.sin(now / 500 + seed) * 0.4);
      ctx.fillStyle = ["#ffffff", "#fef3c7", "#c7d2fe"][seed % 3];
      const x = noise(seed) * width;
      ctx.beginPath();
      ctx.moveTo(x, y - r * 2);
      ctx.quadraticCurveTo(x, y, x + r * 2, y);
      ctx.quadraticCurveTo(x, y, x, y + r * 2);
      ctx.quadraticCurveTo(x, y, x - r * 2, y);
      ctx.quadraticCurveTo(x, y, x, y - r * 2);
      ctx.fill();
    }
  }

  // 우주에서는 가끔 별똥별이 지나간다
  const turn = Math.floor(now / 3200);
  const t = (now % 3200) / 700;
  if (t < 1 && altitude(0.2) > 32) {
    const x = (0.25 + noise(turn) * 0.9) * width - t * width * 0.45;
    const y = (0.05 + noise(turn + 0.3) * 0.3) * height + t * width * 0.22;
    const tail = ctx.createLinearGradient(x, y, x + width * 0.2, y - width * 0.1);
    tail.addColorStop(0, "rgba(255,255,255,0.95)");
    tail.addColorStop(1, "rgba(255,255,255,0)");
    ctx.globalAlpha = Math.sin(t * Math.PI);
    ctx.strokeStyle = tail;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + width * 0.2, y - width * 0.1);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  for (const thing of THINGS) {
    const y = height / 2 - (thing.floor - eye) * unit;
    const size = thing.size * width * scale;
    if (y < -size * 2 || y > height + size * 2) continue;
    ctx.save();
    ctx.translate(thing.x * width + Math.sin(now / 2600 + thing.floor) * 7, y);
    ctx.scale(size, size);
    thing.draw(ctx, altitude(y / height) > 20, now);
    ctx.restore();
  }
}
