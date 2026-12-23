import { shuffle } from "../../lib/shuffle";

/** 가로줄 하나. col 번 세로줄과 col+1 번 세로줄을 잇는다. y 는 0(위)~1(아래). */
export type Rung = { col: number; y: number };

/** 말이 지나는 꺾이는 점. rung 은 이 점에서 시작하는 가로줄 번호(세로 이동이면 null). */
export type PathPoint = { col: number; y: number; rung: number | null };

const ROWS = 15;

/**
 * 가로줄을 만든다. 이웃한 두 세로줄 묶음은 같은 행을 쓰지 않으므로
 * 한 점에서 양쪽으로 갈라지는 일이 없고, 모든 사람의 도착점이 서로 다르다.
 */
export function createRungs(count: number): Rung[] {
  const rows = Array.from({ length: ROWS }, (_, i) => i);
  const perGap = count === 2 ? 7 : 5;
  const rungs: Rung[] = [];
  let previous = new Set<number>();

  for (let col = 0; col < count - 1; col++) {
    const picked = shuffle(rows.filter((r) => !previous.has(r))).slice(0, perGap);
    previous = new Set(picked);
    for (const row of picked) {
      // 행마다 조금씩 어긋나게 해 바둑판처럼 보이지 않게 한다 (0.5행 미만이라 순서는 유지)
      const jitter = (Math.random() - 0.5) * 0.7;
      rungs.push({ col, y: (row + 1 + jitter) / (ROWS + 1) });
    }
  }
  return rungs.sort((a, b) => a.y - b.y);
}

export function tracePath(rungs: Rung[], start: number): { end: number; points: PathPoint[] } {
  let col = start;
  const points: PathPoint[] = [{ col, y: 0, rung: null }];
  rungs.forEach((rung, index) => {
    if (rung.col !== col && rung.col !== col - 1) return;
    points.push({ col, y: rung.y, rung: index });
    col = rung.col === col ? col + 1 : col - 1;
    points.push({ col, y: rung.y, rung: null });
  });
  points.push({ col, y: 1, rung: null });
  return { end: col, points };
}
