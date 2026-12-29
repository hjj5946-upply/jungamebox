import { SUITS, type Card, type Suit } from "./cards";

/** 카드는 가로 100, 세로 140 인 칸에 가운데를 원점으로 그린다 */
export const CARD_RATIO = 1.4;
const UNIT_W = 100;
const UNIT_H = UNIT_W * CARD_RATIO;
export const CORNER = 0.07; // 카드 폭에 대한 모서리 둥글기

const PAPER = "#fffdf6";
const RED = "#c81e2b";
const BLACK = "#1c1c22";
const GOLD = "#d9a441";
const SKIN = "#f4d6b5";
const SERIF = 'Georgia, "Times New Roman", serif';

const suitPaths = new Map<Suit, Path2D>();
const suitPath = (suit: Suit) => {
  let path = suitPaths.get(suit);
  if (!path) suitPaths.set(suit, (path = new Path2D(SUITS[suit].path)));
  return path;
};
export const suitColor = (suit: Suit) => (SUITS[suit].red ? RED : BLACK);

export function drawSuit(ctx: CanvasRenderingContext2D, suit: Suit, x: number, y: number, size: number, color: string, turned = false) {
  ctx.save();
  ctx.translate(x, y);
  if (turned) ctx.rotate(Math.PI);
  ctx.scale(size / 100, size / 100);
  ctx.translate(-50, -50);
  ctx.fillStyle = color;
  ctx.fill(suitPath(suit));
  ctx.restore();
}

/** 카드 크기의 그림을 미리 그려 둔다. 휘는 카드는 이 그림을 잘라 붙여 만든다 */
function bitmap(width: number, dpr: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(width * CARD_RATIO * dpr);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.scale(canvas.width / UNIT_W, canvas.height / UNIT_H);
    ctx.translate(UNIT_W / 2, UNIT_H / 2);
    paint(ctx);
  }
  return canvas;
}

function panel(ctx: CanvasRenderingContext2D, inset: number, radius: number) {
  ctx.beginPath();
  ctx.roundRect(-UNIT_W / 2 + inset, -UNIT_H / 2 + inset, UNIT_W - inset * 2, UNIT_H - inset * 2, radius);
}

/* ── 뒷면: 자주색 바탕에 금색 무늬 ── */
export const paintBack = (width: number, dpr: number) =>
  bitmap(width, dpr, (ctx) => {
    panel(ctx, 0, CORNER * UNIT_W);
    ctx.fillStyle = PAPER;
    ctx.fill();
    panel(ctx, 4, 4.5);
    ctx.fillStyle = "#7a1530";
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.strokeStyle = "#a8324d";
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    for (let i = -130; i <= 130; i += 9) {
      ctx.moveTo(i - 70, -70);
      ctx.lineTo(i + 70, 70);
      ctx.moveTo(i + 70, -70);
      ctx.lineTo(i - 70, 70);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 1;
    panel(ctx, 7.5, 3);
    ctx.stroke();

    // 가운데 꽃잎 장식
    ctx.fillStyle = "#5c0f24";
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 12; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 6);
      ctx.beginPath();
      ctx.ellipse(0, -15, 4, 9.5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const order: Suit[] = ["spade", "heart", "club", "diamond"];
    order.forEach((suit, i) => {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      drawSuit(ctx, suit, 0, i % 2 ? -34.5 : -42, i % 2 ? 8 : 11, GOLD); // 좌우는 폭이 좁다
      ctx.restore();
    });
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(0, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  });

/* ── 앞면 ── */
const L = -19;
const R = 19;
// [가로, 세로]. 아래쪽 무늬는 실제 카드처럼 거꾸로 그린다
const PIPS: Record<string, [number, number][]> = {
  "2": [[0, -46], [0, 46]],
  "3": [[0, -46], [0, 0], [0, 46]],
  "4": [[L, -46], [R, -46], [L, 46], [R, 46]],
  "5": [[L, -46], [R, -46], [0, 0], [L, 46], [R, 46]],
  "6": [[L, -46], [R, -46], [L, 0], [R, 0], [L, 46], [R, 46]],
  "7": [[L, -46], [R, -46], [0, -23], [L, 0], [R, 0], [L, 46], [R, 46]],
  "8": [[L, -46], [R, -46], [0, -23], [L, 0], [R, 0], [0, 23], [L, 46], [R, 46]],
  "9": [[L, -48], [R, -48], [L, -16], [R, -16], [0, 0], [L, 16], [R, 16], [L, 48], [R, 48]],
  "10": [[L, -48], [R, -48], [0, -32], [L, -16], [R, -16], [L, 16], [R, 16], [0, 32], [L, 48], [R, 48]],
};

export const paintFace = (card: Card, width: number, dpr: number) =>
  bitmap(width, dpr, (ctx) => {
    const color = suitColor(card.suit);
    panel(ctx, 0, CORNER * UNIT_W);
    ctx.fillStyle = PAPER;
    ctx.fill();
    panel(ctx, 0.4, CORNER * UNIT_W);
    ctx.strokeStyle = "#d6d0c0";
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 무늬를 바깥쪽, 숫자를 안쪽에 둔다. 모서리부터 들출 때 숫자가 가장 늦게 보인다
    for (const turned of [false, true]) {
      ctx.save();
      if (turned) ctx.rotate(Math.PI);
      drawSuit(ctx, card.suit, -41, -61, 10, color);
      ctx.fillStyle = color;
      ctx.font = `700 17px ${SERIF}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillText(card.value, -41, -42, 14);
      ctx.restore();
    }

    if (card.value === "A") paintAce(ctx, card.suit, color);
    else if (PIPS[card.value]) {
      for (const [x, y] of PIPS[card.value]) drawSuit(ctx, card.suit, x, y, card.value === "10" ? 16 : 18, color, y > 0);
    } else paintCourt(ctx, card, color);
  });

function paintAce(ctx: CanvasRenderingContext2D, suit: Suit, color: string) {
  ctx.strokeStyle = GOLD;
  for (let i = 0; i < 24; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 12);
    ctx.lineWidth = i % 2 ? 0.7 : 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.lineTo(0, i % 2 ? -36 : -40);
    ctx.stroke();
    ctx.restore();
  }
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, 29.5, 0, Math.PI * 2);
  ctx.stroke();
  drawSuit(ctx, suit, 0, 0, 40, color);
}

/** 그림 카드. 위쪽 반만 그리고 반 바퀴 돌려 한 번 더 그린다 */
function paintCourt(ctx: CanvasRenderingContext2D, card: Card, color: string) {
  const red = SUITS[card.suit].red;
  const main = red ? "#b3202c" : "#1f3a7a";
  const sub = red ? "#1f3a7a" : "#b3202c";
  const box = () => {
    ctx.beginPath();
    ctx.rect(-31, -56, 62, 112);
  };
  box();
  ctx.fillStyle = "#faf0d8";
  ctx.fill();

  for (const turned of [false, true]) {
    ctx.save();
    if (turned) ctx.rotate(Math.PI);
    ctx.beginPath();
    ctx.rect(-31, -56, 62, 56);
    ctx.clip();
    drawSuit(ctx, card.suit, -22, -46, 13, color);
    paintFigure(ctx, card, main, sub);
    ctx.restore();
  }
  // 두 사람이 만나는 금색 띠
  ctx.fillStyle = GOLD;
  ctx.fillRect(-31, -1.8, 62, 3.6);
  ctx.fillStyle = main;
  for (let x = -27; x <= 27; x += 9) {
    ctx.beginPath();
    ctx.arc(x, 0, 1, 0, Math.PI * 2);
    ctx.fill();
  }
  box();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function paintFigure(ctx: CanvasRenderingContext2D, { value, suit }: Card, main: string, sub: string) {
  const shape = (fill: string, points: number[]) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fill();
  };
  const oval = (fill: string, x: number, y: number, rx: number, ry: number) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  const hair = value === "K" ? "#8a8f98" : value === "Q" ? "#6b3a1e" : "#c98a2b";

  // 뒷머리
  if (value === "Q") {
    oval(hair, 0, -27, 13, 14);
    shape(hair, [-13, -27, 13, -27, 15, -12, -15, -12]);
  } else oval(hair, 0, -29, 11.5, value === "J" ? 11 : 10);

  // 옷
  shape(main, [-31, 0, -28, -12, -10, -19, 10, -19, 28, -12, 31, 0]);
  shape(sub, [-10, -19, 10, -19, 7, 0, -7, 0]);
  shape(GOLD, [-13, -18, -9, -20, -5, 0, -9, 0]);
  shape(GOLD, [13, -18, 9, -20, 5, 0, 9, 0]);
  for (const y of [-11, -5]) oval(GOLD, 0, y, 1.4, 1.4);
  for (const x of [-21, 21]) drawSuit(ctx, suit, x, -6.5, 6.5, GOLD);

  // 목과 얼굴
  shape("#e5bd97", [-4, -24, 4, -24, 5, -17, 0, -14, -5, -17]);
  oval(SKIN, 0, -30, 8.2, 10);
  if (value === "K") {
    // 수염
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-8.4, -30);
    ctx.quadraticCurveTo(-9, -15, 0, -13);
    ctx.quadraticCurveTo(9, -15, 8.4, -30);
    ctx.quadraticCurveTo(5, -25.5, 0, -26.5);
    ctx.quadraticCurveTo(-5, -25.5, -8.4, -30);
    ctx.fill();
  }
  if (value === "Q") {
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.moveTo(-9, -29);
    ctx.quadraticCurveTo(-7, -37, 0, -38);
    ctx.quadraticCurveTo(7, -37, 9, -29);
    ctx.lineTo(9, -41);
    ctx.lineTo(-9, -41);
    ctx.fill();
    for (const x of [-5.2, 5.2]) oval("rgba(224, 90, 90, 0.35)", x, -27, 1.9, 1.3);
  }
  if (value === "J") shape(hair, [-9, -29, -8, -37, 8, -37, 9, -29, 6, -34, -6, -34]);

  // 이목구비
  ctx.lineCap = "round";
  ctx.strokeStyle = "#3b2a20";
  ctx.lineWidth = 0.8;
  for (const x of [-3.3, 3.3]) {
    oval("#2a1c14", x, -30.5, 0.95, 1.2);
    ctx.beginPath();
    ctx.moveTo(x - 1.8, -33.2);
    ctx.quadraticCurveTo(x, -34.2, x + 1.8, -33.2);
    ctx.stroke();
  }
  ctx.strokeStyle = "#c79a74";
  ctx.beginPath();
  ctx.moveTo(0, -30);
  ctx.lineTo(-0.9, -27.3);
  ctx.lineTo(0.5, -27.1);
  ctx.stroke();
  ctx.strokeStyle = "#a8323a";
  ctx.lineWidth = value === "Q" ? 1.3 : 0.9;
  ctx.beginPath();
  ctx.moveTo(-1.8, -24.3);
  ctx.quadraticCurveTo(0, -23.2, 1.8, -24.3);
  ctx.stroke();

  // 머리 장식
  if (value === "K") {
    shape(GOLD, [-10, -37, -12, -50, -5.5, -44, 0, -53, 5.5, -44, 12, -50, 10, -37]);
    shape(main, [-10, -37, -10.4, -40, 10.4, -40, 10, -37]);
    for (const [x, y] of [[-12, -50], [0, -53], [12, -50]]) oval(sub, x, y, 1.7, 1.7);
  } else if (value === "Q") {
    shape(GOLD, [-9.5, -38, -11, -45, -6, -42, -3.5, -48, 0, -43, 3.5, -48, 6, -42, 11, -45, 9.5, -38]);
    for (const x of [-3.5, 3.5]) oval(sub, x, -48, 1.4, 1.4);
    oval(sub, 0, -40.3, 1.5, 1.5);
  } else {
    // 깃털 모자
    ctx.strokeStyle = sub;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(6, -41);
    ctx.quadraticCurveTo(13, -53, 23, -48);
    ctx.stroke();
    oval(main, 0, -40.5, 13, 5.5);
    shape(GOLD, [-10.5, -36, -10.5, -38.6, 10.5, -38.6, 10.5, -36]);
    oval(GOLD, 7, -41.5, 1.8, 1.8);
  }

  // 손에 든 것: 킹은 검, 퀸은 꽃, 잭은 창
  if (value === "Q") {
    ctx.strokeStyle = "#3f7d4a";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(23, -8);
    ctx.lineTo(23, -24);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5 - Math.PI / 2;
      oval(sub, 23 + Math.cos(a) * 2.8, -27 + Math.sin(a) * 2.8, 2.1, 2.1);
    }
    oval(GOLD, 23, -27, 1.7, 1.7);
  } else if (value === "K") {
    shape("#b8c0cc", [21.4, -16, 21.4, -46, 23, -50, 24.6, -46, 24.6, -16]);
    shape(GOLD, [18, -17.5, 28, -17.5, 28, -15, 18, -15]);
  } else {
    shape("#8a5a32", [-23.8, -2, -23.8, -30, -22.2, -30, -22.2, -2]);
    shape("#b8c0cc", [-23, -38, -20, -31, -23, -28, -26, -31]);
  }
  oval(SKIN, value === "J" ? -23 : 23, -11.5, 3, 2.6);
}
