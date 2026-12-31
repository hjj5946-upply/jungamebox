import { drawGlow } from "../../lib/neon";
import { COMET, PLANETS, SUN } from "./engine";
import { PLANET_IMAGES } from "./looks";

export type Mood = "calm" | "happy" | "scared";
const SATURN = 7;

/** 그림은 빛을 넣지 않은 채 돌고, 음영은 언제나 같은 쪽에서 비춘다 */
function createShade() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const c = size / 2;
  ctx.beginPath();
  ctx.arc(c, c, c - 1, 0, Math.PI * 2);
  ctx.clip();
  const dark = ctx.createRadialGradient(c * 0.72, c * 0.62, c * 0.35, c * 0.85, c * 0.8, c * 1.28);
  dark.addColorStop(0, "rgba(20,10,60,0)");
  dark.addColorStop(0.55, "rgba(20,10,60,0.08)");
  dark.addColorStop(1, "rgba(20,10,60,0.55)");
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, size, size);
  const light = ctx.createRadialGradient(c * 0.62, c * 0.48, 0, c * 0.62, c * 0.48, c * 0.62);
  light.addColorStop(0, "rgba(255,255,255,0.5)");
  light.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, size, size);
  return canvas;
}

export function createPlanetArt() {
  const images = PLANET_IMAGES.map((src) => {
    const image = new Image();
    image.src = src;
    return image;
  });
  const shade = createShade();

  /** 얼굴. look 은 바라보는 쪽(길이 1 이하) */
  const face = (ctx: CanvasRenderingContext2D, tier: number, r: number, mood: Mood, blink: boolean, look: { x: number; y: number }) => {
    const x = look.x * r * 0.13;
    const y = look.y * r * 0.1 + r * 0.04;
    const gap = r * 0.33;
    const ink = "#2a1836";
    ctx.lineCap = "round";
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;
    ctx.lineWidth = Math.max(1.2, r * 0.075);
    if (tier === SUN && mood !== "scared") {
      // 태양은 선글라스
      ctx.beginPath();
      ctx.roundRect(x - gap * 1.75, y - r * 0.2, gap * 1.55, r * 0.34, r * 0.13);
      ctx.roundRect(x + gap * 0.2, y - r * 0.2, gap * 1.55, r * 0.34, r * 0.13);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - gap * 1.7, y - r * 0.14);
      ctx.lineTo(x + gap * 1.7, y - r * 0.14);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.75)";
      ctx.beginPath();
      for (const side of [-1.35, 0.6]) {
        ctx.moveTo(x + gap * side, y + r * 0.02);
        ctx.lineTo(x + gap * (side + 0.35), y - r * 0.09);
      }
      ctx.stroke();
      ctx.strokeStyle = ink;
    } else {
      for (const side of [-1, 1]) {
        const ex = x + side * gap;
        ctx.beginPath();
        if (mood === "happy") {
          ctx.arc(ex, y + r * 0.06, r * 0.13, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
        } else if (blink) {
          ctx.moveTo(ex - r * 0.1, y);
          ctx.lineTo(ex + r * 0.1, y);
          ctx.stroke();
        } else {
          const wide = mood === "scared" ? 1.25 : 1;
          ctx.ellipse(ex, y, r * 0.105 * wide, r * 0.145 * wide, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#ffffff";
          ctx.beginPath();
          ctx.arc(ex - r * 0.03, y - r * 0.055, r * 0.045, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = ink;
        }
      }
    }
    ctx.fillStyle = "rgba(255,90,130,0.45)";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(x + side * gap * 1.55, y + r * 0.2, r * 0.11, r * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = ink;
    ctx.beginPath();
    if (mood === "scared") {
      ctx.ellipse(x, y + r * 0.3, r * 0.08, r * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (mood === "happy") {
      ctx.arc(x, y + r * 0.18, r * 0.16, 0, Math.PI);
      ctx.fill();
    } else {
      ctx.arc(x, y + r * 0.17, r * 0.11, Math.PI * 0.12, Math.PI * 0.88);
      ctx.stroke();
    }
  };

  const ring = (ctx: CanvasRenderingContext2D, r: number, front: boolean) => {
    for (const [far, wide, color] of [[1.5, 0.14, "#c98f52"], [1.34, 0.1, "#ffe2ae"], [1.68, 0.06, "#e9bd80"]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = r * wide;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.ellipse(0, 0, r * far, r * far * 0.27, -0.32, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2);
      ctx.stroke();
    }
  };

  /** (x, y) 와 r 은 화면 단위. turn 은 그림이 돈 각도 */
  return (ctx: CanvasRenderingContext2D, tier: number, x: number, y: number, r: number, turn = 0, mood: Mood = "calm", blink = false, look = { x: 0, y: 0 }) => {
    if (r < 0.5) return;
    if (tier === COMET) {
      drawGlow(ctx, "#22d3ee", x, y, r * 2.6, 0.8);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(turn);
      for (const [size, color] of [[1.05, "#0891b2"], [0.86, "#67e8f9"], [0.5, "#ecfeff"]] as const) {
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const far = r * size * (i % 2 ? 0.55 : 1.05);
          ctx.lineTo(Math.sin((i * Math.PI) / 5) * far, -Math.cos((i * Math.PI) / 5) * far);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    if (tier === SUN) drawGlow(ctx, "#ffa51f", x, y, r * 1.7, 0.75);
    ctx.save();
    ctx.translate(x, y);
    if (tier === SATURN) ring(ctx, r, false);
    const image = images[tier];
    ctx.save();
    // 줄무늬가 있는 큰 행성은 살짝만 기울여 얼굴과 어울리게 한다
    ctx.rotate(tier >= SATURN - 1 && tier < SUN ? Math.sin(turn) * 0.5 : turn);
    if (image.complete && image.naturalWidth) ctx.drawImage(image, -r, -r, r * 2, r * 2);
    else {
      ctx.fillStyle = "#a5a5b5";
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (tier === SUN) ctx.globalAlpha *= 0.45; // 스스로 빛나므로 그늘이 옅다
    ctx.drawImage(shade, -r, -r, r * 2, r * 2);
    if (tier === SUN) ctx.globalAlpha /= 0.45;
    if (tier === SATURN) ring(ctx, r, true);
    if (r > 7) face(ctx, tier, r, mood, blink, look);
    ctx.restore();
  };
}

/** 빛을 삼키는 구멍과 둘레를 도는 원반 */
export function drawHole(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, now: number) {
  drawGlow(ctx, "#a855f7", x, y, r * 3.2, 0.8);
  ctx.save();
  ctx.translate(x, y);
  for (const [far, wide, color, speed] of [[1.75, 0.2, "#7c3aed", 1], [1.45, 0.24, "#f97316", 1.7], [1.18, 0.2, "#fde68a", 2.6]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = r * wide;
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const from = (now / 260) * speed + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(0, 0, r * far, from, from + 1.5);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#0b0418";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export const nameOf = (tier: number) => (tier === COMET ? "혜성" : tier < PLANETS.length ? PLANETS[tier].name : "블랙홀");
