import { useEffect, useLayoutEffect, useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import BurstCanvas, { type BurstHandle } from "../components/BurstCanvas";
import CarnivalWheel, { type WheelBox, type WheelHandle } from "../components/roulette/CarnivalWheel";
import { MAX_ENTRIES, MAX_NAME, addName, colorAt, defaultEntries, type Entry } from "../components/roulette/wheel";
import { shuffle } from "../lib/shuffle";
import { vibrate } from "../lib/vibrate";

/**
 * 돌려돌림판. 원판은 components/roulette/CarnivalWheel, 회전과 당첨 규칙은 wheel.ts 에 있다.
 * 이름을 넣는 방식은 자주 쓰는 사용자가 편해해서 예전 화면 그대로 두었다. 바꾸기 전에 먼저 알릴 것.
 */

type Sign = { name: string; color: string };
type Result = Sign & { id: number };

const PARTY = ["#facc15", "#f43f5e", "#22d3ee", "#a78bfa", "#4ade80"];
const VIBE_RESULT = [30, 90, 30]; // 결과 확정: 울림-쉼-울림 두 번

export default function RoulettePage() {
  const [entries, setEntries] = useState<Entry[]>(defaultEntries);
  const [spinning, setSpinning] = useState(false);
  const [pointed, setPointed] = useState<Sign | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [box, setBox] = useState<WheelBox | null>(null);
  const [panelHeight, setPanelHeight] = useState(264);

  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const wheelRef = useRef<WheelHandle>(null);
  const burstRef = useRef<BurstHandle>(null);
  const timersRef = useRef<number[]>([]);
  const spinNextRef = useRef(false); // 명단이 바뀐 뒤 바로 돌릴지

  const active = entries.filter((e) => !e.out);
  const canSpin = active.length >= 2;
  const isFull = entries.length >= MAX_ENTRIES && !entries.some((e) => e.isPlaceholder);

  useEffect(() => () => timersRef.current.forEach(clearTimeout), []);

  // 입력칸과 목록이 차지하는 높이만큼 원판 자리를 비운다
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const measure = () => setPanelHeight(panel.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  // 원판이 새 명단으로 바뀐 다음에 돌린다(자식의 effect 가 먼저 실행된다)
  useEffect(() => {
    if (!spinNextRef.current) return;
    spinNextRef.current = false;
    wheelRef.current?.spin();
  }, [entries]);

  // 새로 넣은 이름이 목록에서 보이게 한다
  const lastId = entries.at(-1)?.id;
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [entries.length, lastId]);

  const change = (next: Entry[]) => {
    setEntries(next);
    setResult(null);
    setPointed(null);
  };

  const addOption = () => {
    const name = inputValue.trim();
    if (!name || isFull || spinning) return;
    change(addName(entries, name));
    setInputValue("");
    inputRef.current?.focus();
  };

  const start = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    inputRef.current?.blur(); // 휴대폰 키보드가 원판을 가리지 않게
    setSpinning(true);
    setResult(null);
  };

  const stop = (index: number) => {
    const entry = active[index];
    if (!entry) return;
    setSpinning(false);
    setResult({ id: entry.id, name: entry.name, color: colorAt(index, active.length) });
    vibrate(VIBE_RESULT);

    const area = rootRef.current?.getBoundingClientRect();
    if (!area) return;
    for (let i = 0; i < 9; i++) {
      timersRef.current.push(
        window.setTimeout(() => {
          const x = area.left + area.width * (i === 0 ? 0.5 : 0.1 + Math.random() * 0.8);
          const y = area.top + area.height * (i === 0 ? 0.2 : 0.08 + Math.random() * 0.5);
          burstRef.current?.burst(x, y, PARTY[i % PARTY.length], i === 0 ? 60 : 34, 360, 1.1);
          burstRef.current?.ring(x, y, PARTY[(i + 1) % PARTY.length], 280);
        }, i * 170)
      );
    }
  };

  const dropAndSpin = () => {
    if (!result || active.length < 3) return;
    spinNextRef.current = true;
    change(entries.map((e) => (e.id === result.id ? { ...e, out: true } : e)));
  };

  const sign: Sign | null = spinning ? pointed : result;
  const head = box ? Math.min(170, box.top) : 0; // 이름이 크게 나오는 자리의 높이
  const hub = box ? Math.max(48, box.r * 0.46) : 0;

  return (
    <GameLayout title="돌려돌림판">
      <div ref={rootRef} className="relative -m-4 h-[calc(100dvh-3rem)] overflow-hidden">
        <CarnivalWheel
          ref={wheelRef}
          names={active.map((e) => e.name)}
          roster={entries}
          bottom={panelHeight}
          onBox={setBox}
          onStart={start}
          onPass={(i) => setPointed(active[i] ? { name: active[i].name, color: colorAt(i, active.length) } : null)}
          onStop={stop}
        />
        <BurstCanvas ref={burstRef} gravity={260} />

        {box && (
          <>
            {/* 지금 가리키는 이름. 멀리서도 보이게 크게 */}
            <div
              className="pointer-events-none absolute inset-x-0 z-10 flex items-center justify-center px-3"
              style={{ top: box.top - head, height: head }}
            >
              {sign ? (
                <p
                  key={result ? "win" : "pass"}
                  className={`max-w-full truncate rounded-2xl px-5 py-1 text-center font-black leading-tight text-white shadow-lg ${
                    result ? "animate-bounce-in ring-4 ring-yellow-400" : ""
                  }`}
                  style={{
                    backgroundColor: sign.color,
                    fontSize: Math.min(head * (result ? 0.52 : 0.44), (box.width * 0.8) / Math.max(1, sign.name.length)),
                  }}
                >
                  {sign.name}
                </p>
              ) : (
                <p className="text-center text-sm text-slate-400">START를 누르거나 판을 휙 돌려 보세요</p>
              )}
            </div>

            {!spinning && (
              <button
                onClick={() => wheelRef.current?.spin()}
                disabled={!canSpin}
                className={`absolute z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center rounded-full bg-gradient-to-br from-green-600 to-green-700 font-bold text-white shadow-lg transition active:scale-95 disabled:opacity-50 ${
                  result ? "animate-start-back" : ""
                }`}
                style={{ left: box.cx, top: box.cy, width: hub, height: hub, fontSize: hub * 0.17 }}
              >
                <span className="text-[1.7em] leading-tight">▶</span>
                START
              </button>
            )}
          </>
        )}
        <p className="sr-only" aria-live="polite">{result ? `${result.name} 당첨` : ""}</p>

        {/* 이름 입력과 목록. 도는 동안에는 원판이 커지며 이 자리까지 내려온다 */}
        <div
          ref={panelRef}
          className={`absolute inset-x-0 bottom-0 z-10 space-y-2.5 px-4 pb-4 pt-2 transition-opacity duration-300 ${
            spinning ? "pointer-events-none opacity-0" : ""
          }`}
          inert={spinning}
        >
          <div className="flex gap-2">
            <input
              type="text"
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                // 한글 조합을 끝내는 Enter 는 넘긴다. 그대로 받으면 마지막 글자가 한 번 더 들어간다
                if (e.key === "Enter" && !e.nativeEvent.isComposing) addOption();
              }}
              placeholder={`옵션 추가 (최대 ${MAX_ENTRIES}개)`}
              aria-label="옵션 이름"
              maxLength={MAX_NAME}
              disabled={isFull}
              className="min-w-0 flex-1 rounded-lg bg-slate-800 px-4 py-3 text-base text-strong placeholder-slate-500 disabled:opacity-50"
            />
            <button
              // 버튼을 눌러도 입력칸이 포커스를 잃지 않는다(모바일 키보드 유지)
              onMouseDown={(e) => e.preventDefault()}
              onClick={addOption}
              disabled={isFull || !inputValue.trim()}
              className="shrink-0 rounded-lg bg-blue-600 px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              추가
            </button>
          </div>

          <div className="flex gap-2">
            {result && active.length >= 3 && (
              <button
                onClick={dropAndSpin}
                className="flex min-w-0 flex-[2] justify-center rounded-lg bg-orange-600 px-3 py-3 font-semibold text-white transition active:scale-95"
              >
                <span className="truncate">{result.name}</span>
                <span className="shrink-0">&nbsp;빼고 돌리기</span>
              </button>
            )}
            <button
              onClick={() => change(shuffle(entries))}
              disabled={!canSpin}
              className="flex-1 whitespace-nowrap rounded-lg bg-purple-600 px-2 py-3 text-base font-semibold text-white transition-colors hover:bg-purple-700 disabled:opacity-50"
            >
              🔀 섞기
            </button>
            <button
              onClick={() => change(defaultEntries())}
              className="flex-1 whitespace-nowrap rounded-lg bg-slate-700 px-2 py-3 text-base font-semibold text-strong transition-colors hover:bg-slate-600"
            >
              리셋
            </button>
          </div>

          {/* 이름 수에 따라 원판 크기가 바뀌지 않도록 높이를 고정한다 */}
          <div ref={listRef} className="h-[clamp(4.75rem,16dvh,8rem)] space-y-1.5 overflow-y-auto">
            {entries.map((entry) => {
              const at = active.indexOf(entry);
              const color = at < 0 ? "#71717a" : colorAt(at, active.length);
              return (
                <div
                  key={entry.id}
                  className="flex items-center gap-2 rounded-lg px-3 py-1.5"
                  style={{ backgroundColor: `${color}40` }}
                >
                  <span className="h-4 w-4 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                  <span
                    className={`min-w-0 flex-1 truncate text-sm font-medium ${
                      entry.out ? "text-slate-500 line-through" : "text-strong"
                    }`}
                  >
                    {entry.name}
                  </span>
                  {entry.out && (
                    <button
                      onClick={() => change(entries.map((e) => (e === entry ? { ...e, out: false } : e)))}
                      className="shrink-0 rounded-md bg-slate-700 px-2 py-1 text-xs font-semibold text-strong"
                    >
                      다시 넣기
                    </button>
                  )}
                  <button
                    onClick={() => change(entries.filter((e) => e !== entry))}
                    disabled={entries.length <= 2 || (!entry.out && active.length <= 2)}
                    aria-label={`${entry.name} 지우기`}
                    className="flex h-7 w-7 shrink-0 items-center justify-center text-base font-bold text-red-400 transition-colors hover:text-red-300 disabled:opacity-50"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
