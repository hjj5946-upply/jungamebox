import { shuffle } from "../../lib/shuffle";

/**
 * 레이스 각본. 화면을 전혀 모른다.
 *
 * 이름 없는 레이스를 여러 판 미리 돌려 막판이 치열한 판을 하나 고르고, 참가자를 무작위로 배정한다.
 * 판을 고른 뒤에 자리를 섞으므로 누구나 모든 순위에 오를 확률이 똑같다.
 */

export const COURSE = 100; // 결승선까지의 거리(m)
export const FPS = 60;
export const TRIP_SEC = 1.1;
export const BOOST_SEC = 1.3;
export const SPURT_AT = 78; // 여기부터 막판 스퍼트

const BASE_SPEED = 5.2;
const CANDIDATES = 40;
const SHORTLIST = 8; // 점수가 높은 판 중에서 다시 무작위로 고른다. 늘 같은 줄거리가 되지 않게 한다
const LEAD_MARGIN = 0.25; // 이만큼 앞서야 선두가 바뀐 것으로 본다
const TAIL_SEC = 1.6; // 마지막 주자가 들어온 뒤 더 기록하는 시간

export type RaceEvent = { time: number; type: "trip" | "boost" };
/** 한 명의 기록. path[k] 는 k / FPS 초에 코끝이 있는 위치 */
export type Track = { path: Float32Array; events: RaceEvent[]; finish: number };
export type RaceScript = {
  /** 참가자 순서와 같다 */
  tracks: Track[];
  /** 순위대로 놓은 참가자 번호 */
  order: number[];
  duration: number;
};

type Runner = {
  x: number;
  mood: number;
  target: number;
  nextMood: number;
  trip: number;
  boost: number;
  plan: { at: number; type: RaceEvent["type"] }[];
  path: number[];
  events: RaceEvent[];
  finish: number;
};

const rand = (min: number, max: number) => min + Math.random() * (max - min);
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function simulate(count: number) {
  const runners: Runner[] = Array.from({ length: count }, () => ({
    x: 0, mood: rand(0.8, 1.2), target: rand(0.8, 1.25), nextMood: rand(0.8, 2),
    trip: 0, boost: 0, plan: [], path: [], events: [], finish: 0,
  }));

  // 넘어짐과 터보가 일어날 자리
  const plan = (type: RaceEvent["type"], total: number, from: number, to: number) => {
    for (let i = 0; i < total; i++) {
      runners[Math.floor(Math.random() * count)].plan.push({ at: rand(from, to), type });
    }
  };
  plan("trip", 1 + Math.round(count / 4 + Math.random()), 14, 90);
  plan("boost", 2 + Math.round(count / 3 + Math.random()), 10, 88);
  for (const r of runners) r.plan.sort((a, b) => a.at - b.at);

  const dt = 1 / FPS;
  let step = 0;
  let endStep = Infinity;
  let leader = -1;
  let changes = 0;
  let lateChanges = 0;
  let maxSpread = 0;

  while (step < endStep && step < FPS * 60) {
    const time = step * dt;
    const mean = runners.reduce((sum, r) => sum + Math.min(r.x, COURSE), 0) / count;
    for (const r of runners) {
      r.path.push(r.x);
      if (r.finish > 0) {
        // 결승선을 지나면 천천히 멈춘다
        r.x += Math.max(0, 5.5 - (time - r.finish) * 4.5) * dt;
        continue;
      }
      const spurt = r.x > SPURT_AT;
      r.nextMood -= dt;
      if (r.nextMood <= 0) {
        r.target = spurt ? rand(0.75, 1.4) : rand(0.76, 1.28);
        r.nextMood = spurt ? rand(0.5, 1.1) : rand(1, 2.4);
      }
      r.mood += (r.target - r.mood) * (1 - Math.exp(-dt * 3));

      if (r.plan.length > 0 && r.x > r.plan[0].at && r.trip <= 0 && r.boost <= 0) {
        const { type } = r.plan.shift()!;
        r.events.push({ time, type });
        if (type === "trip") r.trip = TRIP_SEC;
        else r.boost = BOOST_SEC;
      }

      let speed = BASE_SPEED * r.mood * (spurt ? 1.2 : 1) * clamp(1 - (r.x - mean) * 0.03, 0.8, 1.3);
      speed *= Math.min(1, 0.3 + time * 1.4); // 출발은 서서히
      if (r.boost > 0) {
        r.boost -= dt;
        speed *= 1.7;
      }
      if (r.trip > 0) {
        r.trip -= dt;
        speed *= Math.max(0, (r.trip / TRIP_SEC) * 2 - 1.1); // 앞으로 구르다가 멈춘다
        if (r.trip <= 0) {
          r.mood = r.target = 1.3; // 벌떡 일어나 쫓아간다
          r.nextMood = 1.6;
        }
      }
      const before = r.x;
      r.x += speed * dt;
      if (r.x >= COURSE) r.finish = time + ((COURSE - before) / (r.x - before)) * dt;
    }

    const racing = runners.every((r) => r.finish === 0);
    if (racing) {
      let best = 0;
      let back = Infinity;
      runners.forEach((r, i) => {
        if (r.x > runners[best].x) best = i;
        back = Math.min(back, r.x);
      });
      maxSpread = Math.max(maxSpread, runners[best].x - back);
      if (leader < 0) leader = best;
      else if (best !== leader && runners[best].x > runners[leader].x + LEAD_MARGIN) {
        leader = best;
        changes += 1;
        if (runners[best].x > SPURT_AT) lateChanges += 1;
      }
    }
    if (endStep === Infinity && runners.every((r) => r.finish > 0)) endStep = step + TAIL_SEC * FPS;
    step += 1;
  }

  const times = runners.map((r) => r.finish).sort((a, b) => a - b);
  const margin = times[1] - times[0];
  const score = lateChanges * 2 + changes * 0.4 - margin * 6 - Math.max(0, maxSpread - 13) * 2;
  return { runners, score, duration: step * dt };
}

export function createRace(count: number): RaceScript {
  const races = Array.from({ length: CANDIDATES }, () => simulate(count)).sort((a, b) => b.score - a.score);
  const chosen = races[Math.floor(Math.random() * SHORTLIST)];
  const tracks = shuffle(chosen.runners).map(({ path, events, finish }) => ({
    path: Float32Array.from(path), events, finish,
  }));
  const order = tracks.map((_, i) => i).sort((a, b) => tracks[a].finish - tracks[b].finish);
  return { tracks, order, duration: chosen.duration };
}

/** time 초에 있는 위치 */
export function positionAt(track: Track, time: number) {
  const k = clamp(time * FPS, 0, track.path.length - 1);
  const i = Math.floor(k);
  const next = Math.min(i + 1, track.path.length - 1);
  return track.path[i] + (track.path[next] - track.path[i]) * (k - i);
}
