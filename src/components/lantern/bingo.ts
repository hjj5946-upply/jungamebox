import { shuffle } from "../../lib/shuffle";

/** 빙고 판과 줄 계산. 화면은 모른다. */

export const SIZE = 5;
export const CELLS = SIZE * SIZE;
export const MAX_TEXT = 8;

const range = [0, 1, 2, 3, 4];
// 가로 5, 세로 5, 대각선 2
export const LINES: number[][] = [
  ...range.map((r) => range.map((c) => r * SIZE + c)),
  ...range.map((c) => range.map((r) => r * SIZE + c)),
  range.map((i) => i * (SIZE + 1)),
  range.map((i) => (i + 1) * (SIZE - 1)),
];

export const numberBoard = () => shuffle(Array.from({ length: CELLS }, (_, i) => String(i + 1)));

/** 완성된 줄의 번호(LINES 기준) */
export const finishedLines = (lit: boolean[]) =>
  LINES.flatMap((line, i) => (line.every((c) => lit[c]) ? [i] : []));

/** 하나만 더 켜면 줄이 완성되는 칸 */
export function reachCells(lit: boolean[]): Set<number> {
  const cells = new Set<number>();
  for (const line of LINES) {
    const off = line.filter((c) => !lit[c]);
    if (off.length === 1) cells.add(off[0]);
  }
  return cells;
}

// 천지인 자판은 "고"를 쓸 때 가운뎃점 모음(ㆍ, ᆞ, ᆢ)을 거친다. 쓰는 도중에 지우면 글자가 완성되지 않는다
export const cleanText = (value: string) => value.replace(/[^a-zA-Z0-9ㄱ-ㅎㅏ-ㅣ가-힣\s\u318d\u119e\u11a2]/g, "");
/** 완성되지 않고 남은 가운뎃점 모음을 뺀다 */
export const dropDots = (value: string) => value.replace(/[\u318d\u119e\u11a2]/g, "");

export const TOPICS: { name: string; words: string[] }[] = [
  {
    name: "음식",
    words: ["김치찌개", "된장찌개", "불고기", "비빔밥", "떡볶이", "김밥", "라면", "치킨", "피자", "햄버거", "짜장면", "짬뽕", "탕수육", "삼겹살", "갈비", "냉면", "칼국수", "순대", "돈까스", "초밥", "우동", "파스타", "샐러드", "만두", "족발", "보쌈", "제육볶음", "김치전", "잡채", "카레"],
  },
  {
    name: "동물",
    words: ["강아지", "고양이", "토끼", "햄스터", "사자", "호랑이", "코끼리", "기린", "하마", "코뿔소", "원숭이", "고릴라", "판다", "곰", "여우", "늑대", "사슴", "말", "소", "돼지", "양", "염소", "닭", "오리", "펭귄", "독수리", "부엉이", "거북이", "악어", "돌고래"],
  },
  {
    name: "나라",
    words: ["한국", "일본", "중국", "미국", "캐나다", "멕시코", "브라질", "페루", "칠레", "영국", "프랑스", "독일", "스페인", "이탈리아", "그리스", "스위스", "스웨덴", "노르웨이", "핀란드", "러시아", "터키", "이집트", "케냐", "인도", "태국", "베트남", "몽골", "호주", "뉴질랜드", "필리핀"],
  },
];

/** 빈칸만 주제 단어로 채운다. 이미 적은 단어와 겹치지 않는다. */
export function fillBlanks(texts: string[], words: string[]): string[] {
  const used = new Set(texts.map((t) => t.trim()));
  const rest = shuffle(words.filter((w) => !used.has(w)));
  return texts.map((t) => (t.trim() ? t : rest.pop() ?? t));
}
