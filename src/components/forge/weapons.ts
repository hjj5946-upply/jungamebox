import sword0 from "../../assets/sword0.webp";
import sword1 from "../../assets/sword1.webp";
import sword2 from "../../assets/sword2.webp";
import sword3 from "../../assets/sword3.webp";
import sword4 from "../../assets/sword4.webp";
import sword5 from "../../assets/sword5.webp";
import sword6 from "../../assets/sword6.webp";
import sword7 from "../../assets/sword7.webp";
import sword8 from "../../assets/sword8.webp";
import sword9 from "../../assets/sword9.webp";
import sword10 from "../../assets/sword10.webp";
import sword11 from "../../assets/sword11.webp";
import sword12 from "../../assets/sword12.webp";
import sword13 from "../../assets/sword13.webp";
import sword14 from "../../assets/sword14.webp";
import sword15 from "../../assets/sword15.webp";
import sword16 from "../../assets/sword16.webp";
import sword17 from "../../assets/sword17.webp";
import sword18 from "../../assets/sword18.webp";
import sword19 from "../../assets/sword19.webp";
import sword20 from "../../assets/sword20.webp";

export const SWORD_IMAGES = [
  sword0, sword1, sword2, sword3, sword4, sword5, sword6, sword7, sword8, sword9,
  sword10, sword11, sword12, sword13, sword14, sword15, sword16, sword17, sword18, sword19, sword20,
];

export const SWORD_NAMES = [
  "주방 식칼", "삼각자마다르", "닌자도", "한아비", "텐겐 일륜도", "미츠리 일륜도", "귀검사의 검",
  "그륜힐", "광선검", "전기 검", "나스쥬로 검", "염화 카타나", "렌고쿠 일륜도", "토르의 망치",
  "수절포정", "쿠사나기", "엑스칼리버", "무한의대검", "황제드라몬 소드", "K2 소총", "태극기",
];

export const MAX_LEVEL = 20;
export const START_GOLD = 100000;
export const PROTECTION_COST = 40000;
/** 이 단계보다 높으면 실패했을 때 한 단계 내려간다 */
export const SAFE_LEVEL = 10;

/** keep: 실패했지만 단계 유지, drop: 실패로 한 단계 하락 */
export type Outcome = "success" | "keep" | "drop" | "destroy";

export const getCost = (lv: number) => {
  if (lv <= 3) return 500;
  if (lv <= 5) return 700;
  if (lv <= 7) return 2000;
  if (lv <= 8) return 3000;
  if (lv <= 10) return 5000;
  if (lv <= 12) return 7000;
  if (lv <= 13) return 10000;
  if (lv <= 14) return 15000;
  if (lv <= 15) return 25000;
  if (lv <= 18) return 50000;
  return 70000;
};

const SELL_PRICES = [0, 500, 1000, 2500, 4000, 6000, 10000, 15000, 20000, 25000, 30000, 50000, 70000, 100000, 140000, 170000, 250000, 500000, 800000, 1300000, 3000000];
export const getSellPrice = (lv: number) => SELL_PRICES[lv] ?? 0;

export const getProbability = (lv: number) => {
  if (lv <= 5) return { success: 100, fail: 0, destroy: 0 };
  if (lv <= 10) return { success: 85, fail: 15, destroy: 0 };
  if (lv <= 13) return { success: 75, fail: 25, destroy: 0 };
  if (lv <= 15) return { success: 65, fail: 30, destroy: 5 };
  if (lv === 16) return { success: 50, fail: 35, destroy: 15 };
  if (lv === 17) return { success: 40, fail: 40, destroy: 20 };
  if (lv === 18) return { success: 30, fail: 40, destroy: 30 };
  if (lv === 19) return { success: 15, fail: 45, destroy: 40 };
  return { success: 10, fail: 30, destroy: 60 };
};

/** 결과는 망치질을 시작할 때 정한다. 연출은 정해진 결과를 보여 줄 뿐이다 */
export function rollOutcome(level: number): Outcome {
  const { success, fail } = getProbability(level);
  const roll = Math.random() * 100;
  if (roll < success) return "success";
  if (roll < success + fail) return level > SAFE_LEVEL ? "drop" : "keep";
  return "destroy";
}

/** 단계가 오를수록 무기가 두르는 기운이 달라진다 */
export function getAura(lv: number) {
  if (lv >= 20) return { color: "#fde047", power: 1, rays: true };
  if (lv >= 18) return { color: "#c084fc", power: 0.9, rays: true };
  if (lv >= 16) return { color: "#f43f5e", power: 0.75, rays: true };
  if (lv >= 14) return { color: "#fb923c", power: 0.6, rays: false };
  if (lv >= 11) return { color: "#facc15", power: 0.45, rays: false };
  if (lv >= 6) return { color: "#38bdf8", power: 0.3, rays: false };
  return { color: "#94a3b8", power: 0, rays: false };
}
