import { shuffle } from "../../lib/shuffle";

export type Suit = "spade" | "heart" | "diamond" | "club";
export type Value = "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K";
export type Card = { id: number; suit: Suit; value: Value };

/**
 * 무늬는 글자(♥) 대신 도형으로 그린다. 글자로 쓰면 휴대폰에서 이모지로 바뀌기도 한다.
 * path 는 100×100 칸 기준이고 캔버스(Path2D)와 SVG 가 함께 쓴다.
 */
export const SUITS: Record<Suit, { name: string; red: boolean; path: string }> = {
  spade: {
    name: "스페이드",
    red: false,
    path: "M50 5C62 25 94 42 94 62C94 76 84 83 73 83C65 83 58 79 54 73C55 83 59 90 67 95L33 95C41 90 45 83 46 73C42 79 35 83 27 83C16 83 6 76 6 62C6 42 38 25 50 5Z",
  },
  heart: {
    name: "하트",
    red: true,
    path: "M50 93C20 67 5 50 5 31C5 15 17 7 29 7C39 7 46 13 50 22C54 13 61 7 71 7C83 7 95 15 95 31C95 50 80 67 50 93Z",
  },
  diamond: {
    name: "다이아몬드",
    red: true,
    path: "M50 4Q64 29 84 50Q64 71 50 96Q36 71 16 50Q36 29 50 4Z",
  },
  club: {
    name: "클로버",
    red: false,
    path: "M29 26a21 21 0 1 0 42 0a21 21 0 1 0-42 0ZM6 58a21 21 0 1 0 42 0a21 21 0 1 0-42 0ZM52 58a21 21 0 1 0 42 0a21 21 0 1 0-42 0ZM44 40C45 75 42 88 33 95L67 95C58 88 55 75 56 40Z",
  },
};

const SUIT_ORDER: Suit[] = ["spade", "heart", "diamond", "club"];
const VALUES: Value[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const VALUE_NAMES: Partial<Record<Value, string>> = { A: "에이스", J: "잭", Q: "퀸", K: "킹" };

export const DECK_SIZE = 52;

/** 섞은 52장. 뽑히는 순서는 여기서 모두 정해지고 연출은 결과에 영향을 주지 않는다 */
export const createDeck = (): Card[] =>
  shuffle(SUIT_ORDER.flatMap((suit, s) => VALUES.map((value, v) => ({ id: s * VALUES.length + v, suit, value }))));

export const cardName = (card: Card) => `${SUITS[card.suit].name} ${VALUE_NAMES[card.value] ?? card.value}`;

/** 터지는 세기. 2 = 에이스, 1 = 그림 카드, 0 = 숫자 */
export const cardTier = (card: Card): 0 | 1 | 2 => (card.value === "A" ? 2 : VALUE_NAMES[card.value] ? 1 : 0);
