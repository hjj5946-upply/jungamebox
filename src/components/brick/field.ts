/** 구역과 진형. 10라운드마다 구역이 바뀌고, 벽돌은 진형을 이루어 몇 줄에 걸쳐 내려온다 */

export type Zone = {
  name: string;
  hint: string;
  /** 구역마다 더 자주 나오는 것. 기본 확률에 더한다 */
  gate: number; bumper: number; chest: number; bomb: number; bolt: number; frost: number;
};

const PLAIN = { gate: 0, bumper: 0, chest: 0, bomb: 0, bolt: 0, frost: 0 };
export const ZONES: readonly Zone[] = [
  { ...PLAIN, name: "쌍둥이 숲", hint: "공을 늘려 주는 ×2 문이 자주 나와요", gate: 0.2 },
  { ...PLAIN, name: "용암 동굴", hint: "폭탄 벽돌이 잔뜩 나와요", bomb: 0.16 },
  { ...PLAIN, name: "번개 구름", hint: "번개 벽돌이 잔뜩 나와요", bolt: 0.14 },
  { ...PLAIN, name: "얼음 호수", hint: "꽁꽁 언 벽돌은 더 아파해요", frost: 0.35 },
  { ...PLAIN, name: "장난감 나라", hint: "범퍼와 보물 상자가 자주 나와요", bumper: 0.2, chest: 0.05 },
];

/**
 * 진형. # 벽돌, C 보물 상자, G ×2 문, B 범퍼, . 빈칸.
 * 첫 줄이 먼저 내려오므로 화면에서는 아래에 놓인다.
 */
const FORMATIONS: readonly (readonly string[])[] = [
  ["...#...", "..#.#..", ".#...#.", "#.....#"],
  ["#..#..#", "#..#..#", "#..#..#"],
  ["#.#.#.#", ".#.#.#.", "#.#.#.#"],
  [".##.##.", ".#.C.#.", ".#####."],
  ["##...##", "#..G..#", "##...##"],
  ["##.....", ".##....", "..##...", "...##.."],
  ["..#.#..", ".#.B.#.", "..###.."],
  ["#..B..#", ".##.##.", "B.....B"],
  ["...#...", "..###..", "...#..."],
  ["##...##", "##...##", "...G..."],
  ["#####..", ".......", "..#####"],
  [".#...#.", "..#.#..", "...#...", "..#.#..", ".#...#."],
  ["#.....#", "##...##", "###.###"],
];

export const COLUMNS = 7;

/** 다음 진형을 고른다. 직전 것은 피하고 절반은 좌우를 뒤집는다. 셋 중 하나는 정해진 모양 없이 흩어진다 */
export function pickFormation(before: number): { form: number; rows: string[] } {
  if (Math.random() < 0.33 && before >= 0) {
    const rows = Array.from({ length: 2 }, () => {
      const count = 2 + Math.floor(Math.random() * 3);
      const cells = Array.from({ length: COLUMNS }, (_, i) => ({ key: Math.random(), mark: i < count ? "#" : "." }));
      return cells.sort((a, b) => a.key - b.key).map(({ mark }) => mark).join("");
    });
    return { form: -1, rows };
  }
  let form = before;
  while (form === before) form = Math.floor(Math.random() * FORMATIONS.length);
  const flip = Math.random() < 0.5;
  return { form, rows: FORMATIONS[form].map((row) => (flip ? [...row].reverse().join("") : row)) };
}

export const isRow = (row: unknown): row is string => typeof row === "string" && /^[#CGB.]{7}$/.test(row);

/** 몇 라운드마다 한 번, 위쪽 네 줄에서 여섯 줄이 거의 가득 찬다. 숫자는 그 벽돌이 나올 확률 */
export const SURGES = [
  { name: "벽돌 홍수!", hint: "약한 벽돌이 가득 쏟아져요", bomb: 0.06, bolt: 0.04, chest: 0, pouch: 0.06, prism: 0.02 },
  { name: "폭탄 창고!", hint: "하나만 터뜨리면 와르르", bomb: 0.32, bolt: 0, chest: 0, pouch: 0.03, prism: 0 },
  { name: "번개 발전소!", hint: "번개가 번개를 불러요", bomb: 0, bolt: 0.26, chest: 0, pouch: 0.03, prism: 0.02 },
  { name: "보물 창고!", hint: "상자와 공 주머니를 노려요", bomb: 0.04, bolt: 0.04, chest: 0.06, pouch: 0.14, prism: 0.04 },
] as const;
export const SURGE_ROWS = 4;
