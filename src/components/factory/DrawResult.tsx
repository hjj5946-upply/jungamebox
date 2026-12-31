import { useEffect, useRef, useState } from "react";
import BurstCanvas, { type BurstHandle } from "../BurstCanvas";
import { vibrate } from "../../lib/vibrate";
import { JELLIES, RARITIES } from "./factory";
import { RARITY_LOOKS } from "./looks";
import { Press, Sprite } from "./ui";

const FIRST_MS = 900; // 캡슐이 흔들리는 시간
const EACH_MS = 220;
const TAP_GUARD_MS = 400; // 빨리 넘기려고 연달아 누른 탭이 새로 나타난 버튼에 들어가지 않게
const COLORS = ["#94a3b8", "#38bdf8", "#a855f7", "#fbbf24"];

type Props = {
  /** 뽑힌 젤리 번호 */
  got: number[];
  /** 이번에 처음 얻은 젤리 */
  fresh: ReadonlySet<number>;
  /** 한 번 더 뽑을 수 있으면 */
  onAgain: (() => void) | null;
  onClose: () => void;
};

/** 캡슐이 흔들리다가 하나씩 열린다. 화면을 누르면 한꺼번에 연다. 다시 뽑을 때는 key 를 바꿔 새로 만든다 */
export default function DrawResult({ got, fresh, onAgain, onClose }: Props) {
  const [opened, setOpened] = useState(0);
  const burstRef = useRef<BurstHandle>(null);
  const cellsRef = useRef<(HTMLDivElement | null)[]>([]);
  const over = opened >= got.length;

  useEffect(() => {
    if (over) return;
    const timer = window.setTimeout(() => setOpened((n) => n + 1), opened === 0 ? FIRST_MS : EACH_MS);
    return () => window.clearTimeout(timer);
  }, [opened, over]);

  const overAtRef = useRef(0);
  useEffect(() => {
    if (over) overAtRef.current = performance.now();
  }, [over]);
  const guarded = (run: () => void) => () => {
    if (performance.now() - overAtRef.current > TAP_GUARD_MS) run();
  };

  // 방금 열린 캡슐에서 등급만큼 터뜨린다
  const shownRef = useRef(0);
  useEffect(() => {
    for (let i = shownRef.current; i < opened; i++) {
      const { rarity } = JELLIES[got[i]];
      const cell = cellsRef.current[i]?.getBoundingClientRect();
      if (!cell) continue;
      const x = cell.left + cell.width / 2;
      const y = cell.top + cell.height / 2;
      burstRef.current?.burst(x, y, COLORS[rarity], 8 + rarity * 16, 200 + rarity * 130, 0.5 + rarity * 0.15);
      if (rarity >= 2) burstRef.current?.ring(x, y, COLORS[rarity], 300 + rarity * 60);
      vibrate(rarity >= 2 ? [40, 40, 90] : 12);
    }
    shownRef.current = opened;
  }, [opened, got]);

  return (
    <div className="absolute -inset-x-4 -top-4 bottom-0 z-30 flex flex-col items-center justify-center bg-slate-900 p-5" onClick={() => setOpened(got.length)}>
      <div className={`grid w-full gap-2 ${got.length > 1 ? "grid-cols-3" : "max-w-[11rem] grid-cols-1"}`}>
        {got.map((index, i) => {
          const jelly = JELLIES[index];
          const look = RARITY_LOOKS[jelly.rarity];
          const open = i < opened;
          return (
            <div
              key={i}
              ref={(element) => {
                cellsRef.current[i] = element;
              }}
              className={`relative flex flex-col items-center rounded-2xl p-2 ${got.length === 10 && i === 9 ? "col-start-2" : ""} ${open ? `ring-2 ${look.ring} ${look.glow}` : ""}`}
            >
              {open ? (
                <>
                  <Sprite name={`dex${index}`} className={`animate-forge-pop ${got.length > 1 ? "h-16 w-16" : "h-32 w-32"}`} />
                  <p className="w-full truncate text-center text-xs font-bold text-strong">{jelly.name}</p>
                  <p className={`text-xs font-semibold ${look.text}`}>{RARITIES[jelly.rarity].name}</p>
                  {fresh.has(index) && (
                    <span className="absolute -right-1 -top-1 rounded-full bg-pink-600 px-1.5 py-0.5 text-xs font-bold text-white">NEW</span>
                  )}
                </>
              ) : (
                <>
                  <Sprite name={`capsule${jelly.rarity}`} className={`animate-capsule ${got.length > 1 ? "h-16 w-16" : "h-32 w-32"}`} />
                  <span className="h-8" />
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className={`mt-5 flex w-full gap-2 ${over ? "" : "invisible"}`} onClick={(event) => event.stopPropagation()}>
        <Press tone="gray" onClick={guarded(onClose)} className="flex-1 py-3">확인</Press>
        {onAgain && <Press tone="violet" onClick={guarded(onAgain)} className="flex-1 py-3">한 번 더</Press>}
      </div>
      <BurstCanvas ref={burstRef} />
    </div>
  );
}
