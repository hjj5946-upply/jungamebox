import { useEffect, useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import BurstCanvas, { type BurstHandle } from "../components/BurstCanvas";
import {
  CELLS, LINES, MAX_TEXT, SIZE, TOPICS,
  cleanText, dropDots, fillBlanks, finishedLines, numberBoard, reachCells,
} from "../components/lantern/bingo";
import { shuffle } from "../lib/shuffle";
import { vibrate } from "../lib/vibrate";

type Mode = "number" | "edit" | "word";

const GOAL = 5;
const FIRE = ["#f97316", "#facc15", "#f43f5e", "#a78bfa", "#22d3ee"];
const NONE = Array<boolean>(CELLS).fill(false);

export default function BingoPage() {
  const [mode, setMode] = useState<Mode>("number");
  const [texts, setTexts] = useState(numberBoard);
  const [auto, setAuto] = useState(NONE); // 주제로 채운 칸. 다른 주제를 누르면 이 칸만 바뀐다
  // 숫자 빙고로 바꿔도 적어 둔 단어를 잃지 않게 한다
  const [draft, setDraft] = useState(() => Array<string>(CELLS).fill(""));
  const [lit, setLit] = useState(NONE);
  const [dealId, setDealId] = useState(0); // 새 판마다 올려 등불이 다시 내려오게 한다
  const [drawn, setDrawn] = useState<string[]>([]); // 번호 뽑기로 나온 번호
  const [notice, setNotice] = useState("");
  const [cheer, setCheer] = useState<{ text: string; id: number } | null>(null);
  // 방금 켜진 줄에서 불빛이 지나가는 순서
  const [wave, setWave] = useState<Map<number, number>>(new Map());

  const boardRef = useRef<HTMLDivElement>(null);
  const burstRef = useRef<BurstHandle>(null);
  const timersRef = useRef<number[]>([]);

  const lines = finishedLines(lit);
  const inLine = new Set(lines.flatMap((i) => LINES[i]));
  const reach = reachCells(lit);
  const called = drawn.at(-1);

  const clearTimers = () => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
  };
  useEffect(() => clearTimers, []);

  const later = (run: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(run, ms));
  };

  const deal = (next: Mode, board: string[]) => {
    clearTimers();
    setMode(next);
    setTexts(board);
    setLit(NONE);
    setDrawn([]);
    setNotice("");
    setCheer(null);
    setWave(new Map());
    setDealId((v) => v + 1);
  };

  const spark = (cell: number, color: string, count: number, speed: number, life?: number) => {
    const box = boardRef.current?.children[cell]?.getBoundingClientRect();
    if (box) burstRef.current?.burst(box.left + box.width / 2, box.top + box.height / 2, color, count, speed, life);
  };

  /** 판 위 하늘에서 터지는 불꽃 */
  const firework = (order: number) => {
    const box = boardRef.current?.getBoundingClientRect();
    if (!box) return;
    const x = box.left + box.width * (0.12 + Math.random() * 0.76);
    const y = box.top + box.height * (Math.random() * 0.55 - 0.05);
    burstRef.current?.burst(x, y, FIRE[order % FIRE.length], 42, 330, 1);
    burstRef.current?.ring(x, y, FIRE[(order + 1) % FIRE.length], 260);
  };

  const toggle = (cell: number) => {
    const next = lit.map((v, i) => (i === cell ? !v : v));
    setLit(next);
    if (!next[cell]) {
      vibrate(8);
      return;
    }

    const fresh = finishedLines(next).filter((i) => !lines.includes(i));
    if (fresh.length === 0) {
      vibrate(12);
      spark(cell, "#fbbf24", 9, 170);
      return;
    }

    // 켠 등불에서 가까운 순서로 불이 옮겨 붙는다
    const order = new Map<number, number>();
    for (const i of fresh) {
      const line = LINES[i];
      const from = line.indexOf(cell);
      line.forEach((c, k) => order.set(c, Math.min(order.get(c) ?? 9, Math.abs(k - from))));
    }
    setWave(order);
    order.forEach((step, c) => later(() => spark(c, FIRE[step], 14, 230), step * 70));

    const total = finishedLines(next).length;
    const goal = total >= GOAL && lines.length < GOAL;
    const shots = goal ? 16 : 2 + fresh.length * 2;
    for (let i = 0; i < shots; i++) later(() => firework(i), 320 + i * (goal ? 150 : 170));
    vibrate(goal ? [40, 40, 40, 40, 40, 40, 200] : [20, 30, 70]);
    setCheer((prev) => ({
      id: (prev?.id ?? 0) + 1,
      text: goal ? "빙고!!!" : fresh.length > 1 ? `한 번에 ${fresh.length}줄!` : `${total}줄!`,
    }));
  };

  const drawNumber = () => {
    const rest = texts.filter((t) => !drawn.includes(t));
    if (rest.length === 0) return;
    vibrate(20);
    setDrawn([...drawn, shuffle(rest)[0]]);
  };

  const editText = (cell: number, value: string) => {
    if (dropDots(value).length > MAX_TEXT) return;
    setNotice("");
    setTexts((prev) => prev.map((t, i) => (i === cell ? cleanText(value) : t)));
    setAuto((prev) => prev.map((v, i) => (i === cell ? false : v)));
  };

  const fillTopic = (words: string[]) => {
    // 직접 쓴 단어는 남기고, 빈칸과 전에 주제로 채운 칸을 새로 채운다
    const own = texts.map((t, i) => (auto[i] ? "" : t));
    if (own.every((t) => t.trim())) {
      setNotice("직접 쓴 단어로 꽉 찼어요. 바꿀 칸을 지워 주세요");
      return;
    }
    setNotice("");
    setTexts(fillBlanks(own, words));
    setAuto(own.map((t) => !t.trim()));
  };

  const startWords = () => {
    const words = texts.map((t) => dropDots(t).trim());
    const blank = words.filter((t) => !t).length;
    if (blank > 0) {
      setNotice(`빈칸이 ${blank}개 남았어요. 주제를 누르면 채워집니다`);
      return;
    }
    const twice = words.find((t, i) => words.indexOf(t) !== i);
    if (twice) {
      setNotice(`"${twice}"이(가) 두 번 있어요`);
      return;
    }
    deal("word", words);
  };

  const textSize = (text: string) =>
    mode === "number" ? "text-2xl" : text.length <= 3 ? "text-base" : text.length <= 5 ? "text-xs" : "text-[10px]";

  return (
    <GameLayout title="빙고">
      <div className="relative -m-4 flex min-h-[calc(100dvh-3rem)] flex-col overflow-hidden px-4 pb-4">
        <BurstCanvas ref={burstRef} gravity={220} />

        {/* 위쪽: 줄 수만큼 켜지는 작은 등불 */}
        <div className="flex h-20 shrink-0 flex-col items-center justify-center" aria-live="polite">
          {mode === "edit" ? (
            <>
              <h2 className="text-xl font-bold text-strong">나만의 단어 빙고</h2>
              <p className={`mt-1 text-center text-sm ${notice ? "font-bold text-rose-500" : "text-slate-400"}`}>
                {notice || `한 칸에 ${MAX_TEXT}글자까지, 겹치지 않게 적어 주세요`}
              </p>
            </>
          ) : (
            <>
              <div className="flex gap-2.5">
                {FIRE.map((color, i) => (
                  <span
                    key={color}
                    className={`text-3xl transition-all duration-500 ${i < lines.length ? "scale-110" : "opacity-25 grayscale"}`}
                  >
                    🏮
                  </span>
                ))}
              </div>
              <p className="mt-1 text-lg font-black tabular-nums text-strong">
                {lines.length >= GOAL ? `빙고! ${lines.length}줄 완성` : `${lines.length} / ${GOAL}줄`}
              </p>
            </>
          )}
        </div>

        <div className="relative flex flex-1 items-center">
          <div key={dealId} ref={boardRef} className="grid w-full grid-cols-5 gap-2">
            {texts.map((text, i) => {
              const drop = { animationDelay: `${(i % SIZE) * 35 + Math.floor(i / SIZE) * 45}ms` };
              if (mode === "edit") {
                return (
                  // text-base: iOS Safari 는 16px 미만인 입력칸을 누르면 화면을 확대한다(iOS 에만 적용)
                  <input
                    key={i}
                    type="text"
                    value={text}
                    onChange={(e) => editText(i, e.target.value)}
                    aria-label={`${i + 1}번 칸`}
                    placeholder={`${i + 1}`}
                    className="aspect-square w-full min-w-0 rounded-2xl border-2 border-slate-600 bg-slate-800 p-0.5 text-center text-xs font-bold text-strong placeholder:text-slate-500 supports-[-webkit-touch-callout:none]:text-base focus:border-amber-500 focus:outline-none"
                  />
                );
              }
              const look = !lit[i]
                ? "bg-slate-800 text-strong"
                : inLine.has(i)
                  ? "bg-gradient-to-b from-rose-500 to-red-700 text-white"
                  : "bg-gradient-to-b from-amber-300 to-orange-400 text-black";
              const ring = lit[i]
                ? "ring-1 ring-black/10"
                : text === called
                  ? "animate-pulse ring-4 ring-sky-500"
                  : reach.has(i)
                    ? "animate-reach ring-2 ring-rose-500"
                    : "ring-1 ring-slate-600";
              return (
                <div key={i} className="animate-lantern-drop" style={drop}>
                  <button
                    onClick={() => toggle(i)}
                    aria-pressed={lit[i]}
                    className={`relative grid aspect-square w-full touch-manipulation select-none place-items-center rounded-2xl p-0.5 font-black transition-transform active:scale-90 ${look} ${ring} ${textSize(text)}`}
                  >
                    {/* 등불 위아래 마개 */}
                    <span className={`absolute left-1/4 right-1/4 top-0 h-1 rounded-b ${lit[i] ? "bg-amber-900" : "bg-slate-600"}`} />
                    <span className={`absolute bottom-0 left-1/4 right-1/4 h-1 rounded-t ${lit[i] ? "bg-amber-900" : "bg-slate-600"}`} />
                    <span
                      key={wave.has(i) ? `w${cheer?.id}` : "s"}
                      className={`break-all leading-tight ${wave.has(i) ? "animate-lantern-flare" : ""}`}
                      style={wave.has(i) ? { animationDelay: `${(wave.get(i) ?? 0) * 70}ms` } : undefined}
                    >
                      {text}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
          {cheer && mode !== "edit" && (
            <p
              key={cheer.id}
              className="animate-cheer pointer-events-none absolute inset-x-0 top-[38%] z-30 text-center text-6xl font-black text-amber-400 [-webkit-text-stroke:8px_#7c2d12] [paint-order:stroke_fill]"
            >
              {cheer.text}
            </p>
          )}
        </div>

        {/* 번호 뽑기 */}
        {mode === "number" && (
          <div className="mt-2 flex h-16 items-center gap-3">
            <button
              onClick={drawNumber}
              disabled={drawn.length >= CELLS}
              className="shrink-0 rounded-2xl bg-sky-600 px-4 py-3 font-bold text-white transition active:scale-95 disabled:opacity-50"
            >
              번호 뽑기
            </button>
            {called ? (
              <>
                <span
                  key={drawn.length}
                  className="animate-bounce-in grid h-14 w-14 shrink-0 place-items-center rounded-full bg-sky-600 text-2xl font-black text-white"
                >
                  {called}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm tabular-nums text-slate-400">
                  {drawn.length}번째 · {drawn.slice(0, -1).reverse().join(" ")}
                </span>
              </>
            ) : (
              <span className="text-xs text-slate-400">부를 사람이 없으면 눌러서 번호를 뽑으세요</span>
            )}
          </div>
        )}
        {mode === "edit" && (
          <div className="mt-3 flex h-16 items-center gap-2">
            <span className="shrink-0 text-xs text-slate-400">빈칸 채우기</span>
            {TOPICS.map((topic) => (
              <button
                key={topic.name}
                onClick={() => fillTopic(topic.words)}
                className="flex-1 rounded-xl bg-slate-800 py-2.5 text-sm font-bold text-strong transition-colors hover:bg-slate-700"
              >
                {topic.name}
              </button>
            ))}
          </div>
        )}

        <div className="mt-2 flex gap-2">
          <button
            onClick={() => {
              if (mode !== "number") setDraft(texts);
              deal("number", numberBoard());
            }}
            className="flex-1 rounded-2xl bg-slate-700 py-3.5 font-bold text-strong transition-colors hover:bg-slate-600"
          >
            {mode === "number" ? "새 판" : "숫자 빙고"}
          </button>
          {mode === "edit" ? (
            <button
              onClick={startWords}
              className="flex-1 rounded-2xl bg-orange-600 py-3.5 font-bold text-white transition active:scale-95"
            >
              시작하기
            </button>
          ) : (
            <button
              onClick={() => {
                deal("edit", mode === "word" ? texts : draft);
              }}
              className="flex-1 rounded-2xl bg-orange-600 py-3.5 font-bold text-white transition active:scale-95"
            >
              {mode === "word" ? "단어 고치기" : "단어 빙고"}
            </button>
          )}
        </div>
      </div>
    </GameLayout>
  );
}
