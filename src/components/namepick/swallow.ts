/**
 * 제비 그림. 홈 아이콘(swallow.webp)과 같은 색과 굵은 선으로 그리되 날개가 움직인다.
 * 오른쪽을 보는 모습이 기준이고 원점은 몸통 가운데, 길이는 약 2.9단위다.
 */

const OUTLINE = "#11131f";
const BACK = "#525e79";
const WING_FAR = "#3f485f";
const BELLY = "#f1f4fd";
const CHEEK = "#ff9aa8";

/** 부리 끝 위치 (쪽지를 무는 자리) */
export const BEAK = { x: 1.42, y: -0.24 };

function wing(ctx: CanvasRenderingContext2D, color: string, lift: number, x: number) {
  ctx.save();
  ctx.translate(x, -0.12);
  // lift: 1 = 위로 활짝, 음수 = 아래로 내려침. 0 근처에서도 두께가 남게 한다
  ctx.transform(1, 0, 0, Math.abs(lift) < 0.18 ? 0.18 * (lift < 0 ? -1 : 1) : lift, 0, 0);
  ctx.beginPath();
  ctx.moveTo(0.42, 0.08);
  ctx.quadraticCurveTo(0.2, -0.95, -1.05, -1.55);
  ctx.quadraticCurveTo(-0.98, -1.18, -0.78, -1.02);
  ctx.quadraticCurveTo(-0.8, -0.72, -0.52, -0.62);
  ctx.quadraticCurveTo(-0.55, -0.3, -0.3, 0.12);
  ctx.closePath();
  ctx.restore(); // 선 굵기가 눌리지 않게 변형을 풀고 칠한다
  ctx.fillStyle = color;
  ctx.fill();
  ctx.stroke();
}

export type SwallowPose = {
  x: number;
  y: number;
  /** 진행 방향 기울기(라디안). 아래로 향하면 양수 */
  angle: number;
  facing: 1 | -1;
  /** 날개 높이 -1~1 */
  lift: number;
  perched: boolean;
};

export function drawSwallow(ctx: CanvasRenderingContext2D, pose: SwallowPose, dark: boolean) {
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.scale(pose.facing, 1);

  if (pose.perched) {
    // 다리
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.08;
    ctx.beginPath();
    ctx.moveTo(-0.08, 0.35);
    ctx.lineTo(-0.08, 0.72);
    ctx.moveTo(0.16, 0.35);
    ctx.lineTo(0.16, 0.72);
    ctx.stroke();
  }

  ctx.rotate(pose.angle);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 0.1;

  if (!pose.perched) wing(ctx, WING_FAR, pose.lift * 0.9, 0.18);

  // 몸통과 두 갈래 꼬리
  const body = new Path2D();
  body.moveTo(1.02, -0.46);
  body.bezierCurveTo(0.95, -0.86, 0.4, -0.84, 0.28, -0.44);
  body.bezierCurveTo(-0.1, -0.34, -0.5, -0.22, -0.8, -0.12);
  body.lineTo(-1.62, -0.36);
  body.quadraticCurveTo(-1.3, -0.08, -1.08, 0.04);
  body.quadraticCurveTo(-1.35, 0.22, -1.55, 0.5);
  body.quadraticCurveTo(-0.95, 0.36, -0.6, 0.2);
  body.bezierCurveTo(-0.1, 0.52, 0.72, 0.42, 0.94, -0.06);
  body.quadraticCurveTo(1.06, -0.2, 1.02, -0.46);
  body.closePath();
  if (dark) {
    // 어두운 바탕에서 검은 테두리가 묻히지 않게 바깥에 옅은 선을 한 겹 둔다
    ctx.strokeStyle = "rgba(200,210,240,0.35)";
    ctx.lineWidth = 0.2;
    ctx.stroke(body);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.1;
  }

  // 부리
  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.moveTo(0.98, -0.44);
  ctx.lineTo(BEAK.x, BEAK.y);
  ctx.lineTo(0.98, -0.16);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = BACK;
  ctx.fill(body);
  ctx.save();
  ctx.clip(body);
  ctx.fillStyle = BELLY;
  ctx.beginPath();
  ctx.ellipse(0.42, 0.34, 0.86, 0.4, -0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = CHEEK;
  ctx.beginPath();
  ctx.arc(0.66, -0.26, 0.13, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.stroke(body);

  // 웃는 눈
  ctx.lineWidth = 0.08;
  ctx.beginPath();
  ctx.arc(0.8, -0.46, 0.09, Math.PI * 1.1, Math.PI * 1.95);
  ctx.stroke();

  ctx.lineWidth = 0.1;
  if (pose.perched) {
    // 접은 날개
    ctx.fillStyle = WING_FAR;
    ctx.beginPath();
    ctx.moveTo(0.3, -0.24);
    ctx.quadraticCurveTo(0.1, 0.24, -1.1, 0.06);
    ctx.quadraticCurveTo(-0.5, -0.3, 0.3, -0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    wing(ctx, BACK, pose.lift, 0);
  }
  ctx.restore();
}
