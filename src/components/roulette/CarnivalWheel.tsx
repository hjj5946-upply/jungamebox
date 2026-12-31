import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { fitCanvas } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import { layoutLabel } from "./label";
import {
  FIXED_DT, PIN, POINTER,
  cellCountFor, colorAt, pickSpin, pushAt, sectorAt, stepWheel, toPhysics, toScreen, type Spin,
} from "./wheel";

export type WheelHandle = { spin: () => void };
/** 화면에 놓인 원판의 자리(px). top 은 화살표 꼭대기 */
export type WheelBox = { cx: number; cy: number; r: number; top: number; width: number };

type Props = {
  ref?: Ref<WheelHandle>;
  names: string[];
  /** 명단이 바뀔 때마다 새로 만들어지는 값. 섞은 순서가 전과 같아도 당첨 표시를 지우고 다시 그린다 */
  roster: unknown;
  /** 아래쪽 입력칸과 목록 자리로 비워 둘 높이(px) */
  bottom: number;
  onBox: (box: WheelBox) => void;
  onStart: () => void;
  /** 화살표가 가리키는 칸이 바뀔 때 */
  onPass: (index: number) => void;
  onStop: (index: number) => void;
};

/* 도형 단위: 원판 반지름을 150 으로 본다 */
const RIM = 150;
const FACE = 138; // 색칸 반지름
const LABEL_R = 94;
const FRAME = 1.12; // 전구 테 바깥(원판 반지름의 배수)
const BULB_R = 1.06;
const BULBS = 30;
const HEAD = 0.16; // 화살표가 테 위로 솟은 높이
const RADIAL_FROM = 13; // 이 개수부터 이름을 세로로 쓴다

const ZOOM = 1.85;
const ZOOM_START = 300; // 이 속도(도/초) 아래로 느려지면 다가간다
const ZOOM_END = 70;
const MAX_FRAME = 0.1;
const FLICK_VEL = 220; // 이보다 빠르게 튕겨야 돈다
const VIBE_GAP = 55;

const FLAP_STIFF = 1800;
const FLAP_DAMP = 30;

const TAU = Math.PI * 2;
const rad = (deg: number) => (deg * Math.PI) / 180;

function drawLabel(ctx: CanvasRenderingContext2D, font: string, name: string, index: number, count: number) {
  const mid = ((index + 0.5) * 360) / count;
  ctx.save();
  ctx.translate(RIM, RIM);
  ctx.rotate(rad(mid));
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";

  if (count >= RADIAL_FROM) {
    // 바깥에서 안쪽으로 읽는 세로 배치
    ctx.rotate(Math.PI / 2);
    ctx.textAlign = "left";
    const room = 82;
    let size = Math.min(15, 200 / count + 3);
    let text = name;
    ctx.font = `800 ${size}px ${font}`;
    const wide = ctx.measureText(text).width;
    if (wide > room) size = Math.max(7, (size * room) / wide);
    ctx.font = `800 ${size}px ${font}`;
    while (text.length > 1 && ctx.measureText(text).width > room) {
      text = `${Array.from(text.replace(/…$/, "")).slice(0, -1).join("")}…`;
    }
    ctx.fillText(text, -FACE + 7, 0);
  } else {
    // 한 줄로 들어가는 가장 큰 크기를 찾는다. 안 되면 줄을 나눈다
    let scale = 1;
    let label = layoutLabel(name, count, FACE, LABEL_R);
    for (let k = 0.5; k < 1; k += 0.05) {
      const tryLabel = layoutLabel(name, count, FACE * k, LABEL_R * k);
      if (tryLabel.lines.length === 1 && tryLabel.size === 14) {
        scale = 1 / k;
        label = tryLabel;
        break;
      }
    }
    ctx.textAlign = "center";
    ctx.font = `800 ${label.size * scale}px ${font}`;
    for (const line of label.lines) ctx.fillText(line.text, 0, -LABEL_R + line.offset * scale);
  }
  ctx.restore();
}

/** 도는 동안 바뀌지 않는 원판 그림을 한 장으로 만들어 둔다. */
function paintWheel(names: string[], size: number, font: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.scale(size / (RIM * 2), size / (RIM * 2));
  const count = names.length;
  const arc = (r: number, from: number, to: number) => ctx.arc(RIM, RIM, r, rad(from - 90), rad(to - 90));

  // 금색 테
  const gold = ctx.createLinearGradient(0, 0, RIM * 2, RIM * 2);
  gold.addColorStop(0, "#fde68a");
  gold.addColorStop(0.5, "#d97706");
  gold.addColorStop(1, "#fcd34d");
  ctx.fillStyle = gold;
  ctx.beginPath();
  arc(RIM - 0.5, 0, 360);
  ctx.fill();

  if (count === 0) {
    ctx.fillStyle = "#71717a";
    ctx.beginPath();
    arc(FACE, 0, 360);
    ctx.fill();
  }
  const per = 360 / count;
  names.forEach((_, i) => {
    ctx.fillStyle = colorAt(i, count);
    ctx.beginPath();
    if (count > 1) ctx.moveTo(RIM, RIM);
    arc(FACE, i * per, (i + 1) * per);
    ctx.fill();
  });
  // 바깥은 밝고 안쪽은 어둡게 눌러 볼록해 보이게 한다
  const shade = ctx.createRadialGradient(RIM, RIM, 20, RIM, RIM, FACE);
  shade.addColorStop(0, "rgba(0,0,0,0.3)");
  shade.addColorStop(0.55, "rgba(0,0,0,0)");
  shade.addColorStop(1, "rgba(255,255,255,0.14)");
  ctx.fillStyle = shade;
  ctx.beginPath();
  arc(FACE, 0, 360);
  ctx.fill();
  if (count > 1) {
    ctx.strokeStyle = "#fff7ed";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      ctx.moveTo(RIM, RIM);
      ctx.lineTo(RIM + FACE * Math.sin(rad(i * per)), RIM - FACE * Math.cos(rad(i * per)));
    }
    ctx.stroke();
  }
  names.forEach((name, i) => drawLabel(ctx, font, name, i, count));

  // 화살표가 걸리는 핀. 이름 경계의 핀은 더 크다
  const pins = cellCountFor(count);
  for (let i = 0; i < pins; i++) {
    const a = rad((i * 360) / pins);
    const x = RIM + RIM * PIN.orbit * Math.sin(a);
    const y = RIM - RIM * PIN.orbit * Math.cos(a);
    const edge = count > 0 && i % (pins / count) === 0;
    ctx.fillStyle = "#7c2d12";
    ctx.beginPath();
    ctx.arc(x, y + 0.8, edge ? 3.8 : 3.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#fffbeb";
    ctx.beginPath();
    ctx.arc(x, y, edge ? 3.3 : 2.8, 0, TAU);
    ctx.fill();
  }
  return canvas;
}

export default function CarnivalWheel({ ref, names, roster, bottom, onBox, onStart, onPass, onStop }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlRef = useRef<{ spin: () => void; repaint: () => void; relayout: () => void } | null>(null);
  const propsRef = useRef({ names, bottom, onBox, onStart, onPass, onStop });

  useEffect(() => {
    propsRef.current = { names, bottom, onBox, onStart, onPass, onStop };
  });
  useImperativeHandle(ref, () => ({ spin: () => controlRef.current?.spin() }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !root || !ctx) return;

    const font = getComputedStyle(document.body).fontFamily;
    let dpr = 1;
    let width = 0;
    let height = 0;
    let box: WheelBox = { cx: 0, cy: 0, r: 0, top: 0, width: 0 };
    let art: HTMLCanvasElement | null = null;

    let rot = -180 / cellCountFor(propsRef.current.names.length); // 화면 회전각(도). 화살표가 핀 사이에 서게
    let dir: 1 | -1 = 1;
    let spin: Spin | null = null;
    let settle = 0; // 멈춘 뒤 결과를 알리기까지 남은 시간(초)
    let acc = 0;
    let flap = 0;
    let flapVel = 0;
    let zoom = 1;
    let pointed = -1;
    let win = -1;
    let winAge = 0;
    let lastVibe = 0;
    let bulbShift = 0;
    let lastIdle = 0;
    let dirty = true;
    let drag: { id: number; angle: number; path: { t: number; rot: number }[] } | null = null;

    const count = () => propsRef.current.names.length;
    const cellNow = () => 360 / cellCountFor(count());

    const layout = () => {
      if (width === 0) return;
      const head = Math.min(170, Math.max(78, height * 0.13)); // 이름이 크게 나오는 자리
      const room = height - head - propsRef.current.bottom;
      const units = FRAME * 2 + HEAD;
      const r = Math.max(40, Math.min((width / 2 - 6) / FRAME, room / units));
      const top = head + Math.max(0, (room - r * units) / 2);
      box = { cx: width / 2, cy: top + r * (HEAD + FRAME), r, top, width };
      art = paintWheel(propsRef.current.names, Math.min(2048, Math.ceil(r * 2 * ZOOM * dpr)), font);
      dirty = true;
      propsRef.current.onBox(box);
    };

    const turn = (way: 1 | -1) => {
      if (dir === way) return;
      dir = way;
      // flap 은 도는 방향 기준이라 방향이 바뀌면 부호도 바꿔야 화면에서 튀지 않는다
      flap = -flap;
      flapVel = -flapVel;
    };

    const start = (way: 1 | -1, power: number | null) => {
      if (spin || settle > 0 || count() < 2) return;
      turn(way);
      spin = pickSpin(rot, count(), dir, power);
      acc = 0;
      win = -1;
      pointed = -1;
      propsRef.current.onStart();
    };

    const draw = (now: number) => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (!art) return;
      const { cx, cy, r, top } = box;
      // 화살표 꼭대기를 붙잡고 아래로만 커진다
      ctx.setTransform(dpr * zoom, 0, 0, dpr * zoom, dpr * cx * (1 - zoom), dpr * top * (1 - zoom));

      // 전구가 박힌 테
      ctx.fillStyle = "#7f1d1d";
      ctx.beginPath();
      ctx.arc(cx, cy, r * FRAME, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "#fbbf24";
      ctx.lineWidth = r * 0.014;
      ctx.beginPath();
      ctx.arc(cx, cy, r * (FRAME - 0.007), 0, TAU);
      ctx.stroke();
      for (let i = 0; i < BULBS; i++) {
        const a = ((i + 0.5) / BULBS) * TAU;
        const on = win >= 0
          ? winAge > 1.6 || Math.floor(winAge * 9) % 2 === 0
          : spin
            ? (((i * dir - Math.floor(bulbShift)) % 3) + 3) % 3 === 0
            : (i + Math.floor(now / 700)) % 2 === 0;
        const x = cx + r * BULB_R * Math.sin(a);
        const y = cy - r * BULB_R * Math.cos(a);
        if (on) {
          ctx.fillStyle = "rgba(253,224,71,0.35)";
          ctx.beginPath();
          ctx.arc(x, y, r * 0.05, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = on ? "#fef9c3" : "#b45309";
        ctx.beginPath();
        ctx.arc(x, y, r * 0.026, 0, TAU);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rad(rot));
      ctx.drawImage(art, -r, -r, r * 2, r * 2);
      if (win >= 0) {
        // 당첨 칸만 남기고 어둡게
        const per = TAU / count();
        const from = win * per - Math.PI / 2;
        const face = (r * FACE) / RIM;
        ctx.fillStyle = `rgba(15,10,30,${0.62 * Math.min(1, winAge * 5)})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, face, from + per, from + TAU);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = r * (0.022 + 0.01 * Math.sin(winAge * 9));
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, face, from, from + per);
        ctx.closePath();
        ctx.stroke();
      }
      // 가운데 축
      ctx.fillStyle = "#b45309";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.21, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#fcd34d";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.18, 0, TAU);
      ctx.fill();
      ctx.fillStyle = "#b45309";
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        const d = r * (i % 2 ? 0.055 : 0.125);
        ctx.lineTo(d * Math.sin(a), -d * Math.cos(a));
      }
      ctx.fill();
      ctx.restore();

      // 화살표. 위쪽 못을 축으로 핀에 밀려 흔들린다
      ctx.save();
      ctx.translate(cx, cy - r * POINTER.pivot);
      ctx.rotate(rad(-dir * flap));
      ctx.beginPath();
      ctx.arc(0, 0, r * POINTER.half, Math.PI, 0);
      ctx.lineTo(0, r * POINTER.length);
      ctx.closePath();
      ctx.fillStyle = "#f8fafc";
      ctx.fill();
      // 테두리는 안쪽으로만 그려 핀과 닿는 윤곽을 지킨다
      ctx.clip();
      ctx.strokeStyle = "#450a0a";
      ctx.lineWidth = r * 0.028;
      ctx.stroke();
      ctx.fillStyle = "#e11d48";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.022, 0, TAU);
      ctx.fill();
      ctx.restore();
    };

    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(MAX_FRAME, Math.max(0, (now - last) / 1000));
      last = now;

      const cell = cellNow();
      let crossed = 0;
      const moving = spin !== null || settle > 0 || drag !== null || Math.abs(flapVel) > 1 || flap > pushAt(toPhysics(rot, dir), cell) + 0.1;
      if (moving) {
        acc += dt;
        while (acc >= FIXED_DT) {
          acc -= FIXED_DT;
          if (spin) {
            if (!spin.done) crossed += stepWheel(spin, cell);
            rot = toScreen(spin.rot, dir);
          }
          // 스프링은 늘 똑바로 서려 하고, 핀은 화살표를 뚫지 못한다
          flapVel -= (flap * FLAP_STIFF + flapVel * FLAP_DAMP) * FIXED_DT;
          flap += flapVel * FIXED_DT;
          const push = pushAt(toPhysics(rot, dir), cell);
          if (push > 0 && flap <= push) {
            flap = push;
            flapVel = 0;
          }
        }
      }

      if (spin) {
        const speed = Math.abs(spin.vel);
        bulbShift += dt * (4 + speed / 45);
        if (crossed > 0 && now - lastVibe >= VIBE_GAP) {
          lastVibe = now;
          vibrate(speed > 400 ? 7 : speed > 150 ? 11 : 16);
        }
        const index = sectorAt(spin.rot * dir, count());
        if (index !== pointed) {
          pointed = index;
          propsRef.current.onPass(index);
        }
        if (spin.done) {
          spin = null;
          settle = 0.55; // 진짜 멈췄는지 숨죽이는 순간
        }
      } else if (settle > 0) {
        settle -= dt;
        if (settle <= 0) {
          settle = 0;
          win = pointed;
          winAge = 0;
          propsRef.current.onStop(win);
        }
      }
      if (win >= 0) winAge += dt;

      let goal = 1;
      if (settle > 0) goal = ZOOM;
      else if (spin) {
        const t = Math.min(1, Math.max(0, (ZOOM_START - Math.abs(spin.vel)) / (ZOOM_START - ZOOM_END)));
        goal = 1 + (ZOOM - 1) * t * t * (3 - 2 * t);
      }
      const zooming = Math.abs(goal - zoom) > 0.001;
      zoom = zooming ? zoom + (goal - zoom) * (1 - Math.exp(-dt * 7)) : goal;

      // 가만히 있을 때는 전구가 바뀔 때만 그린다
      const idle = Math.floor(now / 700);
      if (moving || zooming || dirty || (win >= 0 ? winAge < 4 : idle !== lastIdle)) {
        lastIdle = idle;
        dirty = false;
        draw(now);
      }
    };

    /* ── 손으로 돌리기 ── */
    const angleAt = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      return (Math.atan2(e.clientY - b.top - box.cy, e.clientX - b.left - box.cx) * 180) / Math.PI;
    };
    const down = (e: PointerEvent) => {
      if (drag || spin || settle > 0 || count() < 2) return;
      const b = canvas.getBoundingClientRect();
      if (Math.hypot(e.clientX - b.left - box.cx, e.clientY - b.top - box.cy) > box.r * FRAME) return;
      canvas.setPointerCapture(e.pointerId);
      acc = 0;
      drag = { id: e.pointerId, angle: angleAt(e), path: [{ t: e.timeStamp, rot }] };
    };
    const move = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      const angle = angleAt(e);
      const step = ((angle - drag.angle + 540) % 360) - 180;
      drag.angle = angle;
      if (step === 0) return;
      const before = rot;
      rot += step;
      // 핀에 걸려 기울어 있는 동안에는 되돌려도 같은 쪽에서 풀려야 한다
      if (pushAt(toPhysics(before, dir), cellNow()) === 0) turn(step > 0 ? 1 : -1);
      if (Math.floor(before / cellNow()) !== Math.floor(rot / cellNow())) vibrate(8);
      drag.path.push({ t: e.timeStamp, rot });
    };
    const up = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      // 놓기 직전 0.1초 동안의 속도로 튕긴 세기를 잰다
      // 화면이 밀려 그 사이 기록이 모자라면 마지막 두 지점으로 잰다
      const { path } = drag;
      const recent = path.filter((p) => e.timeStamp - p.t < 100);
      const first = recent.length > 1 ? recent[0] : path.at(-2);
      drag = null;
      flapVel += 2; // 화살표가 제자리를 찾게 깨운다
      if (e.type === "pointercancel" || !first) return;
      const vel = ((rot - first.rot) / Math.max(12, e.timeStamp - first.t)) * 1000;
      if (Math.abs(vel) < FLICK_VEL) return;
      start(vel > 0 ? 1 : -1, Math.min(1, (Math.abs(vel) - FLICK_VEL) / 1600));
    };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    controlRef.current = {
      spin: () => {
        if (!drag) start(1, null);
      },
      relayout: layout,
      repaint: () => {
        // 명단이 바뀌면 처음 각도로 되돌린다
        if (!spin) {
          win = -1;
          rot = -cellNow() / 2; // 화살표가 핀 사이에 서게
          flap = 0;
          flapVel = 0;
        }
        layout();
      },
    };
    const stopFit = fitCanvas(canvas, root, (w, h, d) => {
      width = w;
      height = h;
      dpr = d;
      layout();
    });
    let alive = true;
    // 글꼴이 늦게 오면 이름을 다시 쓴다
    document.fonts?.ready.then(() => {
      if (alive) layout();
    });
    let raf = requestAnimationFrame(frame);

    return () => {
      alive = false;
      controlRef.current = null;
      cancelAnimationFrame(raf);
      stopFit();
      vibrate(0);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
    };
  }, []);

  useEffect(() => {
    controlRef.current?.repaint();
  }, [roster]);
  useEffect(() => {
    controlRef.current?.relayout();
  }, [bottom]);

  return <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none select-none" />;
}
