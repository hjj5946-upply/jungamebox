import type { ReactNode } from "react";
import { spriteUrl } from "./sprites";

type SpriteProps = { name: string; className?: string; hidden?: boolean };

/** 렌더링한 그림. hidden 이면 아직 모르는 것으로 그림자만 보인다 */
export const Sprite = ({ name, className = "h-12 w-12", hidden = false }: SpriteProps) => (
  <img
    src={spriteUrl(name)}
    alt=""
    draggable={false}
    loading="lazy"
    className={`shrink-0 object-contain ${className} ${hidden ? "opacity-20 brightness-0" : ""}`}
  />
);

export const Money = ({ icon, children, className = "" }: { icon: "coin0" | "candy" | "star"; children: ReactNode; className?: string }) => (
  <span className={`inline-flex items-center gap-1 tabular-nums ${className}`}>
    <Sprite name={icon} className="h-4 w-4" />
    {children}
  </span>
);

const TONES = {
  pink: "border-pink-800 bg-gradient-to-b from-pink-500 to-pink-600 text-white",
  violet: "border-violet-800 bg-gradient-to-b from-violet-500 to-violet-600 text-white",
  amber: "border-amber-600 bg-gradient-to-b from-yellow-300 to-amber-400 text-black",
  gray: "border-slate-600 bg-slate-700 text-strong",
} as const;

type PressProps = {
  tone?: keyof typeof TONES;
  disabled?: boolean;
  onClick: () => void;
  className?: string;
  children: ReactNode;
  label?: string;
};

/** 두께가 있어 눌리는 느낌이 나는 버튼 */
export const Press = ({ tone = "pink", disabled, onClick, className = "", children, label }: PressProps) => (
  <button
    onClick={onClick}
    disabled={disabled}
    aria-label={label}
    className={`rounded-xl border-b-4 font-bold transition-transform enabled:active:translate-y-0.5 ${
      disabled ? "border-slate-600 bg-slate-700 text-slate-400" : TONES[tone]
    } ${className}`}
  >
    {children}
  </button>
);

export const Bar = ({ value, className = "bg-gradient-to-r from-pink-500 to-amber-400" }: { value: number; className?: string }) => (
  <span className="block h-1.5 overflow-hidden rounded-full bg-slate-950">
    <span
      className={`block h-full origin-left rounded-full ${className}`}
      style={{ transform: `scaleX(${Math.min(1, Math.max(0, value))})` }}
    />
  </span>
);

export const Card = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <div className={`flex items-center gap-3 rounded-2xl bg-slate-800 p-2.5 max-[359px]:gap-2 max-[359px]:p-2 shadow-sm ring-1 ring-veil/5 ${className}`}>{children}</div>
);
