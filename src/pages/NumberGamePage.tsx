import { useState, useEffect, useRef, type ChangeEvent, type SyntheticEvent } from "react";
import GameLayout from "../layouts/GameLayout";
import SpeedLeaderboardPanel from "../components/SpeedLeaderboardPanel";
import BurstCanvas, { type BurstHandle } from "../components/BurstCanvas";
import { recordSpeedScore, type SpeedSaveResult } from "../lib/speedrun";
import { validateNickname, NICKNAME_MAX } from "../lib/nickname";
import { eventTime } from "../lib/eventTime";
import { shuffle } from "../lib/shuffle";
import { vibrate } from "../lib/vibrate";

const GRID_SIZE = 16;
const MAX_NUMBER = 48;

// 1~16 랜덤 배치
const createGrid = (): (number | null)[] =>
  shuffle(Array.from({ length: GRID_SIZE }, (_, i) => i + 1));

const BEST_KEY = "jgb-speed-best";
/** 내 최고 기록. splits[i] 는 i+1 번을 누른 시각(ms) */
type Best = { ms: number; splits: number[] };

function readBest(): Best | null {
  try {
    const saved = JSON.parse(localStorage.getItem(BEST_KEY) ?? "null") as Best | null;
    if (!saved || typeof saved.ms !== "number" || !Array.isArray(saved.splits)) return null;
    if (saved.splits.length !== MAX_NUMBER || saved.splits.some((v) => typeof v !== "number")) return null;
    return saved;
  } catch {
    return null;
  }
}

function writeBest(best: Best) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // 저장소를 못 쓰는 환경에서는 이번 방문 동안만 유지된다
  }
}

const formatTime = (ms: number) => {
  const seconds = Math.floor(ms / 1000);
  const hundredths = Math.floor((ms % 1000) / 10);
  return `${seconds}.${String(hundredths).padStart(2, "0")}초`;
};

// 흐르는 시간 표시. 매 프레임 이 컴포넌트만 다시 그려 보드는 영향을 받지 않는다.
function RunningTime({ startedAt }: { startedAt: number }) {
  const [now, setNow] = useState(startedAt);

  useEffect(() => {
    let raf = requestAnimationFrame(function tick() {
      setNow(performance.now());
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, []);

  return <>{formatTime(Math.max(0, now - startedAt))}</>;
}

type SaveState = SpeedSaveResult | { status: "saving" };

function saveMessage(save: SaveState): string {
  switch (save.status) {
    case "saving":
      return "랭킹에 저장하는 중…";
    case "ranked":
      return `🏆 전체 ${save.rank}위에 올랐어요!`;
    case "out":
      return "아쉽지만 10위 안에 들지 못했어요";
    case "failed":
      return "랭킹에 저장하지 못했어요";
    case "unknown":
      return "순위를 확인하지 못했어요";
  }
}

export default function NumberGamePage() {
  const [grid, setGrid] = useState<(number | null)[]>(createGrid);
  const [currentNumber, setCurrentNumber] = useState(1);
  // 시각은 모두 performance.now() 기준
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [resultMs, setResultMs] = useState<number | null>(null);
  const [save, setSave] = useState<SaveState>({ status: "saving" });
  // 방금 터뜨린 칸과 잘못 누른 칸 (여기에만 효과를 준다)
  const [popped, setPopped] = useState<{ index: number; id: number } | null>(null);
  const [missed, setMissed] = useState<{ index: number; id: number } | null>(null);
  const [best, setBest] = useState(readBest);
  // 내 최고 기록과의 차이(ms). 음수면 앞서고 있다
  const [gap, setGap] = useState<number | null>(null);
  const [isRecord, setIsRecord] = useState(false);
  const splitsRef = useRef<number[]>([]);
  // 다시 그려지기 전에 들어온 다음 탭도 맞게 처리하도록 최신 번호를 따로 든다
  const nextRef = useRef(1);
  const gridRef = useRef(grid);
  const startRef = useRef(0);
  const burstRef = useRef<BurstHandle>(null);

  const [nickname, setNickname] = useState("");
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [showRanking, setShowRanking] = useState(false);
  // 판 번호. 다시하기를 누른 뒤 도착한 이전 판의 저장 결과를 버린다
  const roundRef = useRef(0);

  const isFinished = resultMs !== null;
  const isPlaying = startedAt !== null && !isFinished;

  const initializeGame = () => {
    roundRef.current++;
    const fresh = createGrid();
    gridRef.current = fresh;
    nextRef.current = 1;
    splitsRef.current = [];
    setGrid(fresh);
    setCurrentNumber(1);
    setStartedAt(null);
    setResultMs(null);
    setPopped(null);
    setMissed(null);
    setGap(null);
    setIsRecord(false);
  };

  const saveScore = async (ms: number) => {
    const round = roundRef.current;
    setSave({ status: "saving" });

    let result: SpeedSaveResult;
    try {
      result = await recordSpeedScore(ms, nickname.trim() || "NONAME");
    } catch (err) {
      console.error("[Speed] failed to save score", err);
      result = { status: "failed" };
    }
    if (round === roundRef.current) setSave(result);
  };

  const onChangeNickname = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setNickname(value);
    setNicknameError(validateNickname(value));
  };

  // 닉네임이 유효해야 시작할 수 있다 (반사신경과 같은 방식)
  const locked = !!validateNickname(nickname) && !isPlaying && !isFinished;

  /** 마우스와 손가락은 누르는 순간, 키보드는 click 으로 들어온다 */
  const handlePress = (e: SyntheticEvent<HTMLButtonElement>, index: number) => {
    const number = nextRef.current;
    const value = gridRef.current[index];
    if (locked || value === null || number > MAX_NUMBER) return;
    if (value !== number) {
      vibrate(25);
      setMissed((prev) => ({ index, id: (prev?.id ?? 0) + 1 }));
      return;
    }

    // 첫 번호를 누른 순간부터 잰다
    const pressedAt = eventTime(e);
    if (number === 1) {
      startRef.current = pressedAt;
      setStartedAt(pressedAt);
    }
    const elapsed = Math.round(pressedAt - startRef.current);
    splitsRef.current.push(elapsed);
    if (best && number > 1) setGap(elapsed - best.splits[number - 1]);

    // 33~48 은 빈 자리가 된다
    const after = number + GRID_SIZE;
    const newGrid = [...gridRef.current];
    newGrid[index] = after <= MAX_NUMBER ? after : null;
    gridRef.current = newGrid;
    nextRef.current = number + 1;
    setGrid(newGrid);
    setCurrentNumber(number + 1);
    setPopped((prev) => ({ index, id: (prev?.id ?? 0) + 1 }));

    vibrate(number % GRID_SIZE === 0 ? [20, 30, 40] : 12);
    const box = e.currentTarget.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    burstRef.current?.burst(x, y, "#38bdf8", 10, 240, 0.35);
    burstRef.current?.ring(x, y, "#7dd3fc", box.width * 1.6);

    if (number === MAX_NUMBER) finish(elapsed, e.currentTarget.parentElement);
  };

  const finish = (ms: number, board: HTMLElement | null) => {
    setResultMs(ms);
    saveScore(ms);
    if (!best || ms < best.ms) {
      const record = { ms, splits: splitsRef.current };
      setBest(record);
      writeBest(record);
      setIsRecord(true);
    }
    vibrate([30, 40, 30, 40, 120]);
    // 다 터진 판 전체에서 한 번 더 터진다
    for (const cell of board?.children ?? []) {
      const box = cell.getBoundingClientRect();
      const color = ["#38bdf8", "#facc15", "#f472b6", "#4ade80"][Math.floor(Math.random() * 4)];
      burstRef.current?.burst(box.left + box.width / 2, box.top + box.height / 2, color, 12, 380, 0.9);
    }
  };

  if (showRanking) {
    return (
      <GameLayout title="1 to 48">
        <div className="flex flex-col">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-100">
              🏆 1 to 48 랭킹 (상위 10개)
            </h2>
            <button
              onClick={() => setShowRanking(false)}
              className="rounded-md border border-slate-600 bg-slate-800 px-3 py-1.5 text-[12px] text-slate-100 transition hover:bg-slate-700"
            >
              닫기
            </button>
          </div>
          <SpeedLeaderboardPanel />
        </div>
      </GameLayout>
    );
  }

  return (
    <GameLayout title="1 to 48">
      <div className="relative -m-4 flex min-h-[calc(100dvh-3rem)] flex-col gap-2 px-4 py-3">
        <BurstCanvas ref={burstRef} />
        {/* 닉네임 + 랭킹 버튼 */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <label className="min-w-0 text-[11px] text-slate-300">
              닉네임 (한글/영문 {NICKNAME_MAX}자 이하)
            </label>
            {nicknameError && (
              <span className="ml-2 whitespace-nowrap text-[11px] text-red-400">
                {nicknameError}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={nickname}
              onChange={onChangeNickname}
              // 결과 카드에 저장한 닉네임이 그대로 보이도록 끝난 뒤에도 잠근다
              disabled={isPlaying || isFinished}
              // min-w-0: 없으면 input 의 기본 min-content 폭 때문에 좁은 화면에서 행이 넘친다
              className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-500 disabled:opacity-60"
              maxLength={NICKNAME_MAX}
              placeholder="닉네임을 입력하세요"
            />
            <button
              onClick={() => setShowRanking(true)}
              className="shrink-0 whitespace-nowrap rounded-md bg-yellow-500 px-3 py-2 text-sm font-semibold text-black transition-colors hover:bg-yellow-600"
            >
              🏆 랭킹 보기
            </button>
          </div>
        </div>

        {/* 상태 표시 */}
        <div className="flex items-center justify-between">
          <div className="text-2xl font-bold text-strong">
            {isFinished ? "완료!" : `다음: ${currentNumber}`}
          </div>
          {/* 내 최고 기록보다 얼마나 앞서고 있는지 */}
          {best && gap !== null && (
            <div
              className={`rounded-full px-2.5 py-1 text-sm font-bold tabular-nums text-white ${
                gap <= 0 ? "bg-emerald-600" : "bg-rose-600"
              }`}
            >
              {gap <= 0 ? "▲" : "▼"} {(Math.abs(gap) / 1000).toFixed(2)}
            </div>
          )}
          <div className="text-2xl font-bold tabular-nums text-amber-500">
            {isPlaying ? (
              <RunningTime startedAt={startedAt} />
            ) : (
              formatTime(resultMs ?? 0)
            )}
          </div>
        </div>

        {/* 그리드. 다 터뜨리면 빈 판 위에 결과가 뜬다 */}
        <div className="relative flex flex-1 items-center justify-center">
          {resultMs !== null && (
            <div className="absolute inset-x-3 inset-y-0 z-10 flex items-center">
          <div className="animate-bounce-in w-full rounded-2xl bg-gradient-to-r from-purple-600 to-blue-600 p-5">
            {/* 유채색 배경 위이므로 흰 글자 고정 */}
            <div className="text-center text-white">
              <div className="mb-1 text-2xl font-bold">🎉 클리어!</div>
              <div className="mb-1 text-4xl font-bold">
                {formatTime(resultMs)}
              </div>
              <div className="mb-1 text-sm font-bold">
                {isRecord ? "🎖️ 내 최고 기록!" : best && `내 최고 ${formatTime(best.ms)}`}
              </div>
              <div className="text-xs text-white/80">
                {nickname.trim() || "NONAME"} · {saveMessage(save)}
              </div>
            </div>
          </div>
            </div>
          )}
          <div
            className={`grid w-full max-w-md grid-cols-4 gap-3 transition-opacity ${
              locked ? "pointer-events-none opacity-40" : ""
            }`}
          >
            {grid.map((value, index) => (
              <button
                key={index}
                onPointerDown={(e) => {
                  if (e.button === 0) handlePress(e, index);
                }}
                onClick={(e) => {
                  if (e.detail === 0) handlePress(e, index);
                }}
                disabled={locked}
                aria-label={value === null ? "터진 칸" : String(value)}
                className="relative aspect-square touch-manipulation select-none rounded-full"
              >
                {/* 터진 비닐. 공기 방울이 빠지면 이 자국만 남는다 */}
                <span className="absolute inset-[8%] rounded-full border-2 border-dashed border-sky-500/40 bg-sky-500/10" />
                {/* 찾아야 할 번호를 미리 칠하면 눈으로 찾을 필요가 없어져서 게임이 안 된다.
                    그래서 남은 방울은 모두 같은 색으로 둔다. */}
                {value !== null && (
                  <span
                    key={`${value}-${missed?.index === index ? missed.id : 0}`}
                    className={`absolute inset-0 grid place-items-center rounded-full bg-[radial-gradient(circle_at_32%_26%,#bae6fd_0%,#38bdf8_24%,#0369a1_72%,#075985_100%)] text-[clamp(1.3rem,7vw,1.8rem)] font-black text-white ${
                      missed?.index === index ? "animate-bubble-no" : popped?.index === index ? "animate-bubble-in" : ""
                    }`}
                  >
                    {value}
                  </span>
                )}
                {popped?.index === index && (
                  <span
                    key={popped.id}
                    className="animate-pop-word pointer-events-none absolute inset-x-0 -top-2 z-10 text-center text-sm font-black text-amber-500"
                  >
                    뽁!
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        <div className="text-center text-sm text-slate-400">
            {isFinished
              ? "다시하기를 누르면 새 판이 깔립니다"
              : locked
              ? "닉네임을 입력하면 시작할 수 있어요"
              : isPlaying
              ? "순서대로 뽁뽁 터뜨리세요!"
              : "1번 방울을 터뜨리면 시작합니다"}
          </div>

        {/* 다시하기 버튼 */}
        <button
          onClick={initializeGame}
          className="rounded-xl bg-slate-700 py-4 font-bold text-strong transition-colors hover:bg-slate-600"
        >
          다시하기
        </button>
      </div>
    </GameLayout>
  );
}
