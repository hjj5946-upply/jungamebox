import { CARD_RATIO, CORNER } from "./cardArt";

/**
 * 종이가 말리듯 휘는 카드.
 *
 * 들린 쪽이 반지름 R 인 원통을 타고 넘어와 반대편으로 눕는다고 보고, 원통 부분은 가는 띠로 잘라
 * 띠마다 눌린 비율만큼 줄여 그린다. 위에서 볼 때 원통의 앞 절반까지는 뒷면이, 그 뒤로는 앞면이 보인다.
 * 좌표는 카드 한가운데가 원점이다.
 */
export type Curl = {
  /** 들리는 쪽 방향(라디안). 0 = 오른쪽 끝, π/2 = 아래쪽 끝 */
  angle: number;
  /** 들린 끝이 끌려온 거리(px) */
  pull: number;
};

const STRIPS = 16;

/** angle 방향으로 잰 카드 길이 */
export const extentOf = (width: number, angle: number) =>
  width * Math.abs(Math.cos(angle)) + width * CARD_RATIO * Math.abs(Math.sin(angle));

const maxRadius = (width: number) => width * 0.1;

/** 끌어당긴 거리가 짧을 때는 원통도 작아야 끝이 손가락을 정확히 따라온다 */
const radiusOf = (width: number, pull: number) => Math.min(maxRadius(width), pull / Math.PI);

/** 바닥에서 떨어진 부분의 길이 */
export const liftedOf = (width: number, pull: number) => (pull + Math.PI * radiusOf(width, pull)) / 2;

/** 카드가 완전히 넘어가는 pull */
export const fullPull = (width: number, angle: number) => 2 * extentOf(width, angle) + Math.PI * maxRadius(width);

/** 완전히 넘어갔을 때 카드 중심이 옮겨 간 거리 (angle 의 반대 방향) */
export const flippedShift = (width: number, angle: number) => extentOf(width, angle) + Math.PI * maxRadius(width);

export function drawCurl(
  ctx: CanvasRenderingContext2D,
  width: number,
  { angle, pull }: Curl,
  back: HTMLCanvasElement,
  face: HTMLCanvasElement,
  faceTurned: boolean,
  /** 들린 자리 아래 그림자의 진하기. 카드가 더미를 떠나면 비칠 바닥이 없으므로 0 으로 줄인다 */
  ground: number
) {
  const height = width * CARD_RATIO;
  const far = width + height;
  const half = extentOf(width, angle) / 2;
  const r = radiusOf(width, pull);
  const fold = half - liftedOf(width, pull); // 여기부터 들린다
  const flat = fold + Math.PI * r; // 여기부터는 뒤집혀 눕는다

  const outline = (grow = 0) => {
    ctx.beginPath();
    ctx.roundRect(-width / 2 - grow, -height / 2 - grow, width + grow * 2, height + grow * 2, width * CORNER + grow);
  };

  /** 카드의 from~to 구간을 at 부터 scale 배로 옮겨 그린다. 음수 배율이면 뒤집힌 부분이다 */
  const strip = (from: number, to: number, at: number, scale: number, paint: () => void) => {
    ctx.save();
    ctx.rotate(angle);
    ctx.translate(at - scale * from, 0);
    ctx.scale(scale, 1);
    ctx.beginPath();
    ctx.rect(from - 0.8, -far, to - from + 0.8, far * 2); // 띠 사이에 틈이 보이지 않게 조금 겹친다
    ctx.clip();
    ctx.rotate(-angle);
    paint();
    ctx.restore();
  };
  const drawBack = () => ctx.drawImage(back, -width / 2, -height / 2, width, height);
  const drawFace = () => {
    ctx.save();
    ctx.scale(-1, 1);
    if (faceTurned) ctx.rotate(Math.PI);
    ctx.drawImage(face, -width / 2, -height / 2, width, height);
    ctx.restore();
  };
  const shade = (fill: string | CanvasGradient) => {
    outline();
    ctx.fillStyle = fill;
    ctx.fill();
  };

  // 아직 바닥에 붙은 부분
  if (fold > -half) strip(-far, fold, -far, 1, drawBack);
  if (pull <= 0) return;

  // 들린 자리 아래에 지는 그림자
  ctx.save();
  outline();
  ctx.clip();
  ctx.rotate(angle);
  const under = ctx.createLinearGradient(fold, 0, fold + r * 4, 0);
  under.addColorStop(0, `rgba(0, 0, 0, ${0.5 * ground})`);
  under.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = under;
  ctx.fillRect(fold, -far, r * 4, far * 2);
  ctx.restore();

  // 넘어온 부분이 카드 위에 드리우는 그림자
  if (flat < half) {
    for (let grow = 1; grow <= 13; grow += 2) {
      strip(flat, far, fold, -1, () => {
        outline(grow * Math.min(1, r / maxRadius(width)));
        ctx.fillStyle = "rgba(0, 0, 0, 0.042)";
        ctx.fill();
      });
    }
  }

  // 원통을 타고 넘어오는 부분
  const step = (Math.PI * r) / STRIPS;
  for (let i = 0; i < STRIPS; i++) {
    const from = fold + i * step;
    if (from > half) break;
    const a0 = (i / STRIPS) * Math.PI;
    const a1 = ((i + 1) / STRIPS) * Math.PI;
    const at = fold + r * Math.sin(a0);
    const scale = (r * (Math.sin(a1) - Math.sin(a0))) / step;
    if (Math.abs(scale) < 0.01) continue;
    const front = i >= STRIPS / 2;
    const tilt = Math.sin((a0 + a1) / 2);
    strip(from, from + step, at, scale, () => {
      if (front) drawFace();
      else drawBack();
      shade(front ? `rgba(60, 40, 20, ${0.42 * tilt})` : `rgba(0, 0, 0, ${0.4 * tilt * tilt})`);
      // 종이가 꺾이며 받는 빛
      if (!front) shade(`rgba(255, 255, 255, ${0.28 * Math.max(0, 1 - Math.abs(tilt - 0.45) * 3)})`);
    });
  }

  // 뒤집혀 누운 부분
  if (flat < half) {
    strip(flat, far, fold, -1, () => {
      drawFace();
      const nx = Math.cos(angle);
      const ny = Math.sin(angle);
      const g = ctx.createLinearGradient(nx * flat, ny * flat, nx * (flat + r * 3), ny * (flat + r * 3));
      g.addColorStop(0, "rgba(60, 40, 20, 0.12)");
      g.addColorStop(1, "rgba(60, 40, 20, 0)");
      shade(g);
    });
  }
}
