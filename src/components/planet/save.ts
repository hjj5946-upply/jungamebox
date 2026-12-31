import { COMET, COMET_MAX, GAUGE_MAX, HOLE, LIMIT, ORBIT, SUN, type PlanetSnapshot } from "./engine";

/** 쏠 때마다 남겨 껐다 켜도 이어진다 */
export const PLANET_KEY = "jgb-planet-run";
/** found 는 지금까지 만들어 본 가장 큰 천체 */
export type PlanetSave = { run: PlanetSnapshot | null; best: number; found: number };

const whole = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.floor(value))) : min;
const place = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : NaN);

const readRun = (run: PlanetSnapshot | null | undefined): PlanetSnapshot | null => {
  if (!run || !Array.isArray(run.stars)) return null;
  return {
    stars: run.stars.slice(0, 200).map(({ tier, x, y, angle }) => ({
      tier: whole(tier, COMET, SUN), x: place(x), y: place(y), angle: place(angle) || 0,
    })).filter(({ x, y }) => Math.hypot(x, y) < ORBIT + LIMIT),
    score: whole(run.score, 0, 1e12), current: whole(run.current, COMET, SUN), next: whole(run.next, 0, SUN),
    gauge: whole(run.gauge, 0, GAUGE_MAX - 1), comets: whole(run.comets, 0, COMET_MAX), shots: whole(run.shots, 0, 1e9),
    holes: whole(run.holes, 0, 1e6), top: whole(run.top, 0, HOLE), showerIn: whole(run.showerIn, 1, 28),
  };
};

export function readPlanet(): PlanetSave {
  try {
    const saved = JSON.parse(localStorage.getItem(PLANET_KEY) ?? "null") as PlanetSave | null;
    return { run: readRun(saved?.run), best: whole(saved?.best, 0, 1e12), found: whole(saved?.found, 0, HOLE) };
  } catch {
    return { run: null, best: 0, found: 0 };
  }
}

/** 다른 탭에서 세운 기록을 낮추지 않게 저장된 값과 견준다 */
export function writePlanet(run: PlanetSnapshot | null, score: number, top: number) {
  const before = readPlanet();
  const save = { run, best: Math.max(before.best, score), found: Math.max(before.found, top) };
  try {
    localStorage.setItem(PLANET_KEY, JSON.stringify(save));
  } catch {
    // 저장할 수 없는 환경에서도 게임은 계속한다
  }
  return save;
}
