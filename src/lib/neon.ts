/**
 * 캔버스용 네온 효과 모음 — 사다리타기와 핀볼룰렛이 함께 쓴다.
 *
 * 번쩍이는 빛은 shadowBlur 대신 미리 그려 둔 원형 그라데이션을 겹쳐 만든다.
 * shadowBlur 는 모바일에서 그릴 때마다 비용이 커서 공이 많으면 끊긴다.
 */

// 참가자 색. 어두운 바탕에서 서로 구분되는 순서로 놓았다.
export const NEON_COLORS = [
  "#22d3ee", "#f472b6", "#facc15", "#4ade80", "#a78bfa",
  "#fb923c", "#60a5fa", "#f87171", "#2dd4bf", "#e879f9",
];

/**
 * 캔버스는 투명하게 두고 사이트 배경 위에 바로 그린다. 그래서 색이 테마를 따라야 한다.
 * 다크에서는 빛을 더하고(lighter) 심지를 희게, 라이트에서는 그냥 덮어 그리고 심지를 뺀다.
 */
type NeonTheme = {
  dark: boolean;
  /** 바탕과 같은 색 (도형 속을 비워 보이게 할 때) */
  surface: string;
  /** 바탕 위에서 가장 또렷한 글자 색 */
  ink: string;
  /** 글자 테두리 */
  outline: string;
};

let theme: NeonTheme | null = null;

/** 프레임마다 호출한다. 테마가 바뀐 때에만 CSS 변수를 다시 읽는다. */
export function syncNeonTheme(): NeonTheme {
  const dark = document.documentElement.classList.contains("dark");
  if (theme?.dark === dark) return theme;
  const css = getComputedStyle(document.documentElement);
  const surface = css.getPropertyValue("--s-900").trim();
  theme = {
    dark,
    surface: `rgb(${surface})`,
    ink: dark ? "#ffffff" : `rgb(${css.getPropertyValue("--s-50").trim()})`,
    outline: `rgb(${surface} / 0.9)`,
  };
  return theme;
}

const isDark = () => theme?.dark ?? true;
const blend = (): GlobalCompositeOperation => (isDark() ? "lighter" : "source-over");

const GLOW_SIZE = 64;
const glowCache = new Map<string, HTMLCanvasElement>();

function glowSprite(color: string): HTMLCanvasElement {
  const cached = glowCache.get(color);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = GLOW_SIZE;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const half = GLOW_SIZE / 2;
    const g = ctx.createRadialGradient(half, half, 0, half, half, half);
    g.addColorStop(0, color);
    g.addColorStop(0.35, `${color}66`);
    g.addColorStop(1, `${color}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, GLOW_SIZE, GLOW_SIZE);
  }
  glowCache.set(color, canvas);
  return canvas;
}

/** 빛 번짐. color 는 #rrggbb 형식이어야 한다. */
export function drawGlow(
  ctx: CanvasRenderingContext2D,
  color: string,
  x: number,
  y: number,
  radius: number,
  alpha: number
) {
  if (alpha <= 0 || radius <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = blend();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.drawImage(glowSprite(color), x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

/** 네온관처럼 바깥은 번지고 가운데는 흰 선(다크에서만). 경로는 호출하는 쪽에서 미리 만든다. */
export function strokeNeon(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number,
  alpha = 1
) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalCompositeOperation = blend();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.16 * alpha;
  ctx.lineWidth = width * 4;
  ctx.stroke();
  ctx.globalAlpha = 0.35 * alpha;
  ctx.lineWidth = width * 2;
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = width;
  ctx.stroke();
  if (isDark()) {
    ctx.strokeStyle = "#ffffff";
    ctx.globalAlpha = 0.7 * alpha;
    ctx.lineWidth = width * 0.3;
    ctx.stroke();
  }
  ctx.restore();
}

type Spark = {
  x: number; y: number; vx: number; vy: number;
  life: number; max: number; size: number; color: string;
};
type Ring = { x: number; y: number; r: number; speed: number; life: number; max: number; color: string };

const MAX_SPARKS = 420;

/** 불꽃과 퍼지는 고리. 좌표 단위는 쓰는 쪽이 정한다(픽셀이든 물리 단위든). */
export function createSparks() {
  const sparks: Spark[] = [];
  const rings: Ring[] = [];

  return {
    burst(x: number, y: number, color: string, count: number, speed: number, size: number, life = 0.6) {
      for (let i = 0; i < count && sparks.length < MAX_SPARKS; i++) {
        const angle = Math.random() * Math.PI * 2;
        const v = speed * (0.3 + Math.random() * 0.7);
        const max = life * (0.5 + Math.random() * 0.5);
        sparks.push({
          x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
          life: max, max, size: size * (0.5 + Math.random() * 0.7), color,
        });
      }
    },
    ring(x: number, y: number, color: string, speed: number, life = 0.45) {
      rings.push({ x, y, r: 0, speed, life, max: life, color });
    },
    update(dt: number, gravity: number) {
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.life -= dt;
        if (s.life <= 0) {
          sparks[i] = sparks[sparks.length - 1];
          sparks.pop();
          continue;
        }
        s.vy += gravity * dt;
        s.vx *= Math.pow(0.2, dt);
        s.x += s.vx * dt;
        s.y += s.vy * dt;
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life -= dt;
        r.r += r.speed * dt;
        if (r.life <= 0) rings.splice(i, 1);
      }
    },
    draw(ctx: CanvasRenderingContext2D) {
      ctx.save();
      ctx.globalCompositeOperation = blend();
      for (const s of sparks) {
        const t = s.life / s.max;
        ctx.globalAlpha = t;
        ctx.fillStyle = t > 0.6 && isDark() ? "#ffffff" : s.color;
        const d = s.size * (0.4 + t * 0.6);
        ctx.fillRect(s.x - d / 2, s.y - d / 2, d, d);
      }
      for (const r of rings) {
        const t = r.life / r.max;
        ctx.globalAlpha = t * 0.9;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = Math.max(0.01, r.speed * 0.03 * t);
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    },
  };
}

/** 캔버스를 부모 크기와 화면 해상도에 맞춘다. 크기가 바뀌면 다시 맞추고, 해제 함수를 돌려준다. */
export function fitCanvas(
  canvas: HTMLCanvasElement,
  parent: HTMLElement,
  onResize: (width: number, height: number, dpr: number) => void
) {
  const measure = () => {
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w < 8 || h < 8) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    onResize(w, h, dpr);
  };
  measure();
  const observer = new ResizeObserver(measure);
  observer.observe(parent);
  return () => observer.disconnect();
}
