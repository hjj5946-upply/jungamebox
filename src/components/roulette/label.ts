/**
 * 돌려돌림판 칸 안에 이름을 맞춰 넣는 계산.
 *
 * 기본 크기로 들어가면 그대로 쓰고, 넘칠 때만 줄이거나 줄을 나눈다.
 * 글꼴이 늦게 불러와져도 크기가 흔들리지 않도록 실제로 재지 않고 글자 종류별 폭으로 어림한다.
 */

export const LABEL_SIZE = 14;
const ONE_LINE_MIN = 10; // 한 줄로는 여기까지만 줄이고, 더 길면 줄을 나눈다
const WRAP_MIN = 8;
const MAX_LINES = 3;
const LINE_HEIGHT = 1.15;
const SIDE_GAP = 1; // 칸 양옆에 남기는 여백

export type LabelLayout = {
  size: number;
  /** offset: 이름 중심에서 아래로 떨어진 거리 */
  lines: { text: string; offset: number }[];
};

/** 이모지처럼 여러 코드로 된 글자가 쪼개지지 않게 나눈다. */
function splitChars(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return Array.from(new Intl.Segmenter("ko").segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

/** 굵은 글씨 기준 글자 폭(글자 크기의 배수) */
function charWidth(char: string): number {
  if (char === " ") return 0.3;
  if (/^[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/.test(char)) return 0.9;
  if (/^[MWmw@%]$/.test(char)) return 1.05;
  if (/^[A-Z&#]$/.test(char)) return 0.74;
  if (/^[iljtfrI.,:;'!|()[\]]$/.test(char)) return 0.42;
  if (/^[\x21-\x7e]$/.test(char)) return 0.64;
  return 1.3; // 이모지 등
}

const widthOf = (chars: string[]) => chars.reduce((sum, c) => sum + charWidth(c), 0);

/** 폭 제한(글자 크기의 배수)에 맞춰 줄을 채운다. 가능하면 띄어쓰기에서 나눈다. 못 담은 글자는 rest 로 돌려준다. */
function fillLines(chars: string[], limits: number[]) {
  const lines: string[][] = [];
  let rest = chars;
  for (const limit of limits) {
    while (rest[0] === " ") rest = rest.slice(1);
    if (rest.length === 0) break;

    let fit = 0;
    let width = 0;
    while (fit < rest.length && width + charWidth(rest[fit]) <= limit) {
      width += charWidth(rest[fit]);
      fit++;
    }
    if (fit < rest.length && rest[fit] !== " ") {
      const space = rest.lastIndexOf(" ", fit - 1);
      if (space > 0) fit = space;
    }
    lines.push(rest.slice(0, fit));
    rest = rest.slice(fit);
  }
  return { lines, rest };
}

/**
 * @param count 칸 개수
 * @param radius 색칸 반지름
 * @param center 이름 중심이 놓이는 반지름
 */
export function layoutLabel(
  label: string,
  count: number,
  radius: number,
  center: number
): LabelLayout {
  const chars = splitChars(label);
  const halfAngle = Math.PI / count;

  // 가운데 쪽 모서리는 칸 옆선에, 바깥쪽 모서리는 원에 걸리지 않아야 한다
  const limitsFor = (size: number, lineCount: number) =>
    Array.from({ length: lineCount }, (_, i) => {
      const r = center - offsetOf(i, lineCount, size);
      const side = (r - size / 2) * Math.tan(halfAngle);
      const arc = Math.sqrt(Math.max(0, radius ** 2 - (r + size / 2) ** 2));
      return (2 * (Math.min(side, arc) - SIDE_GAP)) / size;
    });

  const build = (size: number, lines: string[][]): LabelLayout => ({
    size,
    lines: lines.map((line, i) => ({
      text: line.join("").trim(),
      offset: offsetOf(i, lines.length, size),
    })),
  });

  for (let size = LABEL_SIZE; size >= ONE_LINE_MIN; size--) {
    if (widthOf(chars) <= limitsFor(size, 1)[0]) return build(size, [chars]);
  }

  // 단어가 잘려 마지막 줄에 한 글자만 남는 배치는 더 작은 크기로도 안 될 때만 쓴다
  let withOrphan: LabelLayout | null = null;
  for (let size = LABEL_SIZE; size >= WRAP_MIN; size--) {
    for (let lineCount = 2; lineCount <= MAX_LINES; lineCount++) {
      const { lines, rest } = fillLines(chars, limitsFor(size, lineCount));
      if (rest.length > 0 || lines.length !== lineCount) continue;
      if (lines[lineCount - 1].length > 1 || chars[chars.length - 2] === " ") {
        return build(size, lines);
      }
      withOrphan ??= build(size, lines);
    }
  }
  if (withOrphan) return withOrphan;

  // 그래도 넘치면 끝을 줄인다. 전체 이름은 아래 목록과 결과에 나온다.
  const { lines, rest } = fillLines(chars, limitsFor(WRAP_MIN, MAX_LINES));
  if (rest.length > 0) lines[lines.length - 1].splice(-1, 1, "…");
  return build(WRAP_MIN, lines);
}

function offsetOf(line: number, lineCount: number, size: number) {
  return (line - (lineCount - 1) / 2) * size * LINE_HEIGHT;
}
