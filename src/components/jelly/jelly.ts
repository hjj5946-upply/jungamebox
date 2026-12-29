/** 젤리 한 마리의 모양과 표정. 반지름 1 인 칸에 그리고 크기는 호출하는 쪽에서 정한다 */

type Look = { name: string; base: string; light: string; dark: string; radius: (a: number) => number };

export type Mood = "calm" | "sing" | "happy" | "worry" | "melt" | "point";

const TAU = Math.PI * 2;
/** 모서리가 n 개인 도형. soft 가 클수록 원에 가깝다. turn 은 첫 모서리의 방향 */
const polygon = (n: number, soft: number, turn = -Math.PI / 2) => (a: number) => {
  const part = TAU / n;
  const local = ((((a - turn) % part) + part) % part) - part / 2;
  return soft + ((1 - soft) * Math.cos(Math.PI / n)) / Math.cos(local);
};
const bump = (a: number, at: number, wide: number) => {
  const d = Math.atan2(Math.sin(a - at), Math.cos(a - at)) / wide;
  return Math.exp(-d * d);
};

// 색만이 아니라 윤곽으로도 구분되게 한다
export const LOOKS: Look[] = [
  { name: "초록 동글이", base: "#10b981", light: "#6ee7b7", dark: "#047857", radius: () => 0.92 },
  { name: "빨강 고양이", base: "#f43f5e", light: "#fda4af", dark: "#be123c", radius: (a) => 0.84 + 0.3 * (bump(a, -2.25, 0.2) + bump(a, -0.89, 0.2)) },
  { name: "남색 네모", base: "#6366f1", light: "#a5b4fc", dark: "#4338ca", radius: (a) => 1.1 * polygon(4, 0.1, Math.PI / 4)(a) },
  { name: "노랑 별", base: "#f59e0b", light: "#fde68a", dark: "#b45309", radius: (a) => 0.84 + 0.15 * Math.cos(5 * (a + Math.PI / 2)) },
  { name: "하늘 물방울", base: "#06b6d4", light: "#a5f3fc", dark: "#0e7490", radius: (a) => 0.82 + 0.32 * bump(a, -Math.PI / 2, 0.34) },
  { name: "분홍 꽃", base: "#d946ef", light: "#f5d0fe", dark: "#a21caf", radius: (a) => 0.88 + 0.08 * Math.cos(8 * a) },
  { name: "연두 세모", base: "#84cc16", light: "#d9f99d", dark: "#4d7c0f", radius: (a) => 1.16 * polygon(3, 0.12)(a) },
  { name: "주황 토끼", base: "#f97316", light: "#fed7aa", dark: "#c2410c", radius: (a) => 0.8 + 0.42 * (bump(a, -1.86, 0.15) + bump(a, -1.28, 0.15)) },
];

const FLOOR = 0.8; // 바닥에 닿는 높이. 아래를 평평하게 눌러 앉은 것처럼 보이게 한다
const ROUND = 0.12; // 같은 색으로 굵게 둘러 모서리를 둥글린다
export const FOOT = FLOOR + ROUND / 2;
const INK = "#27181d";

const outline = ({ radius }: Look, grow: number) => {
  const path = new Path2D();
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * TAU;
    const r = radius(a) * 0.94 + grow;
    path.lineTo(Math.cos(a) * r, Math.min(FLOOR + grow, Math.sin(a) * r));
  }
  path.closePath();
  return path;
};
const outlines = LOOKS.map((look) => outline(look, 0));
const covers = LOOKS.map((look) => outline(look, ROUND / 2 + 0.03));

export type JellyView = {
  mood: Mood;
  /** 노래하는 밝기 0~1 */
  lit: number;
  blink: boolean;
  time: number;
  /** 흐리게 보일 때 위에 덮는 바탕색. 투명도를 낮추면 겹친 테두리가 비친다 */
  veil: string | null;
};

export function drawJelly(ctx: CanvasRenderingContext2D, pad: number, { mood, lit, blink, time, veil }: JellyView) {
  const look = LOOKS[pad];
  const path = outlines[pad];

  // 정답을 알려주려고 든 손. 몸 뒤에서 나온다
  if (mood === "point") {
    ctx.save();
    ctx.strokeStyle = look.base;
    ctx.lineCap = "round";
    ctx.lineWidth = 0.24;
    ctx.beginPath();
    ctx.moveTo(0.55, 0.1);
    ctx.quadraticCurveTo(1.05, -0.1, 0.98 + Math.sin(time * 11) * 0.12, -0.72);
    ctx.stroke();
    ctx.restore();
  }

  const g = ctx.createLinearGradient(0, -1, 0, FLOOR);
  g.addColorStop(0, look.light);
  g.addColorStop(0.45, look.base);
  g.addColorStop(1, look.dark);
  ctx.fillStyle = g;
  ctx.strokeStyle = g;
  ctx.lineWidth = ROUND;
  ctx.lineJoin = "round";
  ctx.fill(path);
  ctx.stroke(path);

  // 속이 비치는 느낌: 안쪽 아래가 밝다
  ctx.save();
  ctx.clip(path);
  const inner = ctx.createRadialGradient(0, 0.62, 0, 0, 0.62, 0.8);
  inner.addColorStop(0, `${look.light}cc`);
  inner.addColorStop(1, `${look.light}00`);
  ctx.fillStyle = inner;
  ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
  if (lit > 0) {
    ctx.globalAlpha = lit * 0.5;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
  }
  ctx.restore();

  // 윤기
  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  ctx.beginPath();
  ctx.ellipse(-0.4, -0.42, 0.15, 0.09, -0.7, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-0.56, -0.22, 0.045, 0, TAU);
  ctx.fill();

  drawFace(ctx, mood, blink, time);

  if (veil) {
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = veil;
    ctx.fill(covers[pad]);
    ctx.globalAlpha = 1;
  }
}

function drawFace(ctx: CanvasRenderingContext2D, mood: Mood, blink: boolean, time: number) {
  ctx.fillStyle = INK;
  ctx.strokeStyle = INK;
  ctx.lineCap = "round";
  ctx.lineWidth = 0.07;
  const line = (draw: () => void) => {
    ctx.beginPath();
    draw();
    ctx.stroke();
  };

  for (const side of [-1, 1]) {
    const x = side * 0.27;
    if (mood === "happy" || mood === "sing") {
      line(() => ctx.arc(x, 0.04, 0.1, Math.PI * 1.1, Math.PI * 1.9)); // ^ ^
    } else if (mood === "melt") {
      line(() => {
        ctx.moveTo(x - 0.08, -0.08);
        ctx.lineTo(x + 0.08, 0.08);
        ctx.moveTo(x + 0.08, -0.08);
        ctx.lineTo(x - 0.08, 0.08);
      });
    } else if (blink) {
      line(() => {
        ctx.moveTo(x - 0.09, 0);
        ctx.lineTo(x + 0.09, 0);
      });
    } else {
      const big = mood === "worry" ? 1.25 : 1;
      ctx.beginPath();
      ctx.ellipse(x, 0, 0.085 * big, 0.12 * big, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(x - 0.025, -0.045, 0.034, 0, TAU);
      ctx.fill();
      ctx.fillStyle = INK;
    }
    if (mood === "worry") {
      line(() => {
        ctx.moveTo(x - side * 0.1, -0.27);
        ctx.lineTo(x + side * 0.1, -0.2);
      });
    }
    // 볼
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.beginPath();
    ctx.ellipse(side * 0.46, 0.18, 0.09, 0.055, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = INK;
  }

  if (mood === "sing" || mood === "point") {
    const open = mood === "sing" ? 0.2 : 0.12;
    ctx.beginPath();
    ctx.ellipse(0, 0.27, 0.14, open, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#fb7185";
    ctx.beginPath();
    ctx.ellipse(0, 0.27 + open * 0.5, 0.08, open * 0.4, 0, 0, TAU);
    ctx.fill();
  } else if (mood === "worry") {
    line(() => {
      for (let i = 0; i <= 8; i++) ctx.lineTo(-0.16 + i * 0.04, 0.26 + Math.sin(i * 1.6 + time * 18) * 0.035);
    });
    // 땀방울
    ctx.fillStyle = "#e0f2fe";
    ctx.beginPath();
    ctx.ellipse(0.55, -0.3 + ((time * 0.9) % 0.4), 0.05, 0.08, 0, 0, TAU);
    ctx.fill();
  } else if (mood === "melt") {
    line(() => ctx.arc(0, 0.36, 0.11, Math.PI * 1.15, Math.PI * 1.85));
  } else {
    line(() => ctx.arc(0, 0.12, mood === "happy" ? 0.18 : 0.12, Math.PI * 0.15, Math.PI * 0.85));
  }
}
