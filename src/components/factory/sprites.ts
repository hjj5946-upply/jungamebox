/** 젤리키우기 그림. 3D 로 렌더링해 둔 이미지를 발끝 기준으로 그린다 */

const FILES = import.meta.glob<string>("../../assets/factory/*.webp", { eager: true, import: "default", query: "?no-inline" });

export const spriteUrl = (name: string) => FILES[`../../assets/factory/${name}.webp`];

/** 렌더링할 때의 카메라: 가운데 x, 가운데 높이, 가로 절반 폭(모두 3D 단위) */
type View = readonly [x: number, y: number, half: number];
const HERO: View = [0, 1.12, 1.5];
const MACHINE_VIEWS: View[] = [
  [0, 0.75, 1.15], [0, 0.95, 1.25], [0, 1.12, 1.42], [0, 0.8, 1.3],
  [0.02, 0.78, 1.28], [0, 1.32, 1.6], [0, 0.9, 1.4], [0, 1, 1.4],
  [0, 1, 1.4], [0, 1, 1.35], [0, 1, 1.3], [0, 1, 1.35],
  [0, 1, 1.3], [0, 1.02, 1.3], [0, 1.18, 1.42], [0, 1, 1.3],
];
const viewOf = (name: string): View => {
  if (name.startsWith("hero")) return HERO;
  if (name.startsWith("island")) return [0, -0.43, 2.95];
  if (name.startsWith("kid")) return [0, 0.75, 1.1];
  if (name === "golden") return [0, 0.95, 1.3];
  if (/^m\d/.test(name)) return MACHINE_VIEWS[Number(name.slice(1))];
  return [0, 0, 1.08]; // 동전처럼 가운데가 기준인 그림
};

const images = new Map<string, HTMLImageElement>();
/** 아직 받지 못한 그림이면 null */
export function sprite(name: string) {
  let image = images.get(name);
  if (!image) {
    image = new Image();
    image.src = spriteUrl(name);
    images.set(name, image);
  }
  return image.complete && image.naturalWidth > 0 ? image : null;
}

/** (x, y)에 발을 두고 그린다. unit 은 3D 1단위의 화면 크기(px) */
export function drawSprite(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, unit: number, flip = false) {
  const image = sprite(name);
  if (!image) return;
  const [cx, cy, half] = viewOf(name);
  const w = half * 2 * unit;
  const h = (w * image.naturalHeight) / image.naturalWidth;
  ctx.save();
  ctx.translate(x, y);
  if (flip) ctx.scale(-1, 1);
  ctx.drawImage(image, -w / 2 - cx * unit, -h / 2 - cy * unit, w, h);
  ctx.restore();
}

/** 진화할 때 쓰는 빛나는 실루엣 */
const shines = new Map<string, HTMLCanvasElement>();
function shineOf(name: string) {
  const image = sprite(name);
  if (!image) return null;
  const cached = shines.get(name);
  if (cached) return cached;
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  ctx.globalCompositeOperation = "source-atop";
  const fill = ctx.createLinearGradient(0, 0, 0, canvas.height);
  fill.addColorStop(0, "#ffffff");
  fill.addColorStop(1, "#fde047");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  shines.set(name, canvas);
  return canvas;
}

export type Pose = {
  /** 음수면 납작, 양수면 길쭉 */
  squash: number;
  /** 윗부분이 쏠리는 정도 */
  lean: number;
  /** 출렁이는 물결의 세기와 시각 */
  wave: number;
  time: number;
  mood: "calm" | "happy" | "dizzy";
  blink: boolean;
  shine: boolean;
};

const SLICES = 72;

/** 주인공. 그림을 가로로 얇게 썰어 층마다 다르게 밀어서 진짜 젤리처럼 출렁이게 한다 */
export function drawHero(ctx: CanvasRenderingContext2D, form: number, x: number, y: number, unit: number, pose: Pose) {
  const name = `hero${form}`;
  const image = pose.shine ? shineOf(name) : sprite(name);
  if (!image) return;
  const [, cy, half] = HERO;
  const size = half * 2 * unit;
  const px = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  const foot = 0.5 + cy / (half * 2); // 그림 안에서 발의 세로 위치(0~1)
  const tall = 1 + pose.squash;
  const wide = 1 - pose.squash * 0.6;
  /** 발에서 up(px) 높이인 층이 옆으로 밀리는 거리 */
  const shift = (up: number) => {
    const v = Math.max(0, up / size);
    return pose.lean * up * 0.55 * (0.4 + v) + Math.sin(v * 6 - pose.time * 16) * pose.wave * size * 0.032 * v;
  };
  for (let i = 0; i < SLICES; i++) {
    const from = i / SLICES;
    const up = (foot - from) * size; // 이 층의 위쪽 끝
    const h = size / SLICES;
    ctx.drawImage(
      image, 0, from * px, px, px / SLICES,
      x - (size * wide) / 2 + shift(up - h / 2), y - up * (up > 0 ? tall : 1), size * wide, h * tall + 0.6,
    );
  }
  if (!pose.shine) drawFace(ctx, x + shift(0.62 * unit), y - 0.64 * unit * tall, unit * 1.12, pose);
}

const DARK = "#2a1020";

function drawFace(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, { mood, blink }: Pose) {
  const oval = (color: string, ox: number, oy: number, rx: number, ry: number) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(ox * s, oy * s, rx * s, ry * s, 0, 0, Math.PI * 2);
    ctx.fill();
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = 0.045 * s;
  ctx.strokeStyle = DARK;
  for (const k of [-1, 1]) {
    oval("rgb(255 96 136 / 0.5)", k * 0.46, 0.17, 0.1, 0.06);
    const ex = k * 0.29;
    ctx.beginPath();
    if (mood === "dizzy") {
      ctx.moveTo((ex + k * 0.08) * s, -0.09 * s);
      ctx.lineTo((ex - k * 0.05) * s, 0);
      ctx.lineTo((ex + k * 0.08) * s, 0.09 * s);
      ctx.stroke();
    } else if (mood === "happy") {
      ctx.arc(ex * s, 0.04 * s, 0.085 * s, Math.PI * 1.08, -Math.PI * 0.08);
      ctx.stroke();
    } else if (blink) {
      ctx.moveTo((ex - 0.08) * s, 0.02 * s);
      ctx.lineTo((ex + 0.08) * s, 0.02 * s);
      ctx.stroke();
    } else {
      oval(DARK, ex, 0, 0.088, 0.12);
      oval("#7a3a5c", ex, 0.05, 0.055, 0.05);
      oval("#ffffff", ex + 0.028, -0.045, 0.034, 0.042);
      oval("#ffffff", ex - 0.03, 0.05, 0.014, 0.017);
    }
  }
  ctx.beginPath();
  if (mood === "calm") {
    ctx.arc(0, 0.07 * s, 0.06 * s, 0.25, Math.PI - 0.25);
    ctx.stroke();
  } else {
    ctx.arc(0, 0.07 * s, 0.1 * s, 0, Math.PI);
    ctx.closePath();
    ctx.fillStyle = "#4a1022";
    ctx.fill();
    ctx.clip();
    oval("#ff6b81", 0, 0.17, 0.075, 0.05);
  }
  ctx.restore();
}
