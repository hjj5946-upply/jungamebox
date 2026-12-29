import { useEffect, useImperativeHandle, useRef, useState, type PointerEvent, type Ref } from "react";
import { fitCanvas, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import { CARD_RATIO, CORNER, drawSuit, paintBack, paintFace, suitColor } from "./cardArt";
import { cardTier, type Card, type Suit } from "./cards";
import { drawCurl, extentOf, flippedShift, fullPull, liftedOf } from "./curl";

/** deal 카드 더미가 쌓임 → down 덮인 카드 → opening 넘어가는 중 → up 펼쳐짐 → leaving 치우는 중 */
export type Phase = "deal" | "down" | "opening" | "up" | "leaving";

export type CardStageHandle = { open: () => void; next: () => void };

type Props = {
  ref?: Ref<CardStageHandle>;
  /** 다시 섞으면 key 를 바꿔 새로 만든다 */
  deck: Card[];
  onPhase: (phase: Phase) => void;
  /** 카드가 완전히 펼쳐진 순간 */
  onOpened: () => void;
  /** 얼마나 들췄는지: 0 덮임, 1 살짝, 2 넘어가기 직전 */
  onPeek: (level: number) => void;
};

type Control = CardStageHandle & {
  down: (x: number, y: number) => void;
  move: (x: number, y: number) => void;
  up: (canceled: boolean) => void;
};

type Bit = { x: number; y: number; vx: number; vy: number; angle: number; spin: number; size: number; life: number; max: number; suit: Suit | null; color: string };

const DEAL_SEC = 0.55;
const FLIP_SEC = 0.5;
const TAP_FLIP_SEC = 0.72;
const LEAVE_SEC = 0.3;
const TAP_GUARD_SEC = 0.35; // 두 번 누른 탭이 다음 동작까지 이어지지 않게 한다
const OPEN_RATIO = 0.5; // 카드의 이만큼을 들추면 저절로 넘어간다
const PULL_GAIN = 1.2; // 손가락보다 조금 더 따라와 짧은 화면에서도 끝까지 넘길 수 있다
const HINT_AFTER_SEC = 1.6;
const CORNER_ANGLE = Math.atan2(1, 1);
const GOLD = "#d9a441";

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
/** -π ~ π 로 맞춘다 */
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** 이 방향으로 넘기면 앞면이 거꾸로 놓이는지 */
const landsTurned = (angle: number) => Math.abs(wrapAngle(angle * 2)) > Math.PI / 2 + 0.01;

export default function CardStage({ ref, deck, onPhase, onOpened, onPeek }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const [cardWidth, setCardWidth] = useState(0);
  const handlersRef = useRef({ onPhase, onOpened, onPeek });
  const controlRef = useRef<Control | null>(null);

  useEffect(() => {
    handlersRef.current = { onPhase, onOpened, onPeek };
  });

  useImperativeHandle(ref, () => ({
    open: () => controlRef.current?.open(),
    next: () => controlRef.current?.next(),
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const area = areaRef.current;
    const root = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !area || !root || !ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let cx = 0;
    let cy = 0;
    let w = 0; // 카드 폭
    let back: HTMLCanvasElement | null = null;
    let face: HTMLCanvasElement | null = null;
    let faceIndex = -1;

    let index = 0;
    let phase: Phase = "deal";
    let age = 0; // 지금 단계에 들어온 뒤 지난 시간
    let idle = 0; // 덮인 카드를 건드리지 않은 시간
    let angle = CORNER_ANGLE;
    let pull = 0;
    let faceTurned = false;
    let flip = { from: 0, sec: FLIP_SEC };
    let grab: { x: number; y: number; dx: number; dy: number; at: number; moved: boolean; phase: Phase } | null = null;
    let peek = 0;
    let tick = 0;
    let slam = 0;
    let shake = 0;
    let glow = 0;
    let bits: Bit[] = [];
    let raf = 0;
    let last = performance.now();

    const setPhase = (next: Phase) => {
      phase = next;
      age = 0;
      handlersRef.current.onPhase(next);
    };
    const setPeek = (level: number) => {
      if (level === peek) return;
      peek = level;
      handlersRef.current.onPeek(level);
    };

    const stopFit = fitCanvas(canvas, root, (rw, rh, d) => {
      width = rw;
      height = rh;
      dpr = d;
      const outer = root.getBoundingClientRect();
      const box = area.getBoundingClientRect();
      cx = box.left - outer.left + box.width / 2;
      cy = box.top - outer.top + box.height / 2;
      w = Math.max(110, Math.min(280, box.width * 0.72, (box.height * 0.9) / CARD_RATIO));
      back = paintBack(w, dpr);
      faceIndex = -1;
      setCardWidth(w);
    });

    const startOpen = (sec: number) => {
      flip = { from: pull, sec };
      grab = null;
      setPeek(0);
      setPhase("opening");
    };

    const open = () => {
      if (phase !== "down" || age < TAP_GUARD_SEC || grab?.moved) return;
      if (pull < 2) {
        angle = CORNER_ANGLE;
        faceTurned = landsTurned(angle);
      }
      startOpen(TAP_FLIP_SEC);
    };
    const next = () => {
      if (phase !== "up" || age < TAP_GUARD_SEC || index >= deck.length - 1) return;
      setPhase("leaving");
    };

    controlRef.current = {
      open,
      next,
      down: (x, y) => {
        const box = area.getBoundingClientRect();
        grab = {
          x, y, dx: 0, dy: 0, at: performance.now(), moved: false, phase,
        };
        // 잡은 곳이 카드 어디인지(-1 ~ 1). 잡은 쪽 모서리가 들리게 하는 데 쓴다
        hold.x = Math.max(-1, Math.min(1, (x - box.left - box.width / 2) / (w / 2)));
        hold.y = Math.max(-1, Math.min(1, (y - box.top - box.height / 2) / ((w * CARD_RATIO) / 2)));
      },
      move: (x, y) => {
        if (!grab) return;
        grab.dx = x - grab.x;
        grab.dy = y - grab.y;
        if (Math.hypot(grab.dx, grab.dy) > 8) grab.moved = true;
      },
      up: (canceled) => {
        const g = grab;
        grab = null;
        if (!g || canceled || g.moved || g.phase !== phase || performance.now() - g.at > 400) return;
        if (phase === "down") open();
        else next();
      },
    };
    const hold = { x: 0, y: 0 };

    const burst = (card: Card) => {
      const tier = cardTier(card);
      const count = [16, 44, 90][tier];
      const power = [330, 520, 720][tier];
      const color = suitColor(card.suit);
      const ink = syncNeonTheme().dark && color !== "#c81e2b" ? "#e4e4e7" : color; // 검은 무늬는 다크에서 묻힌다
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const speed = power * rand(0.45, 1);
        const max = rand(0.7, 1.1) * (1 + tier * 0.35);
        const isSuit = i % 3 !== 0;
        bits.push({
          x: Math.cos(a) * w * 0.4, y: Math.sin(a) * w * 0.55,
          vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 80,
          angle: rand(0, 6), spin: rand(-7, 7), size: isSuit ? rand(12, 18 + tier * 5) : rand(3, 7),
          life: max, max, suit: isSuit ? card.suit : null, color: isSuit && i % 2 ? ink : GOLD,
        });
      }
      slam = 1;
      shake = [2, 6, 12][tier];
      glow = tier === 0 ? 0 : 1;
      vibrate([[25], [30, 40, 70], [40, 40, 60, 40, 180]][tier]);
    };

    const update = (dt: number) => {
      age += dt;
      if (phase === "deal") {
        if (age >= DEAL_SEC) {
          setPhase("down");
          idle = 0;
        }
        return;
      }

      if (phase === "down") {
        if (grab?.moved) {
          idle = 0;
          const dist = Math.hypot(grab.dx, grab.dy);
          // 끄는 방향의 반대쪽이 들린다. 잡은 모서리 쪽으로 조금 기울인다
          const want = Math.atan2(-grab.dy / dist + hold.y * 0.55, -grab.dx / dist + hold.x * 0.55);
          if (pull < 3) {
            angle = want;
            faceTurned = landsTurned(angle);
          } else angle += wrapAngle(want - angle) * (1 - Math.exp(-dt * 12));
          pull += (Math.max(0, dist - 8) * PULL_GAIN - pull) * (1 - Math.exp(-dt * 22));

          const ratio = liftedOf(w, pull) / extentOf(w, angle);
          const step = Math.floor(ratio / 0.07);
          if (step > tick) vibrate(5 + step * 2);
          tick = step;
          setPeek(ratio > 0.34 ? 2 : ratio > 0.08 ? 1 : 0);
          if (ratio >= OPEN_RATIO) startOpen(FLIP_SEC);
        } else {
          tick = 0;
          setPeek(0);
          idle += dt;
          // 가만히 두면 모서리가 살짝 들썩여 들출 수 있다는 것을 알린다
          const t = (idle - HINT_AFTER_SEC) % 2.6;
          const hinting = !grab && idle > HINT_AFTER_SEC && t < 0.9;
          if (hinting && pull < 2) angle = CORNER_ANGLE;
          const target = hinting ? Math.sin((t / 0.9) * Math.PI) * w * 0.2 : 0;
          pull += (target - pull) * (1 - Math.exp(-dt * 14));
          if (pull < 0.3) pull = 0;
        }
      } else if (phase === "opening") {
        const t = clamp01(age / flip.sec);
        pull = flip.from + (fullPull(w, angle) - flip.from) * easeInOut(t);
        if (t >= 1) {
          setPhase("up");
          burst(deck[index]);
          handlersRef.current.onOpened();
        }
      } else if (phase === "leaving" && age >= LEAVE_SEC) {
        index++;
        pull = 0;
        idle = 0;
        glow = 0;
        setPhase("down");
      }
    };

    /* ── 그리기 ── */
    const cardShadow = (x: number, y: number, scale: number) => {
      for (let grow = 0; grow <= 14; grow += 1.5) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.022)";
        ctx.beginPath();
        const cw = (w + grow * 2) * scale;
        const ch = (w * CARD_RATIO + grow * 2) * scale;
        ctx.roundRect(x - cw / 2, y - ch / 2 + 5, cw, ch, w * CORNER + grow);
        ctx.fill();
      }
    };

    /** 남은 카드 더미. 장수에 따라 두께가 줄어든다 */
    const drawPile = (count: number) => {
      if (!back || count <= 0) return;
      const layers = Math.ceil(count / 6);
      const h = w * CARD_RATIO;
      cardShadow(0, layers, 1);
      for (let i = layers; i >= 0; i--) {
        let y = i * 1.6;
        if (phase === "deal") {
          // 아래 장부터 차례로 떨어져 쌓인다
          const t = clamp01((age - ((layers - i) / (layers + 1)) * 0.3) / 0.25);
          if (t <= 0) continue;
          y -= (1 - easeOut(t)) * (cy + h);
        }
        ctx.drawImage(back, -w / 2, -h / 2 + y, w, h);
        if (i > 0) {
          ctx.fillStyle = "rgba(0, 0, 0, 0.16)";
          ctx.beginPath();
          ctx.roundRect(-w / 2, -h / 2 + y, w, h, w * CORNER);
          ctx.fill();
        }
      }
    };

    const drawRays = (now: number, tier: number) => {
      const long = w * (tier === 2 ? 1.7 : 1.25);
      ctx.save();
      ctx.rotate(now / 3500);
      ctx.fillStyle = GOLD;
      for (let i = 0; i < 16; i++) {
        ctx.rotate(Math.PI / 8);
        ctx.globalAlpha = glow * (i % 2 ? 0.12 : 0.24);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-long * 0.1, -long);
        ctx.lineTo(long * 0.1, -long);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawBits = () => {
      for (const b of bits) {
        ctx.globalAlpha = Math.min(1, (b.life / b.max) * 2);
        if (b.suit) {
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.angle);
          drawSuit(ctx, b.suit, 0, 0, b.size, b.color);
          ctx.restore();
        } else {
          ctx.fillStyle = b.color;
          ctx.fillRect(b.x - b.size / 2, b.y - b.size / 2, b.size, b.size);
        }
      }
      ctx.globalAlpha = 1;
    };

    const draw = (now: number) => {
      if (!back) return;
      if (faceIndex !== index) {
        face = paintFace(deck[index], w, dpr);
        faceIndex = index;
      }
      if (!face) return;
      const h = w * CARD_RATIO;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height); // 투명 — 사이트 배경이 그대로 비친다
      ctx.translate(cx + rand(-shake, shake), cy + rand(-shake, shake));

      if (phase === "deal") {
        drawPile(deck.length);
        return;
      }
      if (glow > 0) drawRays(now, cardTier(deck[index]));
      drawBits(); // 결과를 가리지 않게 카드 뒤에서 퍼진다
      drawPile(deck.length - index - 1);

      ctx.save();
      if (phase === "down" || phase === "opening") {
        // 넘어가며 옆으로 밀려나는 만큼 되돌리고, 비스듬히 넘어간 카드는 똑바로 세운다
        const t = phase === "opening" ? easeInOut(clamp01(age / flip.sec)) : 0;
        const spin = wrapAngle(angle * 2 + (faceTurned ? Math.PI : 0));
        const over = liftedOf(w, pull) / flippedShift(w, angle); // 넘어간 비율. 완전히 넘어가면 1
        const shift = flippedShift(w, angle) * over * over * Math.min(1, t * 2);
        const lift = 1 + (phase === "opening" ? 0.1 * Math.sin((t * Math.PI) / 2) : 0);
        ctx.scale(lift, lift);
        ctx.rotate(-spin * t);
        ctx.translate(Math.cos(angle) * shift, Math.sin(angle) * shift);
        if (index === deck.length - 1 && t === 0) cardShadow(0, 0, 1);
        drawCurl(ctx, w, { angle, pull }, back, face, faceTurned, Math.max(0, 1 - t * 4));
      } else {
        const t = phase === "leaving" ? clamp01(age / LEAVE_SEC) : 0;
        const scale = (1 + 0.1 * slam) * (1 - 0.78 * t);
        ctx.translate(0, t * t * (height - cy - 110));
        ctx.rotate(t * 0.5);
        cardShadow(0, 0, scale);
        ctx.scale(scale, scale);
        ctx.drawImage(face, -w / 2, -h / 2, w, h);
      }
      ctx.restore();
    };

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      raf = requestAnimationFrame(frame);
      if (w === 0) return;
      update(dt);
      slam *= Math.pow(0.0002, dt);
      shake = shake < 0.2 ? 0 : shake * Math.pow(0.004, dt);
      for (const b of bits) {
        b.life -= dt;
        b.vx *= Math.pow(0.2, dt);
        b.vy = b.vy * Math.pow(0.2, dt) + 260 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.angle += b.spin * dt;
      }
      bits = bits.filter((b) => b.life > 0);
      draw(now);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      stopFit();
    };
  }, [deck]);

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    controlRef.current?.down(e.clientX, e.clientY);
  };

  return (
    <>
      {/* 들춘 카드가 무대 밖으로 나가도 잘리지 않게 캔버스는 화면 전체를 덮는다 */}
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-10 h-full w-full" />
      <div ref={areaRef} className="flex min-h-0 flex-1 items-center justify-center">
        <div
          onPointerDown={onDown}
          onPointerMove={(e) => e.isPrimary && controlRef.current?.move(e.clientX, e.clientY)}
          onPointerUp={(e) => e.isPrimary && controlRef.current?.up(false)}
          onPointerCancel={(e) => e.isPrimary && controlRef.current?.up(true)}
          className="cursor-grab touch-none active:cursor-grabbing"
          style={{ width: cardWidth, height: cardWidth * CARD_RATIO }}
        />
      </div>
    </>
  );
}
