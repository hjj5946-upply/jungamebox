type Props = {
  emoji: string;
  /** 왼쪽에 선 사람은 오른쪽을 본다 */
  side: "left" | "right";
  drawn: boolean;
  /** 졌다. 모자가 날아가고 주저앉는다 */
  hit: boolean;
  won: boolean;
};

/** 모자와 판초를 걸친 총잡이. 총 대신 손가락 총을 쏜다. */
export default function Gunman({ emoji, side, drawn, hit, won }: Props) {
  const left = side === "left";
  return (
    <div className={`relative h-36 w-24 ${hit ? "animate-duel-hit" : won ? "animate-duel-win" : ""}`}>
      <svg viewBox="0 0 96 144" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
        <g transform={left ? undefined : "matrix(-1 0 0 1 96 0)"}>
          <path d="M38 112 L34 140 M58 112 L63 140" stroke="#3b2417" strokeWidth="9" strokeLinecap="round" />
          <path d="M48 66 L82 116 Q48 128 14 116 Z" fill={left ? "#2563eb" : "#b91c1c"} />
          <path d="M22 104 Q48 114 74 104 M28 95 Q48 103 68 95" stroke="#fde68a" strokeWidth="4" fill="none" />
          {drawn ? (
            <text x="70" y="98" fontSize="30" transform="rotate(90 82 88)">👆</text>
          ) : (
            <circle cx="76" cy="112" r="6" fill="#d6a077" />
          )}
        </g>
      </svg>
      <span className="absolute left-1/2 top-5 -translate-x-1/2 text-[52px] leading-none">{emoji}</span>
      <svg
        viewBox="0 0 90 40"
        style={{ top: emoji === "🐢" ? 12 : -8 }} // 거북이 그림은 키가 작다
        className={`absolute left-1/2 w-[84px] -translate-x-1/2 overflow-visible ${
          hit ? (left ? "animate-hat-left" : "animate-hat-right") : ""
        }`}
        aria-hidden
      >
        <path d="M24 28 Q24 4 36 6 Q45 12 54 6 Q66 4 66 28 Z" fill="#7c4a21" />
        <path d="M24 22 H66 V28 H24 Z" fill="#facc15" />
        <path d="M2 24 Q12 36 45 34 Q78 36 88 24 Q80 42 45 41 Q10 42 2 24 Z" fill="#5b3415" />
      </svg>
    </div>
  );
}
