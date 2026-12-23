import { useState, useEffect, useRef, type ChangeEvent, type MouseEvent } from "react";
import GameLayout from "../layouts/GameLayout";
import SpeedLeaderboardPanel from "../components/SpeedLeaderboardPanel";
import { recordSpeedScore, type SpeedSaveResult } from "../lib/speedrun";
import { validateNickname, NICKNAME_MAX } from "../lib/nickname";
import { eventTime } from "../lib/eventTime";
import { shuffle } from "../lib/shuffle";

const FLASH_MS = 220; // 정답을 눌렀을 때 효과가 유지되는 시간
const GRID_SIZE = 16;
const MAX_NUMBER = 48;

// 1~16 랜덤 배치
const createGrid = (): (number | null)[] =>
  shuffle(Array.from({ length: GRID_SIZE }, (_, i) => i + 1));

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
  // 방금 정답으로 누른 칸 (여기에만 색·효과를 준다)
  const [flashIndex, setFlashIndex] = useState<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  const [nickname, setNickname] = useState("");
  const [nicknameError, setNicknameError] = useState<string | null>(null);
  const [showRanking, setShowRanking] = useState(false);
  // 판 번호. 다시하기를 누른 뒤 도착한 이전 판의 저장 결과를 버린다
  const roundRef = useRef(0);

  const isFinished = resultMs !== null;
  const isPlaying = startedAt !== null && !isFinished;

  useEffect(
    () => () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    },
    []
  );

  const initializeGame = () => {
    roundRef.current++;
    setGrid(createGrid());
    setCurrentNumber(1);
    setStartedAt(null);
    setResultMs(null);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    setFlashIndex(null);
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

  const handleNumberClick = (
    e: MouseEvent<HTMLButtonElement>,
    index: number,
    value: number | null
  ) => {
    if (value !== currentNumber) return;
    if (locked) return;

    // 정답을 눌렀을 때만 그 칸에 색과 효과를 낸다
    setFlashIndex(index);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(
      () => setFlashIndex(null),
      FLASH_MS
    );

    // 첫 클릭 시 타이머 시작
    const pressedAt = eventTime(e);
    if (currentNumber === 1) setStartedAt(pressedAt);

    const newGrid = [...grid];
    const nextNumber = currentNumber + GRID_SIZE;

    if (nextNumber <= MAX_NUMBER) {
      // 다음 번호로 교체
      newGrid[index] = nextNumber;
    } else {
      // 33~48은 사라짐
      newGrid[index] = null;
    }

    setGrid(newGrid);
    setCurrentNumber(currentNumber + 1);

    // 게임 종료 (48까지 완료)
    if (currentNumber === MAX_NUMBER && startedAt !== null) {
      const ms = Math.round(pressedAt - startedAt);
      setResultMs(ms);
      saveScore(ms);
    }
  };

  /* 찾아야 할 번호를 미리 칠하면 눈으로 찾을 필요가 없어져서 게임이 안 된다.
   * 그래서 남은 칸은 전부 같은 색으로 두고, 방금 정답으로 누른 칸에만
   * 색과 효과(확대 + 링)를 준다. */
  const getButtonColor = (value: number | null, index: number) => {
    if (index === flashIndex) {
      return "bg-emerald-500 scale-110 ring-4 ring-emerald-300/50 z-10";
    }
    if (value === null) return "bg-slate-800";
    return "bg-blue-600";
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
      <div className="flex h-full flex-col gap-3 py-2">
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
          <div className="text-2xl font-bold tabular-nums text-amber-500">
            {isPlaying ? (
              <RunningTime startedAt={startedAt} />
            ) : (
              formatTime(resultMs ?? 0)
            )}
          </div>
        </div>

        {/* 그리드 */}
        <div className="flex flex-1 items-center justify-center">
          <div
            className={`grid w-full max-w-md grid-cols-4 gap-3 transition-opacity ${
              locked ? "pointer-events-none opacity-40" : ""
            }`}
          >
            {grid.map((value, index) => (
              <button
                key={index}
                onClick={(e) => handleNumberClick(e, index, value)}
                disabled={value === null || locked}
                // relative: 확대된 칸이 옆 칸에 가리지 않도록 z-10 이 먹게 한다
                className={`relative aspect-square rounded-xl text-2xl font-bold transition-all ${getButtonColor(
                  value,
                  index
                )} text-white ${
                  value === null
                    ? "cursor-default"
                    : "cursor-pointer hover:scale-105"
                }`}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        {/* 결과 또는 안내 */}
        {resultMs !== null ? (
          <div className="rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 p-5">
            {/* 유채색 배경 위이므로 흰 글자 고정 */}
            <div className="text-center text-white">
              <div className="mb-1 text-2xl font-bold">🎉 클리어!</div>
              <div className="mb-1 text-4xl font-bold">
                {formatTime(resultMs)}
              </div>
              <div className="text-xs text-white/80">
                {nickname.trim() || "NONAME"} · {saveMessage(save)}
              </div>
            </div>
          </div>
        ) : (
          <div className="text-center text-sm text-slate-400">
            {locked
              ? "닉네임을 입력하면 시작할 수 있어요"
              : isPlaying
              ? "1부터 순서대로 누르세요!"
              : "1번을 눌러서 시작하세요"}
          </div>
        )}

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
