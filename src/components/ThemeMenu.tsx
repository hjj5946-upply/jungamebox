import { useEffect, useState } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { setThemeMode, useThemeMode, type ThemeMode } from "../lib/theme";

const OPTIONS: { value: ThemeMode; label: string; Icon: typeof Sun }[] = [
  { value: "light", label: "라이트", Icon: Sun },
  { value: "dark", label: "다크", Icon: Moon },
  { value: "system", label: "시스템", Icon: Monitor },
];

/** 라이트/다크/시스템 선택 메뉴 */
export default function ThemeMenu() {
  const mode = useThemeMode();
  const [open, setOpen] = useState(false);
  const current = OPTIONS.find((o) => o.value === mode) ?? OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    // 헤더 전체가 홈 이동 클릭 영역이므로 stopPropagation 으로 전파를 막는다
    <div className="absolute right-2 cursor-default" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`화면 모드: ${current.label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="화면 모드"
        className="flex h-10 w-10 items-center justify-center rounded-lg
                   text-slate-400 transition-colors
                   hover:bg-slate-700/70 hover:text-strong
                   focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500"
      >
        <current.Icon size={24} strokeWidth={1.75} />
      </button>

      {open && (
        <>
          {/* 메뉴 바깥을 누르면 닫는다 */}
          <div className="fixed inset-0" onClick={() => setOpen(false)} />
          <div
            role="menu"
            aria-label="화면 모드"
            className="absolute right-0 top-11 w-36 overflow-hidden rounded-xl border border-slate-600 bg-slate-800 py-1 shadow-xl"
          >
            {OPTIONS.map(({ value, label, Icon }) => (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={mode === value}
                onClick={() => {
                  setThemeMode(value);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-sm transition-colors hover:bg-slate-700 ${
                  mode === value ? "font-bold text-strong" : "text-slate-300"
                }`}
              >
                <Icon size={18} strokeWidth={1.75} />
                {label}
                {mode === value && <Check size={16} className="ml-auto" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
