import type { Difficulty } from "../../data/phrases";

/** 생방송 뉴스의 시청률 규칙. 화면은 모른다. */

/** 소리 내어 읽는 글자 수(띄어쓰기와 문장 부호는 뺀다) */
export const countLetters = (text: string) => text.replace(/[^0-9a-zA-Z가-힣]/g, "").length;

// 사람이 또박또박 읽을 수 없는 속도. 읽지 않고 누른 것으로 본다
const TOO_FAST = 13;

export type Rating = { percent: number; title: string; comments: string[]; counted: boolean };

/** 초당 글자 수로 시청률을 매긴다. 문장 길이가 달라도 공평하다. */
export function rate(letters: number, seconds: number): Rating {
  const speed = letters / Math.max(0.01, seconds);
  if (speed > TOO_FAST) {
    return { percent: 0.1, title: "아무도 못 들었습니다", counted: false, comments: ["방금 뭐라고 했어요?", "입만 뻥끗한 것 같은데", "다시 읽어 주세요"] };
  }
  const percent = Math.round(Math.min(68, Math.max(1.2, (speed - 1.2) * 8.6)) * 10) / 10;
  if (percent >= 52) return { percent, title: "국민 앵커 탄생!", counted: true, comments: ["발음에 꿀 발랐다", "자막보다 빠르네", "9시 뉴스로 보내라!"] };
  if (percent >= 38) return { percent, title: "메인 뉴스 앵커", counted: true, comments: ["귀에 쏙쏙 들어와요", "목소리 좋다", "채널 고정!"] };
  if (percent >= 24) return { percent, title: "믿고 보는 리포터", counted: true, comments: ["오 제법인데?", "안정적이다", "조금만 더 빨리!"] };
  if (percent >= 12) return { percent, title: "수습 아나운서", counted: true, comments: ["긴장했나 봐요", "응원합니다", "물 한 잔 마시고 가요"] };
  return { percent, title: "새벽 4시 뉴스", counted: true, comments: ["잠이 솔솔 온다", "화면 멈춘 줄 알았어요", "우리 할머니가 좋아하세요"] };
}

const KEY = "jgb-reading-best";
export type Bests = Partial<Record<Difficulty, number>>;

export function readBests(): Bests {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown> | null;
    const bests: Bests = {};
    for (const d of ["easy", "normal", "hard"] as const) {
      const v = saved?.[d];
      if (typeof v === "number") bests[d] = v;
    }
    return bests;
  } catch {
    return {};
  }
}

export function saveBests(bests: Bests) {
  try {
    localStorage.setItem(KEY, JSON.stringify(bests));
  } catch {
    // 저장소를 못 쓰는 환경에서는 이번 방문 동안만 유지된다
  }
}
