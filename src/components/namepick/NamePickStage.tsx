import { useEffect, useRef } from "react";
import * as planck from "planck-js";
import { createSparks, fitCanvas, syncNeonTheme } from "../../lib/neon";
import { safeDestroy } from "../../lib/physics";
import { vibrate } from "../../lib/vibrate";
import { BEAK, drawSwallow } from "./swallow";

export type PickJob = { id: number; winners: string[] };

type Props = {
  /** 통에 들어 있는 이름 */
  slips: string[];
  /** 뽑기 한 판. null 이면 쉬는 중 */
  job: PickJob | null;
  /** 쪽지가 떨어져 펼쳐질 때 (몇 번째 당첨자인지) */
  onReveal: (index: number) => void;
  onDone: () => void;
};

type Point = { x: number; y: number };
type Flight = { points: Point[]; time: number; duration: number };
type Feather = { x: number; y: number; vy: number; phase: number; life: number; color: string };

// 좌표: 가운데가 x=0, 통 바닥이 y=0, 위로 갈수록 음수
const STEP = 1 / 120;
const GRAVITY = 26;
const JAR_HALF = 2.7;
const JAR_TOP = -4.4;
const FLOOR_MARGIN = 14; // 통 아래 여백(px)
const PERCH: Point = { x: JAR_HALF - 0.1, y: JAR_TOP - 0.72 };
const SLIP_W = 0.95;
const SLIP_H = 0.6;

const SHAKE_TIME = 1.1;
const HOVER_TIME = 0.35;
const FALL_TIME = 0.75;
const SHOW_TIME = 1.1; // 여러 명을 뽑을 때 다음 사람으로 넘어가기 전 멈춤

const PAPERS = ["#fde68a", "#fbcfe8", "#bfdbfe", "#bbf7d0", "#ddd6fe", "#fed7aa"];
const FEATHERS = ["#525e79", "#8b97b5", "#dfe5f7"];

/** 점들을 부드럽게 잇는 곡선(Catmull-Rom) 위의 위치. t 는 0~1 */
function along(points: Point[], t: number): Point {
  const s = Math.min(0.9999, Math.max(0, t)) * (points.length - 1);
  const i = Math.floor(s);
  const f = s - i;
  const p1 = points[i];
  const p2 = points[i + 1];
  const p0 = points[i - 1] ?? p1;
  const p3 = points[i + 2] ?? p2;
  const mix = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
  return { x: mix(p0.x, p1.x, p2.x, p3.x), y: mix(p0.y, p1.y, p2.y, p3.y) };
}

function drawSlip(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, size: number, color: string) {
  const w = SLIP_W * size;
  const h = SLIP_H * size;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(60,50,40,0.55)";
  ctx.lineWidth = 0.05;
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.rect(-w / 2, -h / 2, w, h);
  ctx.fill();
  // 접힌 자국과 그늘
  ctx.fillStyle = "rgba(60,50,40,0.12)";
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(0, h * 0.12);
  ctx.lineTo(w / 2, -h / 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  ctx.restore();
}

function createStage(
  canvas: HTMLCanvasElement,
  parent: HTMLElement,
  emit: { reveal: (index: number) => void; done: () => void }
) {
  const ctx = canvas.getContext("2d");
  const world = new planck.World({ gravity: planck.Vec2(0, GRAVITY), allowSleep: true });
  // 통 벽. 위로 길게 이어 두어 흔들어도 쪽지가 밖으로 나가지 않는다
  const wall = [
    [-JAR_HALF, -60], [-JAR_HALF, -0.6], [-JAR_HALF + 0.6, 0],
    [JAR_HALF - 0.6, 0], [JAR_HALF, -0.6], [JAR_HALF, -60],
  ].map(([x, y]) => planck.Vec2(x, y));
  world.createBody().createFixture(planck.Chain(wall, false), { friction: 0.5 });

  const slips = new Map<string, { body: planck.Body; size: number; color: string }>();
  const sparks = createSparks();
  const feathers: Feather[] = [];
  let paperIndex = 0;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let scale = 1;
  let half = 5; // 화면 절반 폭
  let top = -10; // 화면 맨 위

  let job: PickJob | null = null;
  let turn = 0;
  let phase: "rest" | "shake" | "dive" | "carry" | "hover" | "show" = "rest";
  let phaseTime = 0;
  let jolt = 0;
  let clock = 0;

  let bird: Point = { ...PERCH };
  let velocity: Point = { x: 0, y: 0 };
  let facing: 1 | -1 = -1;
  let tilt = 0;
  let flap = 0;
  let flight: Flight | null = null;
  let perched = true;

  /** 부리로 끌려오거나 물려 있거나 떨어지는 쪽지 */
  let held: { from: Point; color: string; state: "pull" | "beak" | "fall"; time: number } | null = null;

  const fly = (points: Point[], duration: number) => {
    perched = false;
    flight = { points, duration, time: 0 };
  };
  const go = (next: typeof phase) => {
    phase = next;
    phaseTime = 0;
  };
  const beak = (): Point => {
    const c = Math.cos(tilt);
    const s = Math.sin(tilt);
    return { x: bird.x + facing * (BEAK.x * c - BEAK.y * s), y: bird.y + BEAK.x * s + BEAK.y * c };
  };
  const molt = (at: Point, count: number, spread: number) => {
    for (let i = 0; i < count; i++) {
      feathers.push({
        x: at.x + (Math.random() - 0.5) * spread,
        y: at.y + (Math.random() - 0.5) * spread * 0.6,
        vy: 0.9 + Math.random() * 0.9,
        phase: Math.random() * 6,
        life: 1.8 + Math.random(),
        color: FEATHERS[i % FEATHERS.length],
      });
    }
  };
  const goHome = () => fly([{ ...bird }, { x: half * 0.8, y: top * 0.62 }, { ...PERCH }], 1.1);

  const startDive = () => {
    go("dive");
    fly(
      [{ x: -half - 2, y: top * 0.8 }, { x: -half * 0.45, y: top * 0.72 }, { x: -1.35, y: JAR_TOP - 0.2 }],
      turn === 0 ? 0.85 : 0.7
    );
  };

  const update = (dt: number) => {
    clock += dt;
    phaseTime += dt;

    if (phase === "shake") {
      jolt -= dt;
      if (jolt <= 0 && phaseTime < SHAKE_TIME - 0.15) {
        jolt = 0.1;
        vibrate(12);
        for (const { body } of slips.values()) {
          body.setAwake(true);
          body.setLinearVelocity(planck.Vec2((Math.random() - 0.5) * 15, -3 - Math.random() * 8));
          body.setAngularVelocity((Math.random() - 0.5) * 18);
        }
      }
      if (phaseTime >= SHAKE_TIME) startDive();
    }

    if (flight) {
      flight.time += dt;
      const t = flight.time / flight.duration;
      const next = along(flight.points, t);
      velocity = { x: (next.x - bird.x) / dt, y: (next.y - bird.y) / dt };
      // 화면 밖에서 새로 들어오는 첫 순간의 순간이동은 속도로 치지 않는다
      if (Math.hypot(velocity.x, velocity.y) > 60) velocity = { x: 8, y: 2 };
      bird = next;
      if (Math.abs(velocity.x) > 1.5) facing = velocity.x > 0 ? 1 : -1;
      if (t >= 1) {
        flight = null;
        velocity = { x: 0, y: 0 };
        if (phase === "rest") {
          perched = true;
          facing = -1;
        }
      }
    }
    const wantTilt = perched || !flight ? 0 : Math.atan2(velocity.y, Math.abs(velocity.x) + 2) * 0.8;
    tilt += (wantTilt - tilt) * Math.min(1, dt * 12);
    flap += dt * (phase === "hover" ? 26 : velocity.y > 3 ? 7 : 19);

    if (held) held.time += dt;

    if (phase === "dive" && job) {
      // 도착 직전에 당첨 쪽지가 통에서 튀어 오른다
      if (!held && flight && flight.duration - flight.time < 0.3) {
        const slip = slips.get(job.winners[turn]);
        const at = slip?.body.getPosition();
        held = {
          from: at ? { x: at.x, y: at.y } : { x: 0, y: JAR_TOP * 0.5 },
          color: slip?.color ?? PAPERS[0],
          state: "pull",
          time: 0,
        };
        if (slip) {
          safeDestroy(world, slip.body);
          slips.delete(job.winners[turn]);
        }
      }
      if (!flight && held) {
        held.state = "beak";
        const at = beak();
        sparks.burst(at.x, at.y, "#facc15", 26, 9, 0.16, 0.7);
        sparks.ring(at.x, at.y, "#facc15", 7);
        molt(bird, 4, 1.2);
        vibrate(35);
        for (const { body } of slips.values()) {
          body.setAwake(true);
          body.setLinearVelocity(planck.Vec2((Math.random() - 0.5) * 6, -2 - Math.random() * 6));
        }
        go("carry");
        const start = { ...bird };
        const right = half - 1.5;
        if (turn === 0) {
          fly(
            [
              start,
              { x: right, y: JAR_TOP - 1.3 },
              { x: right * 0.55, y: top + 1.7 },
              { x: -right * 0.75, y: top + 1.9 },
              { x: -right, y: JAR_TOP - 1.4 },
              { x: -1.4, y: top * 0.8 },
            ],
            2
          );
        } else {
          fly([start, { x: right, y: JAR_TOP - 1.6 }, { x: 1.4, y: top * 0.8 }], 0.95);
        }
      }
    } else if (phase === "carry") {
      if (Math.random() < dt * 5) molt(bird, 1, 0.5);
      if (!flight) go("hover");
    } else if (phase === "hover" && phaseTime >= HOVER_TIME) {
      if (held) held = { from: beak(), color: held.color, state: "fall", time: 0 };
      go("show");
      if (job && turn === job.winners.length - 1) goHome();
      else fly([{ ...bird }, { x: half * 0.6, y: top * 0.9 }, { x: half + 2.5, y: top * 0.7 }], 0.8);
    } else if (phase === "show" && job) {
      if (held && held.time >= FALL_TIME) {
        held = null;
        const y = top * 0.55;
        sparks.burst(0, y, "#fb7185", 40, 13, 0.2, 0.9);
        sparks.burst(0, y, "#facc15", 40, 11, 0.2, 0.9);
        sparks.ring(0, y, "#facc15", 12, 0.6);
        molt({ x: 0, y }, 14, 5);
        vibrate([30, 40, 70]);
        emit.reveal(turn);
        if (turn === job.winners.length - 1) {
          job = null;
          phase = "rest";
          emit.done();
        }
      } else if (!held && phaseTime >= FALL_TIME + SHOW_TIME) {
        turn++;
        startDive();
      }
    }

    sparks.update(dt, 9);
    for (let i = feathers.length - 1; i >= 0; i--) {
      const f = feathers[i];
      f.life -= dt;
      f.phase += dt * 3;
      f.y += f.vy * dt;
      f.x += Math.sin(f.phase) * dt * 1.4;
      if (f.life <= 0) feathers.splice(i, 1);
    }
  };

  const drawJar = (c: CanvasRenderingContext2D, ink: string, front: boolean) => {
    c.strokeStyle = ink;
    c.lineCap = "round";
    c.lineJoin = "round";
    const outline = () => {
      c.beginPath();
      c.moveTo(-JAR_HALF, JAR_TOP);
      c.lineTo(-JAR_HALF, -0.6);
      c.quadraticCurveTo(-JAR_HALF, 0.06, -JAR_HALF + 0.7, 0.06);
      c.lineTo(JAR_HALF - 0.7, 0.06);
      c.quadraticCurveTo(JAR_HALF, 0.06, JAR_HALF, -0.6);
      c.lineTo(JAR_HALF, JAR_TOP);
    };
    if (!front) {
      c.globalAlpha = 0.12;
      c.fillStyle = ink;
      c.beginPath();
      c.ellipse(0, 0.12, JAR_HALF * 1.05, 0.2, 0, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 0.06;
      outline();
      c.fill();
      // 입구 뒤쪽 테
      c.globalAlpha = 0.3;
      c.lineWidth = 0.09;
      c.beginPath();
      c.ellipse(0, JAR_TOP, JAR_HALF, 0.34, 0, Math.PI, Math.PI * 2);
      c.stroke();
    } else {
      c.globalAlpha = 0.5;
      c.lineWidth = 0.12;
      outline();
      c.stroke();
      c.beginPath();
      c.ellipse(0, JAR_TOP, JAR_HALF, 0.34, 0, 0, Math.PI);
      c.stroke();
      // 유리에 비친 빛
      c.strokeStyle = "#ffffff";
      c.globalAlpha = 0.55;
      c.lineWidth = 0.2;
      c.beginPath();
      c.moveTo(-JAR_HALF + 0.42, JAR_TOP + 0.95);
      c.lineTo(-JAR_HALF + 0.42, JAR_TOP + 2.5);
      c.moveTo(-JAR_HALF + 0.42, JAR_TOP + 2.95);
      c.lineTo(-JAR_HALF + 0.42, JAR_TOP + 3.1);
      c.stroke();
    }
    c.globalAlpha = 1;
  };

  const draw = () => {
    if (!ctx || width === 0) return;
    const { dark, ink } = syncNeonTheme();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.translate(width / 2, height - FLOOR_MARGIN);
    ctx.scale(scale, scale);

    ctx.save();
    if (phase === "shake") {
      const power = Math.sin(Math.min(1, phaseTime / SHAKE_TIME) * Math.PI);
      ctx.translate(Math.sin(clock * 48) * 0.16 * power, 0);
      ctx.rotate(Math.sin(clock * 41) * 0.045 * power);
    }
    drawJar(ctx, ink, false);
    for (const { body, size, color } of slips.values()) {
      const p = body.getPosition();
      drawSlip(ctx, p.x, p.y, body.getAngle(), size, color);
    }
    drawJar(ctx, ink, true);
    ctx.restore();

    if (held?.state === "pull") {
      const t = Math.min(1, held.time / 0.3);
      const to = beak();
      const x = held.from.x + (to.x - held.from.x) * t;
      const y = held.from.y + (to.y - held.from.y) * t - Math.sin(t * Math.PI) * 0.8;
      drawSlip(ctx, x, y, t * 6, 1, held.color);
    }

    const flying = Math.sin(flap);
    drawSwallow(
      ctx,
      {
        x: bird.x,
        // 앉아 있을 때는 숨 쉬듯, 날 때는 날갯짓에 맞춰 살짝 오르내린다
        y: bird.y + (perched ? Math.max(0, Math.sin(clock * 2.2)) * -0.05 : flying * 0.07),
        angle: perched ? -0.3 : tilt,
        facing,
        lift: flying > 0 ? flying : flying * 0.75,
        perched,
      },
      dark
    );

    if (held?.state === "beak") {
      const at = beak();
      drawSlip(ctx, at.x, at.y + 0.22, Math.sin(clock * 9) * 0.25, 1.05, held.color);
    } else if (held?.state === "fall") {
      const t = Math.min(1, held.time / FALL_TIME);
      const sway = Math.sin(t * Math.PI * 3) * (1 - t);
      const x = held.from.x * (1 - t) + sway * 1.1;
      drawSlip(ctx, x, held.from.y + (top * 0.55 - held.from.y) * t, sway * 0.9, 1.05 + t * 1.6, held.color);
    }

    for (const f of feathers) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, f.life);
      ctx.translate(f.x, f.y);
      ctx.rotate(Math.sin(f.phase) * 0.8 + 0.5);
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(-0.32, 0);
      ctx.quadraticCurveTo(0, -0.18, 0.32, 0);
      ctx.quadraticCurveTo(0, 0.14, -0.32, 0);
      ctx.fill();
      ctx.restore();
    }
    sparks.draw(ctx);
  };

  const release = fitCanvas(canvas, parent, (w, h, ratio) => {
    width = w;
    height = h;
    dpr = ratio;
    scale = Math.min(w / 9, (h - FLOOR_MARGIN) / 9.2);
    half = w / scale / 2;
    top = -(h - FLOOR_MARGIN) / scale;
  });

  let raf = 0;
  let last = performance.now();
  let rest = 0;
  const frame = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
    last = now;
    rest += dt;
    while (rest >= STEP) {
      world.step(STEP, 6, 3);
      rest -= STEP;
    }
    update(dt);
    draw();
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    /** 이름 목록에 맞춰 쪽지를 넣고 뺀다 */
    sync(names: string[]) {
      const keep = new Set(names);
      for (const [name, slip] of slips) {
        if (keep.has(name)) continue;
        safeDestroy(world, slip.body);
        slips.delete(name);
        for (const { body } of slips.values()) body.setAwake(true); // 받치던 쪽지가 사라졌을 수 있다
      }
      const size = Math.min(1, Math.sqrt(18 / Math.max(1, names.length)));
      let order = 0;
      for (const name of names) {
        if (slips.has(name)) continue;
        const body = world.createDynamicBody({
          position: planck.Vec2((Math.random() - 0.5) * 3, JAR_TOP - 1.2 - order++ * 0.55),
          angle: Math.random() * 6,
          angularVelocity: (Math.random() - 0.5) * 8,
          bullet: true,
        });
        body.createFixture(planck.Box((SLIP_W * size) / 2, (SLIP_H * size) / 2), {
          density: 1,
          friction: 0.45,
          restitution: 0.18,
        });
        slips.set(name, { body, size, color: PAPERS[paperIndex++ % PAPERS.length] });
      }
    },
    play(next: PickJob | null) {
      if (next === job) return;
      held = null;
      job = next;
      turn = 0;
      if (!next) {
        // 건너뛰기: 제비는 제자리로 돌아간다
        if (phase !== "rest") {
          phase = "rest";
          goHome();
        }
        return;
      }
      go("shake");
      jolt = 0;
      fly([{ ...bird }, { x: half * 0.75, y: top * 0.75 }, { x: half + 2.5, y: top * 0.95 }], 0.8);
    },
    dispose() {
      cancelAnimationFrame(raf);
      release();
    },
  };
}

export default function NamePickStage({ slips, job, onReveal, onDone }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<ReturnType<typeof createStage> | null>(null);
  const handlers = useRef({ onReveal, onDone });

  useEffect(() => {
    handlers.current = { onReveal, onDone };
  });

  useEffect(() => {
    if (!wrapRef.current || !canvasRef.current) return;
    const stage = createStage(canvasRef.current, wrapRef.current, {
      reveal: (index) => handlers.current.onReveal(index),
      done: () => handlers.current.onDone(),
    });
    stageRef.current = stage;
    return () => {
      stage.dispose();
      stageRef.current = null;
    };
  }, []);

  // 쪽지를 먼저 맞춘 뒤 뽑기를 시작해야 하므로 순서를 바꾸지 않는다
  useEffect(() => {
    stageRef.current?.sync(slips);
  }, [slips]);

  useEffect(() => {
    stageRef.current?.play(job);
  }, [job]);

  return (
    // 제비가 입력창 앞까지 날아다니도록 무대보다 위와 옆을 넓게 잡는다
    <div ref={wrapRef} className="pointer-events-none absolute -inset-x-4 -top-20 bottom-0">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
