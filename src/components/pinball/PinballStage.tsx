import { useEffect, useRef } from "react";
import { createSparks, drawGlow, fitCanvas, strokeNeon, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import {
  BALL_R, createEngine, STEP, WORLD_W,
  type Ball, type BallSpec, type Piece, type WinMode,
} from "./engine";

type Props = {
  balls: BallSpec[];
  mode: WinMode;
  /** 재생 배속 (1 또는 2) */
  speed: number;
  onResult: (winner: BallSpec, others: BallSpec[]) => void;
};

const COUNTDOWN = 3; // 초
const TRAIL = 14; // 꼬리 길이(점 개수)
const TRAIL_LAYERS = [[1, 0.5, 0.22], [0.65, 1, 0.22], [0.35, 1.5, 0.28]] as const; // 길이 비율, 굵기, 진하기
const SLOW_RANGE = 4; // 결승선까지 이만큼 남으면 슬로모션
const SLOW_BUDGET = 5; // 슬로모션을 쓰는 총 시간(초). 결승선 앞에서 여러 번 튕겨도 늘어지지 않게 한다
const FLIP_GAP = 1.4; // 역전 문구 사이의 최소 간격(초)
const FLIP_SHOW = 1.1; // 역전 문구가 떠 있는 시간(초)
const RESULT_DELAY = 1.3; // 승부가 난 뒤 결과 창이 뜨기까지(초)
const FONT = '"Pretendard Variable", Pretendard, sans-serif';

/** 아직 달리는 공을 당첨에 가까운 순서로. 1등 뽑기는 선두부터, 꼴찌 뽑기는 맨 뒤부터 */
const contenders = (balls: Ball[], mode: WinMode) =>
  balls.filter((b) => b.rank === null).sort((a, b) => (mode === "first" ? b.y - a.y : a.y - b.y));

export default function PinballStage({ balls, mode, speed, onResult }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const speedRef = useRef(speed);
  const onResultRef = useRef(onResult);

  useEffect(() => {
    speedRef.current = speed;
    onResultRef.current = onResult;
  }, [speed, onResult]);

  // balls 와 mode 는 판마다 고정이다. 새 판은 key 를 바꿔 다시 마운트한다.
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    const engine = createEngine(balls, mode);
    const sparks = createSparks();
    const trails = engine.balls.map(() => [] as { x: number; y: number }[]);

    let width = 0;
    let height = 0;
    let dpr = 1;
    const camera = { x: WORLD_W / 2, y: 4, zoom: 1 };
    let countdown = COUNTDOWN;
    let sinceWin = 0;
    let reported = false;
    let shake = 0;
    let whiteout = 0;
    let acc = 0;
    let lead = 0; // 지난 계산 뒤 흐른 시간. 이만큼 앞당겨 그려 슬로모션도 매끄럽다
    let trailClock = 0;
    let lastVibeAt = 0;
    let slowLeft = SLOW_BUDGET;
    let front: string | null = null; // 지금 당첨에 가장 가까운 사람
    let flipText: { name: string; color: string } | null = null;
    let flipAge = 0;
    let openGates = 0;
    let last = performance.now();
    let raf = 0;
    let theme = syncNeonTheme();

    const stopFit = fitCanvas(canvas, wrap, (w, h, d) => {
      width = w;
      height = h;
      dpr = d;
    });

    const at = (ball: Ball) => {
      const v = ball.body?.getLinearVelocity();
      return v ? { x: ball.x + v.x * lead, y: ball.y + v.y * lead } : { x: ball.x, y: ball.y };
    };

    const update = (dt: number, now: number) => {
      if (!engine.gateOpen) {
        const before = Math.ceil(countdown);
        countdown -= dt;
        if (Math.ceil(countdown) !== before) vibrate(countdown > 0 ? 12 : 40);
        if (countdown <= 0) {
          engine.openGate();
          shake = 0.25;
          for (let x = 0.5; x < WORLD_W; x += 1) sparks.burst(x, engine.gateY, "#22d3ee", 5, 6, 0.09, 0.6);
        }
      }

      const racing = contenders(engine.balls, mode);
      const focus: Ball | null = racing[0] ?? null;
      const rival: Ball | null = racing[1] ?? null;
      const winner = engine.winner;
      // 승부를 가르는 공: 1등 뽑기는 선두, 꼴찌 뽑기는 맨 뒤 사람 말고 하나 남은 다른 사람의 공
      const others = focus ? racing.filter((b) => b.name !== focus.name) : [];
      const decider = mode === "first" ? focus : others.length === 1 ? others[0] : null;
      const nearEnd = !winner && engine.gateOpen && decider !== null &&
        engine.finishY - decider.y < SLOW_RANGE && slowLeft > 0;
      if (nearEnd) slowLeft -= dt;
      const timeScale = winner ? (sinceWin < 0.7 ? 0.2 : 1) : nearEnd ? 0.35 : speedRef.current;

      acc += dt * timeScale;
      while (acc >= STEP) {
        acc -= STEP;
        engine.step();
      }
      lead = acc;

      // 집합 문이 열리는 순간
      const opened = engine.checkpoints.filter((c) => !c.body).length;
      if (opened > openGates) {
        const gate = engine.checkpoints[opened - 1];
        openGates = opened;
        for (let x = 0.5; x < WORLD_W; x += 1) sparks.burst(x, gate.y, "#facc15", 6, 8, 0.1, 0.7);
        shake = Math.max(shake, 0.3);
        vibrate([20, 30, 50]);
      }

      // 앞사람이 바뀌면 알린다. 너무 자주 뜨지 않게 간격을 둔다
      flipAge += dt;
      if (engine.gateOpen && !winner && focus && focus.name !== front && (front === null || flipAge > FLIP_GAP)) {
        if (front !== null) {
          flipText = { name: focus.name, color: focus.color };
          flipAge = 0;
          sparks.ring(focus.x, focus.y, focus.color, 7, 0.5);
        }
        front = focus.name;
      }

      for (const hit of engine.takeHits()) {
        if (hit.piece.kind === "warp") {
          // 순간이동한 자리까지 꼬리가 이어지지 않게 비운다
          trails[hit.ball.id].length = 0;
          for (const p of [hit, hit.ball]) {
            sparks.burst(p.x, p.y, hit.piece.color, 14, 7, 0.1, 0.6);
            sparks.ring(p.x, p.y, hit.piece.color, 6, 0.4);
          }
        } else if (hit.piece.kind === "kicker") {
          if (hit.piece.flash > 0.9) sparks.burst(hit.x, hit.y, hit.piece.color, 12, 8, 0.1, 0.5);
        } else if (hit.piece.kind === "bumper") {
          sparks.burst(hit.x, hit.y, hit.ball.color, 10, 7, 0.1, 0.5);
          sparks.ring(hit.piece.body.getPosition().x, hit.piece.body.getPosition().y, hit.piece.color, 5, 0.35);
        } else if (hit.speed > 5) {
          sparks.burst(hit.x, hit.y, hit.ball.color, 3, 4, 0.07, 0.35);
        }
        if (hit.ball === focus && now - lastVibeAt > 90) {
          lastVibeAt = now;
          vibrate(hit.piece.kind === "bumper" ? 14 : 5);
          if (hit.piece.kind === "bumper") shake = Math.max(shake, 0.12);
        }
      }

      if (winner) {
        if (sinceWin === 0) {
          const p = at(winner);
          sparks.burst(p.x, p.y, winner.color, 90, 13, 0.16, 1.2);
          sparks.ring(p.x, p.y, winner.color, 12, 0.7);
          sparks.ring(p.x, p.y, "#ffffff", 7, 0.5);
          shake = 0.5;
          whiteout = 0.7;
          vibrate([40, 60, 40, 60, 120]);
        }
        sinceWin += dt;
        if (!reported && sinceWin > RESULT_DELAY) {
          reported = true;
          const order = engine.standings();
          if (mode === "last") order.reverse();
          onResultRef.current(winner, order.filter((b) => b !== winner));
        }
      }

      trailClock += dt * timeScale;
      if (trailClock > 1 / 60) {
        trailClock = 0;
        engine.balls.forEach((ball, i) => {
          if (!ball.body) return;
          trails[i].push({ x: ball.x, y: ball.y });
          if (trails[i].length > TRAIL) trails[i].shift();
        });
      }

      sparks.update(dt * Math.max(0.35, Math.min(1, timeScale)), 9);
      shake *= Math.pow(0.004, dt);
      whiteout = Math.max(0, whiteout - dt * 1.6);

      // 카메라
      const celebrating = winner !== null && sinceWin < 2.5;
      const baseH = height / (width / WORLD_W); // 확대하지 않았을 때 보이는 높이
      let zoom = 1;
      let wantX = WORLD_W / 2;
      let wantY = engine.finishY;
      if (!engine.gateOpen) {
        wantY = baseH * 0.36;
      } else if (celebrating) {
        zoom = 1.5;
        wantX = winner.x;
        wantY = winner.y;
      } else if (nearEnd && focus) {
        // 막판에는 승부를 겨루는 두 공을 한 화면에 담는다
        const other = (mode === "first" ? rival : decider) ?? focus;
        zoom = Math.min(1.5, Math.max(1, Math.min(
          (baseH * 0.6) / (Math.abs(focus.y - other.y) + 1),
          WORLD_W / (Math.abs(focus.x - other.x) + 3)
        )));
        wantX = (focus.x + other.x) / 2;
        wantY = (focus.y + other.y) / 2;
      } else if (focus && mode === "first") {
        wantY = focus.y; // 위로는 쫓아오는 공, 아래로는 앞으로 갈 길
      } else if (focus) {
        // 꼴찌를 화면 위쪽에 두고 앞서가는 공까지 보여 준다. 무리가 길면 조금 물러난다
        const spread = racing[racing.length - 1].y - focus.y;
        zoom = Math.min(1, Math.max(0.8, (baseH * 0.65) / Math.max(1, spread)));
        wantY = focus.y + (baseH / zoom) * 0.24;
      }
      const follow = 1 - Math.exp(-dt * (nearEnd || winner ? 6 : 3.5));
      camera.zoom += (zoom - camera.zoom) * (1 - Math.exp(-dt * 3));
      const viewW = WORLD_W / camera.zoom;
      camera.x += (wantX - camera.x) * follow;
      camera.x = viewW >= WORLD_W ? WORLD_W / 2 : Math.min(WORLD_W - viewW / 2, Math.max(viewW / 2, camera.x));
      camera.y += (Math.min(engine.finishY + 1, wantY) - camera.y) * follow;
      return focus;
    };

    /* ── 그리기 ── */
    const drawPiece = (piece: Piece) => {
      const p = piece.body.getPosition();
      const v = piece.body.getLinearVelocity();
      const x = p.x + v.x * lead;
      const y = p.y;
      if (piece.kind === "warp") {
        const ready = piece.rest <= 0 ? 1 : 0.35;
        drawGlow(ctx, piece.color, x, y, piece.radius * (2 + piece.flash * 2), 0.6 * ready + piece.flash * 0.4);
        for (let i = 0; i < 3; i++) {
          const spin = last / 260 + i * 2.1;
          ctx.beginPath();
          ctx.arc(x, y, piece.radius * (1 - i * 0.28), spin, spin + 4.2);
          strokeNeon(ctx, piece.color, 0.08, 0.9 * ready);
        }
        return;
      }
      if (piece.radius > 0) {
        const pop = piece.kind === "bumper" ? 1 + piece.flash * 0.18 : 1;
        drawGlow(ctx, piece.color, x, y, piece.radius * (2.2 + piece.flash * 2.2), 0.35 + piece.flash * 0.65);
        ctx.beginPath();
        ctx.arc(x, y, piece.radius * pop, 0, Math.PI * 2);
        if (piece.kind === "bumper") {
          ctx.fillStyle = theme.surface;
          ctx.fill();
          strokeNeon(ctx, piece.color, 0.1, 0.7 + piece.flash * 0.3);
          ctx.beginPath();
          ctx.arc(x, y, piece.radius * 0.5 * pop, 0, Math.PI * 2);
          ctx.globalAlpha = 0.35 + piece.flash * 0.65;
          ctx.fillStyle = piece.flash > 0.5 ? "#ffffff" : piece.color;
          ctx.fill();
          ctx.globalAlpha = 1;
        } else {
          ctx.fillStyle = piece.flash > 0.3 ? "#ffffff" : piece.color;
          ctx.fill();
        }
        return;
      }
      ctx.save();
      if (piece.kind === "shutter") {
        // 벽 밖으로 나간 부분은 그리지 않는다
        ctx.beginPath();
        ctx.rect(0, y - 1, WORLD_W, 2);
        ctx.clip();
      }
      ctx.translate(x, y);
      ctx.rotate(piece.body.getAngle() + piece.body.getAngularVelocity() * lead);
      for (const b of piece.boxes) {
        ctx.save();
        ctx.rotate(b.angle);
        ctx.beginPath();
        if (piece.kind === "slider") {
          ctx.rect(-b.hw + 0.06, -b.hh + 0.06, b.hw * 2 - 0.12, b.hh * 2 - 0.12);
          ctx.fillStyle = piece.color;
          ctx.globalAlpha = 0.18 + piece.flash * 0.6;
          ctx.fill();
          ctx.globalAlpha = 1;
          strokeNeon(ctx, piece.color, 0.1, 0.8);
        } else if (piece.kind === "kicker") {
          // 작동할 수 있으면 밝고, 쉬는 동안은 어둡다
          const lift = -piece.flash * 0.35;
          ctx.moveTo(-b.hw + 0.12, lift);
          ctx.lineTo(b.hw - 0.12, lift);
          strokeNeon(ctx, piece.color, 0.24, piece.rest > 0 ? 0.3 + piece.flash * 0.7 : 1);
          ctx.beginPath();
          for (const cx of [-b.hw * 0.45, 0, b.hw * 0.45]) {
            ctx.moveTo(cx - 0.12, lift - 0.24);
            ctx.lineTo(cx, lift - 0.4);
            ctx.lineTo(cx + 0.12, lift - 0.24);
          }
          ctx.strokeStyle = piece.color;
          ctx.globalAlpha = piece.rest > 0 ? 0.2 : 0.9;
          ctx.lineWidth = 0.07;
          ctx.stroke();
          ctx.globalAlpha = 1;
        } else {
          ctx.moveTo(-b.hw + 0.08, 0);
          ctx.lineTo(b.hw - 0.08, 0);
          strokeNeon(ctx, piece.color, 0.17, 0.75 + piece.flash * 0.25);
        }
        ctx.restore();
      }
      if (piece.kind === "spinner" || piece.kind === "swing") {
        drawGlow(ctx, piece.color, 0, 0, 0.7, 0.9);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(0, 0, 0.13, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawFinish = () => {
      const y = engine.finishY;
      const cell = 0.25;
      for (const [x1, x2] of engine.finishSpans) {
        const count = Math.round((x2 - x1) / cell);
        const w = (x2 - x1) / count;
        for (let row = 0; row < 2; row++) {
          for (let i = 0; i < count; i++) {
            ctx.fillStyle = (i + row) % 2 === 0 ? "#ffffff" : "#1f2937";
            ctx.fillRect(x1 + i * w, y - cell + row * cell, w, cell);
          }
        }
        drawGlow(ctx, "#facc15", (x1 + x2) / 2, y, 2.2, 0.35 + 0.15 * Math.sin(last / 180));
      }
    };

    const text = (value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center") => {
      ctx.font = `700 ${size}px ${FONT}`;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = theme.outline;
      ctx.strokeText(value, x, y);
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    };

    const draw = (focus: Ball | null) => {
      const scale = (width / WORLD_W) * camera.zoom;
      const toScreen = (x: number, y: number) => ({
        x: width / 2 + (x - camera.x) * scale,
        y: height / 2 + (y - camera.y) * scale,
      });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height); // 투명 — 사이트 배경이 그대로 비친다

      const ox = width / 2 - camera.x * scale + (Math.random() - 0.5) * shake * scale;
      const oy = height / 2 - camera.y * scale + (Math.random() - 0.5) * shake * scale;
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy);
      const top = camera.y - height / scale / 2 - 4;
      const bottom = camera.y + height / scale / 2 + 4;

      // 양옆 벽
      for (const x of [0.03, WORLD_W - 0.03]) {
        ctx.beginPath();
        ctx.moveTo(x, Math.max(0, top));
        ctx.lineTo(x, Math.min(engine.finishY, bottom));
        strokeNeon(ctx, "#6366f1", 0.08, 0.7);
      }
      if (!engine.gateOpen) {
        ctx.beginPath();
        ctx.moveTo(0, engine.gateY);
        ctx.lineTo(WORLD_W, engine.gateY);
        strokeNeon(ctx, "#22d3ee", 0.14, 0.9);
      }
      for (const gate of engine.checkpoints) {
        if (!gate.body || gate.y < top || gate.y > bottom) continue;
        ctx.beginPath();
        ctx.moveTo(0, gate.y);
        ctx.lineTo(WORLD_W, gate.y);
        // 공이 모이기 시작하면 깜빡인다
        strokeNeon(ctx, "#facc15", 0.16, gate.waited > 0 ? 0.65 + 0.35 * Math.sin(last / 60) : 0.8);
      }
      if (bottom > engine.finishY) drawFinish();
      for (const piece of engine.pieces) {
        const y = piece.body.getPosition().y;
        if (y > top && y < bottom) drawPiece(piece);
      }

      // 꼬리 → 공 순서로 그려 공이 항상 위에 온다
      ctx.save();
      ctx.globalCompositeOperation = theme.dark ? "lighter" : "source-over";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      engine.balls.forEach((ball, i) => {
        const trail = trails[i];
        if (!ball.body || ball.y < top || ball.y > bottom) return;
        ctx.strokeStyle = ball.color;
        // 길이가 다른 선을 겹쳐 공 쪽으로 갈수록 굵고 밝게 만든다
        const p = at(ball);
        for (const [part, size, alpha] of TRAIL_LAYERS) {
          ctx.globalAlpha = alpha;
          ctx.lineWidth = BALL_R * size;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          for (let k = trail.length - 1; k >= trail.length * (1 - part); k--) ctx.lineTo(trail[k].x, trail[k].y);
          ctx.stroke();
        }
      });
      ctx.restore();
      const leaderRing = 0.12 * Math.sin(last / 90);
      for (const ball of engine.balls) {
        if (!ball.body || ball.y < top || ball.y > bottom) continue;
        const p = at(ball);
        const special = ball === (engine.winner ?? focus);
        drawGlow(ctx, ball.color, p.x, p.y, BALL_R * (special ? 4.5 : 2.6), special ? 0.9 : 0.55);
        ctx.fillStyle = ball.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, BALL_R, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.beginPath();
        ctx.arc(p.x - BALL_R * 0.3, p.y - BALL_R * 0.35, BALL_R * 0.3, 0, Math.PI * 2);
        ctx.fill();
        if (special && engine.gateOpen) {
          ctx.strokeStyle = theme.ink;
          ctx.lineWidth = 0.05;
          ctx.beginPath();
          ctx.arc(p.x, p.y, BALL_R * 1.7 + leaderRing, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      sparks.draw(ctx);

      /* ── 화면 고정 요소 ── */
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const order = engine.standings();
      if (mode === "last") order.reverse();
      const labelled = engine.balls.length <= 24 ? order : order.filter((b) => mode === "last" || b.rank === null).slice(0, 8);
      for (const ball of labelled) {
        if (!ball.body || ball.y < top || ball.y > bottom) continue;
        const p = at(ball);
        const s = toScreen(p.x, p.y);
        text(ball.name, s.x, s.y - BALL_R * scale - 9, ball === focus ? 13 : 11, ball === focus || !theme.dark ? theme.ink : ball.color);
      }

      if (engine.gateOpen) {
        // 한 사람의 공이 여러 개면 가장 앞선 공만 보여 준다
        const seen = new Set<string>();
        const top5 = order.filter((b) => !seen.has(b.name) && seen.add(b.name)).slice(0, 5);
        text(mode === "first" ? "선두" : "꼴찌 후보", 17, 21, 11, theme.ink, "left");
        top5.forEach((ball, i) => {
          const name = ball.name.length > 6 ? `${ball.name.slice(0, 6)}…` : ball.name;
          const y = 39 + i * 18;
          ctx.fillStyle = ball.color;
          ctx.beginPath();
          ctx.arc(21, y, 4, 0, Math.PI * 2);
          ctx.fill();
          text(name, 31, y, 12, theme.ink, "left");
        });
        if (mode === "last" && !engine.winner) {
          const left = engine.balls.filter((b) => b.rank === null).length;
          text(`남은 공 ${left}개`, 17, 39 + top5.length * 18 + 4, 11, theme.ink, "left");
        }

        if (flipText && flipAge < FLIP_SHOW && !engine.winner) {
          const pop = 1 + 0.5 * Math.max(0, 1 - flipAge * 7);
          ctx.save();
          ctx.globalAlpha = Math.min(1, (FLIP_SHOW - flipAge) * 4);
          ctx.translate(width / 2, 58);
          ctx.scale(pop, pop);
          drawGlow(ctx, flipText.color, 0, 0, 80, 0.5);
          text(mode === "first" ? "역전!" : "꼴찌 교체!", 0, -11, 14, theme.ink);
          text(flipText.name, 0, 12, 24, theme.dark ? flipText.color : theme.ink);
          ctx.restore();
        }

        // 오른쪽 진행 표시
        const barTop = 16;
        const barH = height - 32;
        ctx.fillStyle = "rgba(128,134,160,0.3)";
        ctx.fillRect(width - 9, barTop, 2, barH);
        for (let i = order.length - 1; i >= 0; i--) {
          const t = Math.min(1, Math.max(0, (order[i].y - engine.gateY) / (engine.finishY - engine.gateY)));
          ctx.fillStyle = order[i].color;
          ctx.beginPath();
          ctx.arc(width - 8, barTop + t * barH, i === 0 ? 4.5 : 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        const n = Math.ceil(countdown);
        const t = n - countdown; // 0→1
        ctx.save();
        ctx.translate(width / 2, height * 0.66);
        ctx.scale(1.6 - t * 0.6, 1.6 - t * 0.6);
        ctx.globalAlpha = Math.min(1, (1 - t) * 2);
        drawGlow(ctx, "#a78bfa", 0, 0, 110, 0.7 * (1 - t));
        text(String(n), 0, 0, 92, theme.ink);
        ctx.restore();
      }

      if (whiteout > 0) {
        ctx.fillStyle = `rgba(255,255,255,${whiteout})`;
        ctx.fillRect(0, 0, width, height);
      }
    };

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      theme = syncNeonTheme();
      if (width > 0) draw(update(dt, now));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      stopFit();
    };
  }, [balls, mode]);

  return (
    <div ref={wrapRef} className="relative h-full w-full">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
