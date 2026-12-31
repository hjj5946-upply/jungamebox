import { gsap } from "gsap";
import { createSparks, drawGlow, fitCanvas, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import { getAura, SWORD_IMAGES, type Outcome } from "./weapons";

/**
 * 대장간 연출. 무기 그림이 픽셀 아트라서 모루, 망치, 불꽃, 파편을 모두 네모로 그린다.
 * 결과는 밖에서 정해 오고 여기서는 보여 주기만 한다.
 */

export type ForgeJob =
  | { id: number; kind: "enhance"; from: number; outcome: Outcome }
  | { id: number; kind: "restore"; from: number };

type Callbacks = {
  /** 결과가 눈에 보이는 순간 */
  onReveal: (job: ForgeJob) => void;
  /** 연출이 끝나 다시 조작할 수 있는 순간 */
  onDone: (job: ForgeJob) => void;
};

type Shard = { homeX: number; homeY: number; x: number; y: number; vx: number; vy: number; color: string };

const SPRITE = 128; // 무기 원본 크기(px)
const CELL = 4; // 파편 하나가 차지하는 원본 픽셀
const SIZE = 156; // 화면에 그리는 무기 크기
const DRAW = SIZE / SPRITE;
const ANVIL_BOTTOM = 26; // 모루 바닥과 캔버스 아래쪽 사이
const ANVIL_H = 62;
const HAMMER_LEN = 100;
const REST = 1.05; // 쉴 때 망치 각도(라디안). 0 이면 내려친 상태
const GRAVITY = 900;
const FIRE = ["#fde047", "#fb923c", "#f97316", "#ef4444"];

/** 단계가 높을수록 여러 번 치고, 마지막 한 방 앞에서 오래 뜸을 들인다 */
const strikesOf = (lv: number) => (lv <= 5 ? 1 : lv <= 10 ? 2 : 3);
const suspenseOf = (lv: number) => (lv <= 5 ? 0 : lv <= 10 ? 0.3 : lv <= 13 ? 0.7 : lv <= 15 ? 1.1 : 1.6);

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const rand = (min: number, max: number) => min + Math.random() * (max - min);

export function createForge(canvas: HTMLCanvasElement, wrap: HTMLElement, startLevel: number) {
  const ctx = canvas.getContext("2d");
  const buffer = document.createElement("canvas"); // 달아오른 무기를 미리 물들이는 곳
  buffer.width = buffer.height = SPRITE;
  const paint = buffer.getContext("2d", { willReadFrequently: true });
  if (!ctx || !paint) return null;

  const images = SWORD_IMAGES.map((src) => {
    const image = new Image();
    image.src = src;
    return image;
  });

  const sparks = createSparks();
  const embers = createSparks(); // 위로 떠오르는 불티
  // GSAP 이 움직이는 값
  const fx = { hammer: REST, heat: 0, white: 0, cold: 0, squash: 0, lift: 0, crack: 0, charge: 0, burst: 0, gather: 0, pop: 1 };
  let shown: number | null = startLevel; // null 이면 부서져서 없다
  let shards: Shard[] = [];
  let pile: number | null = null; // 그림을 다 읽으면 바닥에 흩어 놓을 무기 단계
  let cracks: { x: number; y: number }[][] = [];
  let timeline: gsap.core.Timeline | null = null;
  let playing = false;
  let shake = 0;
  let width = 0;
  let height = 0;
  let dpr = 1;
  let time = 0;
  let emberClock = 0;
  let last = performance.now();
  let raf = 0;

  const stopFit = fitCanvas(canvas, wrap, (w, h, d) => {
    width = w;
    height = h;
    dpr = d;
  });

  const floorY = () => height - ANVIL_BOTTOM;
  const center = () => ({ x: width / 2, y: floorY() - ANVIL_H - 52 });

  /* ── 사건 ── */
  const spray = (count: number, speed: number, size = 7) => {
    const c = center();
    for (const color of FIRE) sparks.burst(c.x, c.y, color, Math.ceil(count / FIRE.length), speed, size, 0.8);
  };

  const strike = () => {
    spray(22, 420);
    shake = 7;
    vibrate(18);
  };

  const makeCracks = () => {
    cracks = Array.from({ length: 7 }, (_, i) => {
      let angle = (i / 7) * Math.PI * 2 + rand(-0.3, 0.3);
      let x = SPRITE / 2;
      let y = SPRITE / 2;
      const line = [{ x, y }];
      for (let k = 0; k < 6; k++) {
        angle += rand(-0.7, 0.7);
        x += Math.cos(angle) * 12;
        y += Math.sin(angle) * 12;
        line.push({ x, y });
      }
      return line;
    });
  };

  /** 무기 그림의 픽셀을 그대로 파편으로 바꾼다 */
  const breakApart = (level: number) => {
    const c = center();
    shards = [];
    // 그림을 받지 못했으면 파편만 생략한다. drawImage 가 예외를 던지면 파괴 결과가 반영되지 않는다
    if (images[level].naturalWidth === 0) return;
    paint.globalCompositeOperation = "source-over";
    paint.clearRect(0, 0, SPRITE, SPRITE);
    paint.drawImage(images[level], 0, 0, SPRITE, SPRITE);
    const data = paint.getImageData(0, 0, SPRITE, SPRITE).data;
    for (let py = CELL / 2; py < SPRITE; py += CELL) {
      for (let px = CELL / 2; px < SPRITE; px += CELL) {
        const i = (py * SPRITE + px) * 4;
        if (data[i + 3] < 100) continue;
        const dx = (px - SPRITE / 2) * DRAW;
        const dy = (py - SPRITE / 2) * DRAW;
        const angle = Math.atan2(dy, dx) + rand(-0.5, 0.5);
        const speed = rand(120, 480);
        shards.push({
          homeX: dx, homeY: dy, x: c.x + dx, y: c.y + dy,
          vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 220,
          color: `rgb(${data[i]},${data[i + 1]},${data[i + 2]})`,
        });
      }
    }
  };

  const shatter = () => {
    if (shown === null) return;
    const c = center();
    breakApart(shown);
    shown = null;
    spray(70, 620, 9);
    sparks.ring(c.x, c.y, "#ef4444", 520, 0.5);
    shake = 20;
    vibrate([60, 40, 120]);
  };

  const reveal = (from: number, outcome: Outcome) => {
    const c = center();
    if (outcome === "success") {
      const next = from + 1;
      const aura = getAura(next);
      const big = next >= 14 ? 2 : next >= 6 ? 1 : 0;
      shown = next;
      fx.white = 1;
      fx.burst = 1;
      fx.pop = 1.35 + big * 0.1;
      spray(40 + big * 40, 480 + big * 120, 8);
      sparks.burst(c.x, c.y, big ? aura.color : "#fde047", 20 + big * 25, 520, 8, 1);
      sparks.ring(c.x, c.y, big ? aura.color : "#fb923c", 360 + big * 120, 0.5);
      if (big === 2) sparks.ring(c.x, c.y, "#ffffff", 700, 0.6);
      shake = 9 + big * 5;
      vibrate(big === 2 ? [40, 50, 40, 50, 140] : 40);
    } else {
      if (outcome === "drop") shown = from - 1;
      fx.cold = 1;
      // 김이 빠지듯 재가 피어오른다
      embers.burst(c.x, c.y, "#9ca3af", 26, 130, 12, 1.2);
      shake = 5;
      vibrate([15, 60, 15]);
    }
    fx.heat = 0;
  };

  const settle = () => {
    gsap.killTweensOf(fx);
    Object.assign(fx, { hammer: REST, heat: 0, white: 0, cold: 0, squash: 0, lift: 0, crack: 0, charge: 0, burst: 0, gather: 0, pop: 1 });
  };

  const play = (job: ForgeJob, { onReveal, onDone }: Callbacks) => {
    timeline?.kill();
    settle();
    pile = null;
    playing = true;
    const tl = gsap.timeline({
      onComplete: () => {
        playing = false;
        onDone(job);
      },
    });
    timeline = tl;

    if (job.kind === "restore") {
      // 흩어진 조각이 제자리로 돌아와 다시 붙는다
      tl.to(fx, { gather: 1, duration: 1, ease: "power2.in" })
        .call(() => {
          const c = center();
          shards = [];
          shown = job.from;
          fx.gather = 0;
          fx.white = 1;
          fx.pop = 1.2;
          sparks.ring(c.x, c.y, "#60a5fa", 460, 0.5);
          sparks.burst(c.x, c.y, "#60a5fa", 40, 460, 8, 0.8);
          vibrate(50);
          onReveal(job);
        })
        .to(fx, { white: 0, pop: 1, duration: 0.45, ease: "power2.out" });
      return;
    }

    const { from, outcome } = job;
    const strikes = strikesOf(from);
    const suspense = suspenseOf(from);
    for (let i = 1; i < strikes; i++) {
      tl.to(fx, { hammer: 1.3, duration: 0.17, ease: "power2.out" })
        .to(fx, { hammer: 0, duration: 0.09, ease: "power3.in" })
        .call(strike)
        .to(fx, { heat: (i / strikes) * 0.75, squash: 1, duration: 0.05 })
        .to(fx, { squash: 0, duration: 0.12 });
    }
    tl.to(fx, { hammer: suspense ? 1.75 : 1.3, duration: 0.17 + suspense * 0.2, ease: "power2.out" });
    if (suspense) {
      tl.to(fx, { charge: 1, heat: 0.9, duration: suspense, ease: "power1.in" });
      const start = tl.duration() - suspense;
      for (let t = 0; t < suspense; t += 0.36) tl.call(() => vibrate(10), undefined, start + t); // 심장 박동
    }
    tl.to(fx, { hammer: 0, duration: 0.08, ease: "power3.in" }, tl.duration());

    tl.call(() => {
      tl.timeScale(1); // 건너뛰었더라도 결과는 제 속도로 보여 준다
      fx.charge = 0;
      if (outcome === "destroy") {
        makeCracks();
        strike();
      } else {
        reveal(from, outcome);
        onReveal(job);
      }
    });

    if (outcome === "destroy") {
      tl.to(fx, { crack: 1, heat: 1, duration: 0.55, ease: "steps(6)" })
        .call(() => {
          shatter();
          onReveal(job);
        })
        .to(fx, { hammer: REST, crack: 0, heat: 0, duration: 0.4 })
        .to({}, { duration: 0.6 });
    } else if (outcome === "success") {
      const hold = from >= 13 ? 0.9 : from >= 5 ? 0.5 : 0.32;
      tl.to(fx, { hammer: REST, white: 0, pop: 1, duration: hold, ease: "back.out(2)" })
        .to(fx, { burst: 0, duration: hold }, "<");
    } else {
      tl.fromTo(fx, { squash: 1.3 }, { squash: 0, duration: 0.5, ease: "bounce.out" })
        .to(fx, { hammer: REST, duration: 0.4 }, "<")
        .to(fx, { cold: 0, duration: 0.3 });
    }
  };

  /* ── 그리기 ── */
  const block = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

  const drawAnvil = () => {
    const x = width / 2;
    const y = floorY() - ANVIL_H;
    ctx.save();
    ctx.translate(x, y);
    // 윗판과 왼쪽 뿔
    block("#374151", -64, 0, 128, 22);
    block("#374151", -80, 4, 16, 14);
    block("#374151", -92, 6, 12, 8);
    block("#6b7280", -64, 0, 128, 6);
    block("#6b7280", -80, 4, 16, 4);
    block("#9ca3af", -56, 0, 40, 3);
    // 허리와 받침
    block("#1f2937", -40, 22, 80, 8);
    block("#374151", -28, 30, 56, 14);
    block("#4b5563", -28, 30, 8, 14);
    block("#374151", -44, 44, 88, 8);
    block("#1f2937", -56, 52, 112, 10);
    block("#4b5563", -56, 52, 112, 3);
    // 달아오른 무기의 빛이 윗판에 비친다
    if (fx.heat > 0) {
      ctx.globalAlpha = fx.heat * 0.8;
      block("#fb923c", -48, 0, 96, 4);
    }
    ctx.restore();
  };

  const drawHammer = () => {
    const c = center();
    const tremble = fx.charge * 0.035;
    ctx.save();
    ctx.translate(c.x + HAMMER_LEN, c.y - 24);
    ctx.rotate(fx.hammer + rand(-tremble, tremble));
    // 자루
    block("#5b3413", -HAMMER_LEN, -6, HAMMER_LEN + 14, 12);
    block("#a16232", -HAMMER_LEN, -6, HAMMER_LEN + 14, 5);
    block("#1f2937", -8, -7, 22, 14);
    // 머리
    ctx.translate(-HAMMER_LEN, 0);
    block("#1f2937", -20, -30, 40, 60);
    block("#4b5563", -16, -26, 32, 52);
    block("#9ca3af", -16, -26, 8, 52);
    block("#374151", -20, -10, 40, 20);
    if (fx.charge > 0) {
      ctx.globalAlpha = fx.charge * 0.8;
      block("#fb923c", -20, 18, 40, 12);
      ctx.globalAlpha = 1;
      drawGlow(ctx, "#fb923c", 0, 24, 46, fx.charge * 0.7);
    }
    ctx.restore();
  };

  const tint = (color: string, alpha: number) => {
    if (alpha <= 0) return;
    paint.globalAlpha = Math.min(1, alpha);
    paint.fillStyle = color;
    paint.fillRect(0, 0, SPRITE, SPRITE);
    paint.globalAlpha = 1;
  };

  const drawWeapon = (level: number) => {
    const image = images[level];
    if (!image.complete || image.naturalWidth === 0) return;
    const c = center();
    paint.globalCompositeOperation = "source-over";
    paint.clearRect(0, 0, SPRITE, SPRITE);
    paint.drawImage(image, 0, 0, SPRITE, SPRITE);
    paint.globalCompositeOperation = "source-atop"; // 그림이 있는 자리만 물들인다
    tint(fx.heat > 0.6 ? "#fb923c" : "#ef4444", fx.heat * 0.75);
    tint("#64748b", fx.cold * 0.75);
    tint("#ffffff", fx.white);
    if (fx.crack > 0) {
      paint.lineWidth = 3;
      paint.strokeStyle = "#ffffff";
      for (const line of cracks) {
        paint.beginPath();
        line.slice(0, 1 + Math.ceil(fx.crack * (line.length - 1))).forEach((p, i) =>
          i === 0 ? paint.moveTo(p.x, p.y) : paint.lineTo(p.x, p.y)
        );
        paint.stroke();
      }
    }

    const quiver = (fx.charge + fx.crack) * 3;
    const bob = playing ? 0 : Math.sin(time * 2.2) * 4;
    ctx.save();
    ctx.translate(c.x + rand(-quiver, quiver), c.y + bob - fx.lift + fx.squash * 8);
    ctx.scale(fx.pop * (1 + fx.squash * 0.1), fx.pop * (1 - fx.squash * 0.18));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(buffer, -SIZE / 2, -SIZE / 2, SIZE, SIZE);
    ctx.restore();
  };

  const drawRays = (color: string, alpha: number, count: number) => {
    if (alpha <= 0) return;
    const c = center();
    const radius = height - c.y; // 캔버스 아래쪽에서 잘리지 않는 길이
    const fade = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, radius);
    fade.addColorStop(0, color);
    fade.addColorStop(1, `${color}00`);
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = fade;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const a = time * 0.35 + (i / count) * Math.PI * 2;
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.cos(a - 0.1) * radius, c.y + Math.sin(a - 0.1) * radius);
      ctx.lineTo(c.x + Math.cos(a + 0.1) * radius, c.y + Math.sin(a + 0.1) * radius);
    }
    ctx.fill();
    ctx.restore();
  };

  /** 마지막 한 방 직전, 불티가 무기로 빨려 든다 */
  const drawCharge = () => {
    if (fx.charge <= 0) return;
    const c = center();
    ctx.save();
    ctx.globalAlpha = fx.charge;
    for (let i = 0; i < 26; i++) {
      const t = (time * 1.5 + i * 0.137) % 1;
      const a = i * 2.4;
      const r = (1 - t) * 150 + 12;
      const size = 3 + t * 5;
      block(FIRE[i % FIRE.length], c.x + Math.cos(a) * r - size / 2, c.y + Math.sin(a) * r - size / 2, size, size);
    }
    ctx.restore();
  };

  /** 부서진 채 나갔다 돌아온 경우, 조각이 이미 바닥에 떨어져 있게 한다 */
  const layPile = (level: number) => {
    const image = images[level];
    if (!image.complete || image.naturalWidth === 0) return;
    breakApart(level);
    for (const s of shards) {
      s.x = Math.min(width - 4, Math.max(4, width / 2 + rand(-1, 1) * rand(20, 190)));
      s.y = floorY();
      s.vx = s.vy = 0;
    }
    pile = null;
  };

  const updateShards = (dt: number) => {
    const floor = floorY();
    for (const s of shards) {
      s.vy += GRAVITY * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      if (s.x < 4 || s.x > width - 4) {
        s.x = Math.min(width - 4, Math.max(4, s.x));
        s.vx *= -0.4;
      }
      if (s.y > floor) {
        s.y = floor;
        s.vy *= -0.32;
        s.vx *= 0.55;
      }
    }
  };

  const drawShards = () => {
    const c = center();
    const size = CELL * DRAW + 0.5;
    for (const s of shards) {
      const x = s.x + (c.x + s.homeX - s.x) * fx.gather;
      const y = s.y + (c.y + s.homeY - s.y) * fx.gather;
      block(s.color, x - size / 2, y - size / 2, size, size);
    }
  };

  const draw = () => {
    const c = center();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height); // 투명 — 사이트 배경이 그대로 비친다
    ctx.translate(rand(-shake, shake), rand(-shake, shake));

    const aura = getAura(shown ?? 0);
    const pulse = 0.85 + 0.15 * Math.sin(time * 3);
    if (shown !== null && aura.rays) drawRays(aura.color, 0.4 * pulse, 10);
    drawRays(shown !== null && aura.power > 0 ? aura.color : "#fbbf24", fx.burst * 0.8, 14);
    if (shown !== null) drawGlow(ctx, aura.color, c.x, c.y, 90 + aura.power * 50, aura.power * 0.8 * pulse);
    if (fx.heat > 0) drawGlow(ctx, "#f97316", c.x, c.y, 100 + fx.charge * 40, fx.heat * 0.7);

    drawAnvil();
    drawCharge();
    if (shown !== null) drawWeapon(shown);
    drawShards();
    embers.draw(ctx);
    drawHammer();
    sparks.draw(ctx);
  };

  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    time += dt;
    syncNeonTheme();
    shake = shake < 0.2 ? 0 : shake * Math.pow(0.002, dt);

    // 강한 무기일수록 불티가 많이 피어오른다
    const power = shown === null ? 0 : getAura(shown).power;
    emberClock += dt * power * 22;
    while (emberClock > 1) {
      emberClock -= 1;
      const c = center();
      embers.burst(c.x + rand(-60, 60), c.y + rand(-30, 60), Math.random() < 0.7 ? getAura(shown ?? 0).color : pick(FIRE), 1, 30, 6, 1.3);
    }
    embers.update(dt, -130);
    sparks.update(dt, GRAVITY);
    if (fx.gather === 0) updateShards(dt);
    if (width > 0) {
      if (pile !== null) layPile(pile);
      draw();
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return {
    play,
    /** 마지막 한 방까지 빠르게 감는다 */
    skip() {
      timeline?.timeScale(7);
    },
    /** 연출 없이 단계가 바뀐 경우(판매, 소멸, 초기화) 새 무기가 위에서 떨어진다 */
    sync(level: number) {
      if (playing || shown === level) return;
      timeline?.kill();
      settle();
      shards = [];
      pile = null;
      shown = level;
      fx.lift = 190;
      timeline = gsap
        .timeline()
        .to(fx, { lift: 0, duration: 0.45, ease: "bounce.out" });
    },
    /** 연출 없이 부서진 상태로 만든다. 방금 화면에서 부서졌으면 그대로 둔다 */
    scatter(level: number) {
      if (playing || shown === null) return;
      timeline?.kill();
      settle();
      shown = null;
      pile = level;
    },
    destroy() {
      cancelAnimationFrame(raf);
      stopFit();
      timeline?.kill();
      gsap.killTweensOf(fx);
    },
  };
}

export type Forge = NonNullable<ReturnType<typeof createForge>>;
