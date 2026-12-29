// 손으로 쓴 숫자. 40×56 칸에 획 순서대로 적었다
const STROKES = [
  "",
  "M13 15L22 7L21 49",
  "M9 17C10 4 31 4 30 17C29 28 16 36 8 48C16 45 25 48 33 46",
  "M9 11C18 3 32 7 29 17C27 24 20 26 16 26C26 25 33 31 31 39C28 51 13 51 8 43",
  "M24 7L7 35L34 33M26 21L24 50",
  "M30 8L13 9L11 26C19 20 32 24 31 36C30 49 14 51 8 43",
  "M27 7C15 14 8 27 9 38C10 51 30 51 31 38C31 26 14 26 10 36",
  "M8 10L32 8C25 22 19 34 16 49",
  "M29 14C27 4 11 5 12 16C13 27 32 27 31 40C30 52 9 52 9 40C9 28 28 25 29 14",
  "M30 17C28 5 10 6 10 18C10 30 28 29 30 17C31 30 28 40 22 50",
];

export default function PencilDigit({ value, write = false, className }: { value: number; write?: boolean; className: string }) {
  return (
    <svg viewBox="0 0 40 56" fill="none" stroke="currentColor" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d={STROKES[value]} pathLength={1} className={write ? "animate-pencil" : ""} />
    </svg>
  );
}
