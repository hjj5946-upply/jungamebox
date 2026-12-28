import { useEffect, useRef, useState } from "react";
import { fitCanvas, syncNeonTheme } from "../../lib/neon";
import { vibrate } from "../../lib/vibrate";
import { BOOST_SEC, COURSE, positionAt, SPURT_AT, TRIP_SEC, type RaceScript } from "./race";

export type RacerInfo = { name: string; image: string };

type Props = {
  racers: RacerInfo[];
  script: RaceScript;
  /** 재생 배속 (1 또는 2) */
  speed: number;
  onFinish: () => void;
};

type Puff = { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; color: string };

const COUNTDOWN = 3;
const PHOTO_MARGIN = 0.08; // 1, 2위의 시간 차이가 이보다 작으면 사진 판정(초)
const PHOTO_JUDGE = 1.5; // 판정 결과가 나오기까지(초)
const PHOTO_TOTAL = 3; // 사진을 띄워 두는 시간(초)
const SLOW_RANGE = 4; // 결승선까지 이만큼 남고 2위가 붙어 있으면 슬로모션
const LEAD_MARGIN = 0.3; // 이만큼 앞서야 역전으로 중계한다
const COMMENT_GAP = 1.3; // 중계 멘트 사이의 최소 간격(초)
const HOLD_AFTER = 1; // 모두 들어온 뒤 결과로 넘어가기까지(초)
const INK = "#11131f";
const FONT = '"Pretendard Variable", Pretendard, sans-serif';
const MEDALS = ["#facc15", "#d4d4d8", "#fb923c"];

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

// 이름 뒤의 조사는 받침에 따라 달라지므로 쉼표로 끊어 말한다
const LINES = {
  lead: ["{n}, 선두로 치고 나갑니다!", "역전! {n}, 앞으로 나섭니다!", "선두가 바뀝니다! {n}!", "{n}, 그대로 제쳐 버립니다!"],
  trip: ["아앗! {n}, 넘어졌습니다!", "{n}, 발이 꼬였어요!", "이게 무슨 일인가요, {n}!", "{n}, 데굴데굴 구릅니다!"],
  boost: ["{n}, 터보 가동!", "{n}, 갑자기 무섭게 달립니다!", "{n}, 숨겨 둔 힘이 나옵니다!"],
  close: ["누가 앞선 건지 모르겠습니다!", "그야말로 종이 한 장 차이!", "손에 땀을 쥐게 합니다!"],
};

export default function RaceStage({ racers, script, speed, onFinish }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const speedRef = useRef(speed);
  const onFinishRef = useRef(onFinish);
  const [comment, setComment] = useState({ id: 0, text: "선수들이 출발선에 섰습니다" });

  useEffect(() => {
    speedRef.current = speed;
    onFinishRef.current = onFinish;
  }, [speed, onFinish]);

  // racers 와 script 는 판마다 고정이다. 새 판은 key 를 바꿔 다시 마운트한다.
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!wrap || !canvas || !ctx) return;

    const count = racers.length;
    const { tracks, order } = script;
    const winner = order[0];
    const second = order[1];
    const margin = tracks[second].finish - tracks[winner].finish;
    const isPhoto = margin < PHOTO_MARGIN;

    // 그림의 투명한 여백을 잘라 내야 코끝이 결승선에 정확히 닿는다
    const sprites = racers.map(({ image }) => {
      const sprite = { image: new Image(), sx: 0, sy: 0, sw: 0, sh: 0 };
      sprite.image.onload = () => {
        const size = 64;
        const probe = document.createElement("canvas");
        probe.width = probe.height = size;
        const p = probe.getContext("2d");
        if (!p) return;
        p.drawImage(sprite.image, 0, 0, size, size);
        const { data } = p.getImageData(0, 0, size, size);
        let [left, top, right, bottom] = [size, size, 0, 0];
        for (let i = 0; i < size * size; i++) {
          if (data[i * 4 + 3] < 40) continue;
          const x = i % size;
          const y = Math.floor(i / size);
          left = Math.min(left, x);
          right = Math.max(right, x + 1);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y + 1);
        }
        const unit = sprite.image.naturalWidth / size;
        Object.assign(sprite, { sx: left * unit, sy: top * unit, sw: (right - left) * unit, sh: (bottom - top) * unit });
      };
      sprite.image.src = image;
      return sprite;
    });

    let width = 0;
    let height = 0;
    let dpr = 1;
    let countdown = COUNTDOWN;
    let time = 0; // 레이스 안의 시간
    let clock = 0; // 화면이 흐른 시간
    let photoAge = -1; // 0 이상이면 사진 판정 중
    let photo: HTMLCanvasElement | null = null;
    let won = false;
    let reported = false;
    let flash = 0;
    let shake = 0;
    let leader = -1;
    let saidAt = -COMMENT_GAP;
    let commentId = 0;
    let saidSpurt = false;
    let saidClose = false;
    let finished = 0;
    let ended = 0;
    let camera = 0; // 화면 오른쪽 기준선에 놓일 위치(m)
    let scale = 20; // 1m 의 픽셀
    let puffs: Puff[] = [];
    let dustClock = 0;
    const eventIndex = tracks.map(() => 0);
    let last = performance.now();
    let raf = 0;
    let theme = syncNeonTheme();

    const stopFit = fitCanvas(canvas, wrap, (w, h, d) => {
      width = w;
      height = h;
      dpr = d;
    });

    const say = (text: string, urgent = false) => {
      if (!urgent && clock - saidAt < COMMENT_GAP) return false;
      saidAt = clock;
      commentId += 1;
      setComment({ id: commentId, text });
      return true;
    };
    const sayAbout = (kind: "lead" | "trip" | "boost", i: number) =>
      say(pick(LINES[kind]).replace("{n}", racers[i].name));

    /* ── 배치 ── */
    const top = 30;
    const laneH = () => Math.min(108, (height - top) / count);
    const laneY = (i: number) => top + (height - top - laneH() * count) / 2 + laneH() * (i + 1) - 4; // 발이 닿는 높이
    const spriteH = () => Math.min(76, laneH() * 0.86);
    const rightEdge = () => width - 46;
    const toX = (x: number) => rightEdge() + (x - camera) * scale;
    const spriteSize = (i: number, box: number) => {
      const s = sprites[i];
      if (!s.sw) return { w: 0, h: 0 };
      const k = Math.min((box * 1.25) / s.sw, box / s.sh);
      return { w: s.sw * k, h: s.sh * k };
    };

    const puff = (x: number, y: number, n: number, power: number, color = "#cbd5e1") => {
      for (let k = 0; k < n && puffs.length < 160; k++) {
        const max = rand(0.3, 0.65);
        puffs.push({ x, y, vx: rand(-1, 0.3) * power, vy: rand(-1, 0.1) * power, r: rand(3, 7), life: max, max, color });
      }
    };

    const activeEvent = (i: number) => {
      const done = eventIndex[i];
      if (done === 0) return null;
      const event = tracks[i].events[done - 1];
      const age = time - event.time;
      return age < (event.type === "trip" ? TRIP_SEC : BOOST_SEC) ? { type: event.type, age } : null;
    };

    /** 1, 2위의 실제 간격을 크게 늘려 찍은 흑백 사진 */
    const takePhoto = () => {
      const w = 280;
      const h = 176;
      const c = document.createElement("canvas");
      c.width = w * 2;
      c.height = h * 2;
      const p = c.getContext("2d");
      if (!p) return null;
      p.scale(2, 2);
      p.fillStyle = "#e5e7eb";
      p.fillRect(0, 0, w, h);
      p.fillStyle = "#9ca3af";
      for (const y of [84, 170]) p.fillRect(0, y, w, 2);
      const line = 214;
      const gap = 5.5 * margin * 90; // 1m 를 90px 로
      const pair = winner < second ? [winner, second] : [second, winner];
      pair.forEach((i, row) => {
        const s = sprites[i];
        const size = spriteSize(i, 72);
        const nose = line + (i === winner ? 0 : -gap);
        if (s.sw) p.drawImage(s.image, s.sx, s.sy, s.sw, s.sh, nose - size.w, 84 + row * 86 - size.h, size.w, size.h);
      });
      // 색을 빼서 판정 사진처럼 보이게 한다
      p.globalCompositeOperation = "color";
      p.fillStyle = "#808080";
      p.fillRect(0, 0, w, h);
      p.globalCompositeOperation = "source-over";
      p.fillStyle = "#dc2626";
      p.fillRect(line, 0, 2, h);
      return c;
    };

    const crowned = () => {
      flash = 0.8;
      shake = 8;
      vibrate([40, 50, 40, 50, 120]);
      say(isPhoto ? `판정 결과, 1위 ${racers[winner].name}!` : `${racers[winner].name}, 1위로 골인!`, true);
    };

    /* ── 진행 ── */
    const update = (dt: number) => {
      clock += dt;
      flash = Math.max(0, flash - dt * 2.2);
      shake = shake < 0.2 ? 0 : shake * Math.pow(0.004, dt);

      if (countdown > 0) {
        const before = Math.ceil(countdown);
        countdown -= dt;
        if (Math.ceil(countdown) !== before) vibrate(countdown > 0 ? 12 : 40);
        if (countdown <= 0) {
          say("일제히 출발합니다!", true);
          for (let i = 0; i < count; i++) puff(toX(0) - 40, laneY(i), 7, 90);
        }
        return;
      }

      if (photoAge >= 0 && photoAge < PHOTO_TOTAL) {
        const before = photoAge;
        photoAge += dt;
        if (before < PHOTO_JUDGE && photoAge >= PHOTO_JUDGE) crowned();
        return; // 판정하는 동안 레이스는 멈춘다
      }

      const xs = tracks.map((t) => positionAt(t, time));
      const ahead = [...xs].sort((a, b) => b - a);
      const tense = !won && ahead[0] > COURSE - SLOW_RANGE && ahead[0] - ahead[1] < 1.6;
      const step = dt * (tense ? 0.35 : won || ahead[0] < COURSE - SLOW_RANGE ? speedRef.current : 1);
      time += step;
      if (tense && !saidClose) {
        saidClose = say(pick(LINES.close), true);
      }

      if (!won && time >= tracks[winner].finish) {
        won = true;
        time = tracks[winner].finish; // 코끝이 선에 닿은 순간에 멈춘다
        if (isPhoto) {
          photo = takePhoto();
          photoAge = 0;
          flash = 1;
          vibrate(30);
          say("동시에 들어왔습니다! 사진 판정입니다!", true);
          return;
        }
        crowned();
      }

      // 넘어짐과 터보
      tracks.forEach((track, i) => {
        const event = track.events[eventIndex[i]];
        if (!event || time < event.time) return;
        eventIndex[i] += 1;
        const x = toX(xs[i]);
        if (event.type === "trip") {
          puff(x - 10, laneY(i), 12, 120);
          vibrate(20);
        } else puff(x - spriteH(), laneY(i) - spriteH() * 0.4, 10, 130, "#fb923c");
        sayAbout(event.type, i);
      });

      if (!won) {
        let best = leader < 0 ? 0 : leader;
        xs.forEach((x, i) => {
          if (x > xs[best] + (best === leader ? LEAD_MARGIN : 0)) best = i;
        });
        if (time < 1.5) leader = best;
        else if (best !== leader && sayAbout("lead", best)) leader = best;
        if (!saidSpurt && ahead[0] > SPURT_AT) saidSpurt = say("마지막 스퍼트! 결승선이 보입니다!");
      }

      // 들어온 선수
      while (finished < count && time >= tracks[order[finished]].finish) {
        const i = order[finished];
        finished += 1;
        for (const color of ["#facc15", "#60a5fa", "#f472b6"]) puff(toX(COURSE), laneY(i) - spriteH() / 2, 5, 150, color);
        if (finished > 1) vibrate(15);
        if (finished === count - 1 && count > 2) say("꼴찌만은 피하고 싶습니다!");
        else if (finished === count) say(`${racers[i].name}, 끝까지 완주했습니다!`, true);
      }
      if (finished === count) {
        ended += dt;
        if (!reported && ended > HOLD_AFTER) {
          reported = true;
          onFinishRef.current();
        }
      }

      // 발밑 먼지
      dustClock += step;
      if (dustClock > 0.09) {
        dustClock = 0;
        tracks.forEach((track, i) => {
          if (time > track.finish + 0.8) return;
          const event = activeEvent(i);
          const x = toX(xs[i]) - spriteSize(i, spriteH()).w;
          if (event?.type === "boost") puff(x, laneY(i) - spriteH() * 0.35, 3, 100, pick(["#fb923c", "#facc15", "#ef4444"]));
          else if (event?.type !== "trip" && Math.random() < 0.5) puff(x + 8, laneY(i), 1, 45);
        });
      }
    };

    const follow = (dt: number) => {
      const xs = tracks.map((t) => Math.min(positionAt(t, time), COURSE + 2));
      const front = Math.max(...xs);
      const back = Math.min(...xs);
      // 꼴찌까지 한 화면에 들어오게 간격을 조절한다. 왼쪽에는 이름과 몸이 들어갈 자리를 남긴다
      const room = rightEdge() - 62 - spriteH() * 1.25;
      const want = clamp(room / Math.max(1, front - back), 8, 34);
      const ease = 1 - Math.exp(-dt * 3);
      scale += (want - scale) * ease;
      camera += (front - camera) * (1 - Math.exp(-dt * 9));
      for (const p of puffs) {
        p.life -= dt;
        p.x += (p.vx - 60) * dt;
        p.y += p.vy * dt;
      }
      puffs = puffs.filter((p) => p.life > 0);
    };

    /* ── 그리기 ── */
    const text = (value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", outline = theme.outline) => {
      ctx.font = `800 ${size}px ${FONT}`;
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = Math.max(3.5, size * 0.16);
      ctx.strokeStyle = outline;
      ctx.strokeText(value, x, y);
      ctx.fillStyle = color;
      ctx.fillText(value, x, y);
    };

    const drawTrack = () => {
      const first = laneY(0) - laneH() + 4;
      const bottom = laneY(count - 1) + 4;
      ctx.strokeStyle = theme.ink;
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= count; i++) {
        ctx.moveTo(0, first + laneH() * i);
        ctx.lineTo(width, first + laneH() * i);
      }
      ctx.stroke();
      // 5m 마다 바닥 눈금, 10m 마다 거리
      const from = camera - rightEdge() / scale;
      for (let m = Math.max(0, Math.ceil(from / 5) * 5); toX(m) < width && m < COURSE; m += 5) {
        ctx.globalAlpha = m % 10 === 0 ? 0.2 : 0.09;
        ctx.fillStyle = theme.ink;
        ctx.fillRect(toX(m) - 1, first, 2, bottom - first);
        ctx.globalAlpha = 0.6;
        if (m % 10 === 0 && toX(m) > 14) text(m === 0 ? "출발" : `${m}m`, toX(m), first - 9, 11, theme.ink);
      }
      // 빠르게 스쳐 가는 선으로 속도감을 준다
      if (countdown <= 0 && !won) {
        ctx.globalAlpha = 0.16;
        ctx.fillStyle = theme.ink;
        for (let k = 0; k < 14; k++) {
          const long = 30 + ((k * 37) % 50);
          const x = width + long - ((time * (420 + ((k * 53) % 260)) + k * 173) % (width + long * 2));
          ctx.fillRect(x, first + ((k * 0.618) % 1) * (bottom - first), long, 2);
        }
      }
      ctx.globalAlpha = 1;
      // 결승선
      const x = toX(COURSE);
      if (x < width + 40) {
        const cell = 7;
        for (let y = first, row = 0; y < bottom; y += cell, row++) {
          for (let col = 0; col < 3; col++) {
            ctx.fillStyle = (row + col) % 2 === 0 ? "#ffffff" : INK;
            ctx.fillRect(x + col * cell, y, cell, Math.min(cell, bottom - y));
          }
        }
        text("결승", Math.min(x + 10, width - 18), first - 10, 13, "#ef4444");
      }
    };

    const drawRacer = (i: number, isLeader: boolean) => {
      const track = tracks[i];
      const s = sprites[i];
      const x = toX(positionAt(track, time));
      const ground = laneY(i);
      const { w, h } = spriteSize(i, spriteH());
      const event = activeEvent(i);
      const running = countdown <= 0 && time < track.finish + 1.1;
      const beat = running ? time * 11 + i * 1.7 : 0;
      const hop = running ? Math.abs(Math.sin(beat)) * h * 0.13 : 0;
      const squash = running ? Math.cos(beat * 2) * 0.05 : countdown > 0 ? Math.sin(clock * 14 + i) * 0.025 : 0;
      let angle = running ? Math.sin(beat) * 0.05 : 0;
      let lift = hop;

      if (event?.type === "trip") {
        // 앞으로 한 바퀴 반 구른 뒤 벌떡 일어난다
        const t = event.age / TRIP_SEC;
        const roll = Math.min(1, t / 0.5);
        angle = t < 0.82 ? roll * (Math.PI * 2 + 1.35) : 1.35 * (1 - (t - 0.82) / 0.18);
        lift = Math.sin(roll * Math.PI) * h * 0.4;
      } else if (event?.type === "boost") angle = -0.12;

      // 그림자
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = "#000000";
      ctx.beginPath();
      ctx.ellipse(x - w / 2, ground + 1, w * 0.42, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      if (event?.type === "boost") {
        ctx.strokeStyle = "#fb923c";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const y = ground - h * (0.25 + k * 0.25);
          const len = 16 + 10 * Math.sin(clock * 40 + k * 2);
          ctx.moveTo(x - w - 5, y);
          ctx.lineTo(x - w - 5 - len, y);
        }
        ctx.stroke();
      }

      if (s.sw) {
        ctx.save();
        ctx.translate(x - w / 2, ground - h / 2 - lift);
        ctx.rotate(angle);
        ctx.scale(1 + squash, 1 - squash);
        ctx.drawImage(s.image, s.sx, s.sy, s.sw, s.sh, -w / 2, -h / 2, w, h);
        ctx.restore();
      }

      if (event?.type === "trip" && event.age > TRIP_SEC * 0.45) {
        for (let k = 0; k < 3; k++) {
          const a = clock * 7 + (k * Math.PI * 2) / 3;
          text("★", x - w / 2 + Math.cos(a) * w * 0.4, ground - h - 2 + Math.sin(a) * 4, 11, "#facc15", "center", INK);
        }
      }

      // 이름은 몸 뒤에 붙인다. 화면 밖으로 나가지 않게 막는다
      const size = laneH() < 40 ? 11 : 12;
      ctx.font = `800 ${size}px ${FONT}`;
      const nameW = ctx.measureText(racers[i].name).width;
      const boosted = event?.type === "boost" ? 30 : 0;
      text(racers[i].name, Math.max(nameW + 6, x - w - 6 - boosted), ground - h * 0.45, size, theme.ink, "right");

      const rank = order.indexOf(i);
      if (rank < finished && (rank > 0 || photoAge < 0 || photoAge >= PHOTO_JUDGE)) {
        const bx = Math.min(width - 14, x + 14);
        ctx.fillStyle = MEDALS[rank] ?? "#ffffff";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(bx, ground - h * 0.5, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.font = `800 13px ${FONT}`;
        ctx.textAlign = "center";
        ctx.fillStyle = INK;
        ctx.fillText(String(rank + 1), bx, ground - h * 0.5 + 0.5);
      } else if (isLeader && !won && countdown <= 0 && !event) {
        // 선두 왕관
        const cx = x - w / 2;
        const cy = ground - h - lift - 1;
        ctx.beginPath();
        [[-9, 0], [-10, -9], [-4, -4], [0, -11], [4, -4], [10, -9], [9, 0]].forEach(([px, py], k) =>
          k === 0 ? ctx.moveTo(cx + px, cy + py) : ctx.lineTo(cx + px, cy + py)
        );
        ctx.closePath();
        ctx.lineJoin = "round";
        ctx.lineWidth = 2;
        ctx.strokeStyle = INK;
        ctx.fillStyle = "#facc15";
        ctx.fill();
        ctx.stroke();
      }
    };

    const drawPhoto = () => {
      if (!photo || photoAge < 0 || photoAge >= PHOTO_TOTAL) return;
      const judged = photoAge >= PHOTO_JUDGE;
      const enter = Math.min(1, photoAge / 0.18);
      const leave = Math.min(1, (PHOTO_TOTAL - photoAge) / 0.2);
      const k = Math.min(1, (width - 40) / 300) * (1.5 - enter * 0.5);
      ctx.globalAlpha = Math.min(enter, leave) * 0.55;
      ctx.fillStyle = "#000000";
      ctx.fillRect(-20, -20, width + 40, height + 40);
      ctx.save();
      ctx.globalAlpha = Math.min(enter, leave);
      ctx.translate(width / 2, height / 2);
      ctx.rotate(-0.05);
      ctx.scale(k, k);
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.rect(-150, -116, 300, 246);
      ctx.fill();
      ctx.stroke();
      ctx.drawImage(photo, -140, -106, 280, 176);
      if (!judged) {
        // 판독선이 사진을 훑는다
        ctx.fillStyle = "rgba(59,130,246,0.35)";
        ctx.fillRect(-140 + ((photoAge * 1.6) % 1) * 262, -106, 18, 176);
        text(`사진 판정 중${".".repeat(1 + (Math.floor(photoAge * 4) % 3))}`, 0, 100, 20, INK, "center", "#ffffff");
      } else {
        const pop = 1 + Math.max(0, 0.6 - (photoAge - PHOTO_JUDGE) * 4);
        ctx.save();
        ctx.translate(0, 92);
        ctx.scale(pop, pop);
        text(`1위 ${racers[winner].name}`, 0, 0, 24, "#dc2626", "center", "#ffffff");
        ctx.restore();
        text(`${margin < 0.01 ? "0.01초도 안 되는" : `${margin.toFixed(2)}초`} 차이`, 0, 116, 13, INK, "center", "#ffffff");
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height); // 투명 — 사이트 배경이 그대로 비친다
      ctx.translate(rand(-shake, shake), rand(-shake, shake));
      drawTrack();

      const xs = tracks.map((t) => positionAt(t, time));
      const front = leader >= 0 ? leader : xs.indexOf(Math.max(...xs));
      for (const p of puffs) {
        ctx.globalAlpha = (p.life / p.max) * 0.8;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * (1.6 - (p.life / p.max) * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < count; i++) drawRacer(i, i === front);

      if (countdown > 0) {
        const n = Math.ceil(countdown);
        const t = n - countdown; // 0→1
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.scale(1.7 - t * 0.7, 1.7 - t * 0.7);
        ctx.globalAlpha = Math.min(1, (1 - t) * 2.5);
        text(String(n), 0, 0, 110, "#facc15", "center", INK);
        ctx.restore();
      } else if (time < 0.8) {
        ctx.globalAlpha = Math.min(1, (0.8 - time) * 4);
        text("땅!", width / 2, height / 2, 90, "#ef4444", "center", "#ffffff");
        ctx.globalAlpha = 1;
      }
      drawPhoto();
      if (flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${flash})`;
        ctx.fillRect(-20, -20, width + 40, height + 40);
      }
    };

    const frame = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      theme = syncNeonTheme();
      if (width > 0) {
        update(dt);
        follow(dt);
        draw();
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      stopFit();
    };
  }, [racers, script]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-14 shrink-0 items-center gap-2 px-4">
        <span className="shrink-0 rounded-md bg-red-600 px-1.5 py-0.5 text-xs font-extrabold text-white">중계</span>
        <p key={comment.id} aria-live="polite" className="min-w-0 animate-comment truncate text-base font-bold text-strong">
          {comment.text}
        </p>
      </div>
      <div ref={wrapRef} className="relative min-h-0 flex-1">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      </div>
    </div>
  );
}
