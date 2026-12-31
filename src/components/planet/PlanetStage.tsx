import { useEffect, useRef, type PointerEvent } from "react";
import { createSparks, drawGlow, fitCanvas, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import { createPlanetArt, drawHole, nameOf } from "./draw";
import { COMET, HOLE_SECONDS, LIMIT, ORBIT, OUT_SECONDS, radiusOf, STEP, type PlanetEngine } from "./engine";
import { PLANET_COLORS } from "./looks";

type Props = {
  engine: PlanetEngine;
  /** 점수, 차례, 게이지가 바뀔 때 */
  onChange: () => void;
  /** 저장할 만한 일이 끝났을 때 */
  onSave: () => void;
  onOver: () => void;
};

/** 가운데에서 화면 끝까지의 거리(게임 단위). 궤도에 있는 천체가 잘리지 않을 만큼 */
const VIEW = 5.5;
const FONT = "Pretendard, sans-serif";
const STAR_COLORS = ["#818cf8", "#f472b6", "#38bdf8", "#fbbf24"];

type Pop = { text: string; x: number; y: number; age: number; life: number; size: number; color: string };

export default function PlanetStage({ engine, onChange, onSave, onOver }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boardRef = useRef({ unit: 34, cx: 0, cy: 0 });
  const aimRef = useRef({ angle: -Math.PI / 2, held: false });
  const callbacksRef = useRef({ onChange, onSave, onOver });

  useEffect(() => {
    callbacksRef.current = { onChange, onSave, onOver };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const box = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !box || !ctx) return;

    const drawPlanet = createPlanetArt();
    const sparks = createSparks();
    let pops: Pop[] = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let raf = 0;
    let last = performance.now();
    let rest = 0;
    let slowUntil = 0;
    let shake = 0;
    let buzzedAt = 0;
    let overAt = 0;
    let savedAt = 0;
    let dirty = false;
    let shown = engine.current;
    let shownAt = 0;
    let bangAt = -9999;
    /** 태어난 때와 부딪힌 때. 부풀거나 찡그리는 데 쓴다 */
    const bornAt = new Map<number, number>();
    const hitAt = new Map<number, number>();
    const dust = Array.from({ length: 46 }, (_, i) => ({
      x: Math.random(), y: Math.random(), size: 0.8 + Math.random() * 1.5, phase: Math.random() * 6, color: STAR_COLORS[i % STAR_COLORS.length],
    }));

    const stopFit = fitCanvas(canvas, box, (w, h, ratio) => {
      width = w;
      height = h;
      dpr = ratio;
      boardRef.current = { unit: Math.min(w, h) / (VIEW * 2), cx: w / 2, cy: h / 2 };
    });

    const readEvents = (now: number) => {
      if (!engine.events.length) return;
      for (const event of engine.events) {
        if (event.type === "bump") {
          hitAt.set(event.id, now);
          if (event.power > 2.5 && now - buzzedAt > 80) {
            buzzedAt = now;
            vibrate(5);
          }
        } else if (event.type === "merge") {
          const { tier, x, y, chain, points } = event;
          const r = radiusOf(tier);
          const color = PLANET_COLORS[tier];
          sparks.burst(x, y, color, 10 + tier * 5, 3 + tier * 0.7, 0.09 + tier * 0.014, 0.7);
          sparks.burst(x, y, "#fff3c4", 5 + tier * 2, 2 + tier * 0.5, 0.08, 0.5);
          sparks.ring(x, y, color, r * 3 + 2.5, 0.45);
          pops.push({ text: `+${points}`, x, y: y - r * 0.4, age: 0, life: 0.95, size: 0.42 + tier * 0.05, color });
          if (chain > 1) pops.push({ text: `${chain}연쇄!`, x: 0, y: -LIMIT * 0.72, age: 0, life: 1, size: 0.6 + Math.min(chain, 6) * 0.11, color: "#ec4899" });
          if (tier >= 6) {
            pops.push({ text: `${nameOf(tier)} 탄생!`, x: 0, y: LIMIT * 0.8, age: 0, life: 1.5, size: 0.85, color: "#f59e0b" });
            slowUntil = now + 220 + (tier - 6) * 130;
            for (let i = 1; i <= tier - 5; i++) sparks.ring(x, y, i % 2 ? "#fbbf24" : color, 6 + i * 4, 0.7);
          }
          shake = Math.max(shake, tier * 0.11 + chain * 0.07);
          vibrate(tier >= 6 ? [30, 30, 40 + tier * 12] : 8 + tier * 6);
        } else if (event.type === "comet") {
          sparks.burst(event.x, event.y, "#22d3ee", 34, 8, 0.13, 0.8);
          sparks.ring(event.x, event.y, "#22d3ee", 12, 0.5);
        } else if (event.type === "hole") {
          pops.push({ text: "블랙홀!", x: 0, y: -LIMIT * 0.62, age: 0, life: 2.4, size: 1.35, color: "#a855f7" });
          shake = 1.4;
          slowUntil = now + 500;
          vibrate([80, 40, 80, 40, 80, 40, 400]);
        } else if (event.type === "absorb") {
          sparks.ring(event.x, event.y, "#c084fc", 3, 0.3);
          vibrate(12);
        } else if (event.type === "bang") {
          bangAt = now;
          shake = 1.8;
          ["#facc15", "#f472b6", "#22d3ee", "#a78bfa", "#fb923c", "#4ade80"].forEach((color, i) => {
            sparks.burst(event.x, event.y, color, 46, 15, 0.2, 1.5);
            sparks.ring(event.x, event.y, color, 7 + i * 4, 1);
          });
          pops.push({ text: "새 은하가 열렸어요", x: 0, y: 0, age: 0, life: 2, size: 0.8, color: "#8b5cf6" });
          vibrate([200, 60, 120]);
          dirty = true;
        } else if (event.type === "charge") {
          pops.push({ text: "혜성 +1", x: 0, y: LIMIT * 0.62, age: 0, life: 1.2, size: 0.6, color: "#0891b2" });
        } else if (event.type === "shower") {
          pops.push({ text: "유성우!", x: 0, y: -LIMIT * 0.62, age: 0, life: 1.4, size: 1, color: "#f97316" });
          vibrate([20, 30, 20, 30, 20, 30, 20]);
        } else if (event.type === "over") {
          overAt = now;
          shake = 1.5;
          vibrate([100, 60, 240]);
          callbacksRef.current.onOver();
        }
        if (event.type !== "bump") dirty = true;
      }
      engine.events.length = 0;
      callbacksRef.current.onChange();
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      rest += dt * (now < slowUntil ? 0.25 : 1);
      while (rest >= STEP) {
        engine.step();
        rest -= STEP;
      }
      readEvents(now);
      // 합쳐진 뒤 잠깐 숨을 돌리고 저장한다. 블랙홀이 삼키는 동안에는 미룬다
      if (dirty && now - savedAt > 700 && !engine.hole && !engine.over) {
        savedAt = now;
        dirty = false;
        callbacksRef.current.onSave();
      }
      if (engine.current !== shown || engine.ready !== shownAt > 0) {
        if (engine.ready) shownAt = now;
        else shownAt = 0;
        shown = engine.current;
      }

      const { unit, cx, cy } = boardRef.current;
      const { dark, ink, outline } = syncNeonTheme();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      for (const { x, y, size, phase, color } of dust) {
        ctx.globalAlpha = (dark ? 0.55 : 0.4) * (0.55 + Math.sin(now / 700 + phase) * 0.45);
        ctx.fillStyle = dark ? "#ffffff" : color;
        ctx.beginPath();
        ctx.arc(x * width, y * height, size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      shake = Math.max(0, shake - dt * 2.6);
      const jolt = shake * shake * 7;
      ctx.translate(cx + (Math.random() - 0.5) * jolt, cy + (Math.random() - 0.5) * jolt);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";

      // 선 밖에 가장 오래 있던 천체가 얼마나 위험한지
      let danger = 0;
      let reach = 0;
      for (const star of engine.stars) {
        danger = Math.max(danger, star.out / OUT_SECONDS);
        const at = star.body.getPosition();
        if (star.born || star.age > 1) reach = Math.max(reach, Math.hypot(at.x, at.y) + radiusOf(star.tier));
      }
      const near = Math.max(0, Math.min(1, (reach - LIMIT * 0.82) / (LIMIT * 0.18)));

      drawGlow(ctx, "#818cf8", 0, 0, LIMIT * unit * 1.1, dark ? 0.22 : 0.2);
      if (danger > 0.05) drawGlow(ctx, "#f43f5e", 0, 0, LIMIT * unit * 1.45, danger * (0.45 + Math.sin(now / 90) * 0.15));
      ctx.lineWidth = 1;
      ctx.strokeStyle = dark ? "rgba(165,180,252,0.16)" : "rgba(79,70,229,0.14)";
      for (const far of [0.33, 0.66]) {
        ctx.beginPath();
        ctx.arc(0, 0, LIMIT * unit * far, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.lineWidth = 2.5 + near * 1.5;
      ctx.setLineDash([9, 8]);
      ctx.lineDashOffset = -now / 60;
      ctx.strokeStyle = danger > 0.05 ? "#f43f5e" : near > 0.3 ? "#f59e0b" : dark ? "#6366f1" : "#818cf8";
      ctx.beginPath();
      ctx.arc(0, 0, LIMIT * unit, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = dark ? "rgba(165,180,252,0.28)" : "rgba(79,70,229,0.22)";
      ctx.beginPath();
      ctx.arc(0, 0, ORBIT * unit, 0, Math.PI * 2);
      ctx.stroke();

      const { angle, held } = aimRef.current;
      const ux = Math.cos(angle);
      const uy = Math.sin(angle);
      const mine = radiusOf(engine.current);
      // 쏘면 처음 닿을 천체. 같은 것이면 빛난다
      let stop = 0;
      let target = -1;
      if (engine.ready) {
        for (const star of engine.stars) {
          const at = star.body.getPosition();
          const along = at.x * ux + at.y * uy;
          const off = Math.abs(at.x * uy - at.y * ux);
          const both = mine + radiusOf(star.tier);
          if (off >= both) continue;
          const touch = along + Math.sqrt(both * both - off * off);
          if (touch > stop && touch < ORBIT) {
            stop = touch;
            target = star.id;
          }
        }
        ctx.strokeStyle = dark ? "#a5b4fc" : "#4f46e5";
        ctx.globalAlpha = held ? 0.9 : 0.45;
        ctx.lineCap = "round";
        ctx.lineWidth = unit * 0.09;
        ctx.setLineDash([0.01, unit * 0.27]);
        ctx.lineDashOffset = -(now / 18) % (unit * 0.27);
        ctx.beginPath();
        ctx.moveTo(ux * (ORBIT - mine) * unit, uy * (ORBIT - mine) * unit);
        ctx.lineTo(ux * stop * unit, uy * stop * unit);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ux * stop * unit, uy * stop * unit, mine * unit, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      for (const star of engine.stars) {
        const { id, tier } = star;
        const at = star.body.getPosition();
        if (!bornAt.has(id)) bornAt.set(id, now);
        const since = (now - (bornAt.get(id) ?? now)) / 1000;
        const grow = star.born && since < 0.32 ? 0.7 + 0.3 * (1 + Math.sin((since / 0.32) * Math.PI) * 0.75) * Math.min(1, since / 0.16) : 1;
        const x = at.x * unit;
        const y = at.y * unit;
        const r = radiusOf(tier) * unit * grow;
        if (id === target && (tier === engine.current || engine.current === COMET)) {
          drawGlow(ctx, "#fbbf24", x, y, r * 1.8, 0.7 + Math.sin(now / 120) * 0.2);
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(x, y, r + 2.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        const speed = star.body.getLinearVelocity();
        if (!star.born && star.age < 0.6) {
          // 날아가는 꼬리
          ctx.strokeStyle = tier === COMET ? "rgba(34,211,238,0.5)" : `${PLANET_COLORS[tier]}66`;
          ctx.lineCap = "round";
          ctx.lineWidth = r * 1.5;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - speed.x * unit * 0.09, y - speed.y * unit * 0.09);
          ctx.stroke();
        }
        const hit = now - (hitAt.get(id) ?? -9999);
        const mood = star.out > 0.15 || overAt ? "scared" : star.born && since < 1.1 ? "happy" : hit < 220 ? "happy" : "calm";
        const blink = (now / 1000 + id * 1.7) % 3.7 < 0.13;
        const wobble = overAt || star.out <= 0.3 ? 0 : Math.sin(now / 28) * unit * 0.035;
        drawPlanet(ctx, tier, x + wobble, y, r, star.body.getAngle(), mood, blink, { x: ux, y: uy });
      }
      if (bornAt.size > 400) {
        // 오래된 번호는 지운다. 살아 있는 천체의 번호는 남긴다
        const alive = new Set(engine.stars.map((star) => star.id));
        for (const id of bornAt.keys()) if (!alive.has(id)) bornAt.delete(id);
        for (const id of hitAt.keys()) if (!alive.has(id)) hitAt.delete(id);
      }

      for (const { tier, x, y, size } of engine.debris) {
        drawPlanet(ctx, tier, x * unit, y * unit, radiusOf(tier) * unit * size, now / 300 + x, "scared");
      }
      if (engine.hole) {
        const { x, y, age } = engine.hole;
        const t = age / HOLE_SECONDS;
        const size = Math.min(1, age / 0.35) * (1 + t * 0.5) * (t > 0.95 ? Math.max(0.05, (1 - t) * 20) : 1);
        drawHole(ctx, x * unit, y * unit, unit * 1.05 * size, now);
      }

      if (!engine.over && !engine.hole) {
        // 다음 것은 장전되면서 커진다
        const load = engine.ready ? Math.min(1, 0.55 + (now - shownAt) / 260) : 0.55;
        ctx.globalAlpha = engine.ready ? 1 : 0.45;
        drawPlanet(ctx, engine.current, ux * ORBIT * unit, uy * ORBIT * unit, mine * unit * load, now / 900, "calm", false, { x: -ux, y: -uy });
        ctx.globalAlpha = 1;
      }

      ctx.save();
      ctx.scale(unit, unit);
      sparks.update(dt, 0);
      sparks.draw(ctx);
      ctx.restore();

      const flash = 1 - (now - bangAt) / 500;
      if (flash > 0) {
        ctx.globalAlpha = flash * 0.85;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-width, -height, width * 2, height * 2);
        ctx.globalAlpha = 1;
      }

      if (engine.shots === 0 && !engine.over) {
        ctx.font = `800 ${Math.max(14, unit * 0.44)}px ${FONT}`;
        ctx.fillStyle = ink;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 5;
        ["누른 채 빙 돌려 자리를 잡고", "손을 떼면 가운데로 날아가요"].forEach((text, i) => {
          ctx.strokeText(text, 0, unit * (1.7 + i * 0.7));
          ctx.fillText(text, 0, unit * (1.7 + i * 0.7));
        });
      }

      for (const pop of pops) {
        pop.age += dt;
        const t = pop.age / pop.life;
        if (t >= 1) continue;
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
        ctx.font = `900 ${pop.size * unit * (0.5 + Math.min(1, pop.age / 0.12) * 0.5)}px ${FONT}`;
        ctx.strokeStyle = outline;
        ctx.lineWidth = unit * 0.13;
        const y = (pop.y - t * 0.6) * unit;
        ctx.strokeText(pop.text, pop.x * unit, y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x * unit, y);
      }
      ctx.globalAlpha = 1;
      pops = pops.filter((pop) => pop.age < pop.life);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      stopFit();
    };
  }, [engine]);

  const aimAt = (event: PointerEvent<HTMLDivElement>) => {
    const { unit, cx, cy } = boardRef.current;
    const box = event.currentTarget.getBoundingClientRect();
    const dx = event.clientX - box.left - cx;
    const dy = event.clientY - box.top - cy;
    // 한가운데에서는 방향이 마구 바뀌므로 그대로 둔다
    if (Math.hypot(dx, dy) > unit * 0.5) aimRef.current.angle = Math.atan2(dy, dx);
  };

  return (
    <div
      onPointerDown={(event) => {
        if (!event.isPrimary || engine.over) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        aimRef.current.held = true;
        aimAt(event);
      }}
      onPointerMove={(event) => {
        // 마우스는 누르지 않아도 따라간다
        if (event.isPrimary && (aimRef.current.held || event.pointerType === "mouse")) aimAt(event);
      }}
      onPointerUp={(event) => {
        if (!event.isPrimary || !aimRef.current.held) return;
        aimRef.current.held = false;
        if (!engine.launch(aimRef.current.angle)) return;
        vibrate(12);
        onChange();
      }}
      onPointerCancel={() => {
        aimRef.current.held = false;
      }}
      className="relative min-h-0 flex-1 cursor-crosshair touch-none select-none"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
