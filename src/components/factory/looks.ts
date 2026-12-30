/** 등급마다 다른 테두리, 글자, 바탕. RARITIES 와 순서가 같다 */
export const RARITY_LOOKS = [
  { ring: "ring-slate-600", text: "text-slate-400", glow: "bg-slate-800" },
  { ring: "ring-sky-500", text: "text-sky-500", glow: "bg-sky-500/15" },
  { ring: "ring-violet-500", text: "text-violet-500", glow: "bg-violet-500/20" },
  { ring: "ring-amber-500", text: "text-amber-500", glow: "bg-amber-500/25" },
] as const;
