/** 반사신경 결투의 상대와 신호 규칙. 화면은 모른다. */

export type Rival = { name: string; emoji: string; ms: number; taunt: string; lose: string };

// 뒤로 갈수록 빠르다. 사람 평균이 250~300ms 라 다람쥐부터 어려워진다.
export const RIVALS: Rival[] = [
  { name: "거북이", emoji: "🐢", ms: 600, taunt: "천…천…히… 하자고…", lose: "벌써… 쐈어…?" },
  { name: "판다", emoji: "🐼", ms: 430, taunt: "대나무만 다 먹고…", lose: "내 대나무!" },
  { name: "강아지", emoji: "🐶", ms: 350, taunt: "공 던져 줄 거야?", lose: "깨갱!" },
  { name: "토끼", emoji: "🐰", ms: 310, taunt: "낮잠은 끝났다", lose: "귀가 커서 졌어" },
  { name: "다람쥐", emoji: "🐿️", ms: 280, taunt: "도토리를 걸어라", lose: "도토리 가져가…" },
  { name: "여우", emoji: "🦊", ms: 250, taunt: "눈 깜빡이면 끝이야", lose: "제법인데?" },
  { name: "뱀", emoji: "🐍", ms: 220, taunt: "스으으…", lose: "손이 없어서 그래" },
  { name: "고양이", emoji: "🐱", ms: 190, taunt: "인간 주제에 냥?", lose: "봐준 거다냥" },
];

/** 사람이 보고 누를 수 있는 가장 빠른 시간. 이보다 빠르면 찍어서 누른 것으로 본다 */
export const MIN_REACTION_MS = 100;

const MIN_DELAY = 800; // 하한: 시작 직후 곧바로 뜨는 것만 막는다
const MAX_DELAY = 7000; // 상한: 드물게만 닿는 꼬리 끝
const MEAN_EXTRA = 1600; // 하한 위에 더해지는 지수분포의 평균

/**
 * 신호까지 기다리는 시간. 지수분포는 이미 얼마나 기다렸든 다음 순간 신호가 뜰
 * 확률이 같아서 "이쯤이면 뜬다"고 미리 찍을 수 없다.
 * 상한을 넘으면 자르지 않고 다시 뽑는다. 자르면 상한에 값이 뭉쳐 예측할 수 있다.
 */
export function pickDelay(): number {
  for (let i = 0; i < 32; i++) {
    const delay = MIN_DELAY - Math.log(1 - Math.random()) * MEAN_EXTRA;
    if (delay <= MAX_DELAY) return Math.round(delay);
  }
  return MAX_DELAY;
}

/** 이번 판에서 상대가 뽑는 시간. 매번 조금씩 다르다. */
export const rivalTime = (rival: Rival) => Math.round(rival.ms * (0.94 + Math.random() * 0.12));

const KEY = "jgb-reflex-duel";
export type DuelSave = { best: number | null; beaten: number };

export function readDuel(): DuelSave {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<DuelSave> | null;
    const best = saved?.best;
    const beaten = saved?.beaten;
    return {
      best: typeof best === "number" && best >= MIN_REACTION_MS ? best : null,
      beaten: typeof beaten === "number" ? Math.min(RIVALS.length, Math.max(0, Math.floor(beaten))) : 0,
    };
  } catch {
    return { best: null, beaten: 0 };
  }
}

export function saveDuel(save: DuelSave) {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // 저장소를 못 쓰는 환경에서는 이번 방문 동안만 유지된다
  }
}

/** 랭킹 화면의 동물 순위 */
export const ANIMAL_RANKS = [
  ["고양이", "20 ~ 60 ms (위협 회피, 착지 반사, 먹이 포획)"],
  ["사마귀", "15 ~ 70 ms (먹이 포획 - 사냥팔 발사)"],
  ["뱀 (독사류)", "44 ~ 70 ms (공격 및 물기 반사)"],
  ["집파리 / 모기", "30 ~ 50 ms (기류 감지 후 탈출 반사)"],
  ["개 (민첩한 품종)", "80 ~ 200 ms (던진 물체 포획, 위협 감지 및 반응)"],
  ["토끼", "약 100 ms (포식자 회피를 위한 도약 및 방향 전환)"],
  ["다람쥐", "약 100 ~ 150 ms (빠른 경계 및 움직임)"],
  ["인간 (최상급 선수)", "100 ~ 200 ms (시각/청각 반응 - e스포츠, F1 등)"],
  ["인간 (평균)", "250 ~ 500 ms (시각/청각 반응 - 일반적인 측정)"],
  ["거북이 (일부 종)", "500 ms 이상 (위협 시 목과 팔다리를 껍데기 안으로 움츠리는 반사)"],
] as const;
