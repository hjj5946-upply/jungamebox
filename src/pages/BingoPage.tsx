import { useState, useEffect, useLayoutEffect, useRef, type MouseEvent } from "react";
import GameLayout from "../layouts/GameLayout";
import { gsap } from "gsap";
import { shuffle } from "../lib/shuffle";

type Cell = {
  text: string;
  checked: boolean;
};

type Mode = "number" | "custom-input" | "custom-play";

function createBoard(texts: string[]): Cell[][] {
  return Array.from({ length: 5 }, (_, r) =>
    Array.from({ length: 5 }, (_, c) => ({ text: texts[r * 5 + c], checked: false }))
  );
}

const createNumberBoard = () =>
  createBoard(shuffle(Array.from({ length: 25 }, (_, i) => String(i + 1))));

const createEmptyBoard = () => createBoard(Array(25).fill(""));

// 완성된 줄(가로 5, 세로 5, 대각선 2)을 칸 번호(행 * 5 + 열) 목록으로 반환한다
const LINES: number[][] = [
  ...[0, 1, 2, 3, 4].map((r) => [0, 1, 2, 3, 4].map((c) => r * 5 + c)),
  ...[0, 1, 2, 3, 4].map((c) => [0, 1, 2, 3, 4].map((r) => r * 5 + c)),
  [0, 6, 12, 18, 24],
  [4, 8, 12, 16, 20],
];

function getCompletedLines(board: Cell[][]): number[][] {
  const cells = board.flat();
  return LINES.filter((line) => line.every((i) => cells[i].checked));
}

export default function BingoPage() {
  const [mode, setMode] = useState<Mode>("number");
  const [board, setBoard] = useState<Cell[][]>(createNumberBoard);
  // 새 판을 깔 때마다 올려서 등장 애니메이션을 다시 실행한다
  const [dealId, setDealId] = useState(0);

  const completedLines = mode === "custom-input" ? [] : getCompletedLines(board);
  const bingoCount = completedLines.length;

  const scope = useRef<HTMLDivElement>(null); // GSAP 애니메이션 범위를 지정하기 위한 참조

  // 1. 새 판이 깔릴 때 빙고판 등장 애니메이션 (GSAP)
  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from(".bingo-cell", {
        duration: 0.5,
        scale: 0,
        opacity: 0,
        stagger: 0.02,
        ease: "back.out(1.7)",
        clearProps: "transform,opacity",
      });
    }, scope);
    return () => ctx.revert();
  }, [dealId, mode]);

  // 2. 빙고 카운트 상승 시 텍스트 통통 튀는 효과 (GSAP)
  useEffect(() => {
    if (bingoCount > 0) {
      gsap.fromTo(".bingo-count-display", 
        { scale: 0.5, rotation: -5 }, 
        { scale: 1, rotation: 0, duration: 0.4, ease: "elastic.out(1, 0.3)" }
      );
    }
  }, [bingoCount]);

  const initializeNumberBoard = () => {
    setBoard(createNumberBoard());
    setDealId((prev) => prev + 1);
    setMode("number");
  };

  const initializeCustomBoard = () => {
    setBoard(createEmptyBoard());
    setDealId((prev) => prev + 1);
    setMode("custom-input");
  };

  const updateCell = (row: number, col: number, patch: Partial<Cell>) => {
    setBoard((prev) =>
      prev.map((cells, r) =>
        r === row ? cells.map((cell, c) => (c === col ? { ...cell, ...patch } : cell)) : cells
      )
    );
  };

  const handleCustomTextChange = (row: number, col: number, value: string) => {
    if (value.length > 8) return;
    const filtered = value.replace(/[^a-zA-Z0-9ㄱ-ㅎㅏ-ㅣ가-힣\s]/g, "");
    
    updateCell(row, col, { text: filtered });
  };

  const startCustomGame = () => {
    const allFilled = board.every(row => row.every(cell => cell.text.trim() !== ""));
    if (!allFilled) {
      alert("모든 칸을 채워주세요!");
      return;
    }
    // 중복 체크는 시작할 때 한 번에 수행 (UX 개선)
    const allTexts = board.flat().map(c => c.text.trim());
    const uniqueTexts = new Set(allTexts);
    if (allTexts.length !== uniqueTexts.size) {
      alert("중복된 단어가 있습니다!");
      return;
    }
    setMode("custom-play");
  };

  const handleCellClick = (e: MouseEvent<HTMLButtonElement>, row: number, col: number) => {
    const checked = !board[row][col].checked;
    updateCell(row, col, { checked });

    // 클릭한 칸만 살짝 눌렸다 돌아오는 효과 (GSAP)
    // 끝나면 인라인 transform 을 지워 체크 상태의 크기(scale-95) 클래스가 적용되게 한다
    gsap.fromTo(e.currentTarget,
      { scale: 0.85 },
      { scale: checked ? 0.95 : 1, duration: 0.2, ease: "power1.out", overwrite: "auto", clearProps: "transform" }
    );
  };

  const isInCompletedLine = (row: number, col: number) =>
    completedLines.some((line) => line.includes(row * 5 + col));

  return (
    <GameLayout title="빙고">
      <div ref={scope} className="flex flex-col h-full gap-6 py-4">
        {/* 빙고 카운트 */}
        {mode !== "custom-input" && (
          <div className="text-center">
            <div className="bingo-count-display text-strong text-4xl font-bold mb-2 whitespace-nowrap">
              {bingoCount > 0 && <span className="inline-block mr-2">🎉</span>}
              {bingoCount} BINGO
              {bingoCount > 0 && <span className="inline-block ml-2">🎉</span>}
            </div>
            {bingoCount >= 5 && (
              <div className="text-amber-500 text-xl font-bold animate-pulse">
                🏆 5빙고 달성! 🏆
              </div>
            )}
          </div>
        )}

        {/* 커스텀 모드 설명 */}
        {mode === "custom-input" && (
          <div className="text-center">
            <h2 className="text-strong text-xl font-bold">나만의 단어 빙고 만들기</h2>
            <p className="text-slate-400 text-sm mt-1">(최대 8글자, 중복 없이 입력하세요)</p>
          </div>
        )}

        {/* 빙고판 구역 */}
        <div className="flex-1 flex items-center justify-center overflow-auto px-4">
          <div className="grid grid-cols-5 gap-2 w-full max-w-md">
            {board.map((row, rowIndex) =>
              row.map((cell, colIndex) => {
                const isCompleted = isInCompletedLine(rowIndex, colIndex);
                const cellId = `cell-${rowIndex}-${colIndex}`;
                
                if (mode === "custom-input") {
                  return (
                    <input
                      key={cellId}
                      type="text"
                      value={cell.text}
                      onChange={(e) => handleCustomTextChange(rowIndex, colIndex, e.target.value)}
                      className="bingo-cell aspect-square rounded-lg text-xs font-bold bg-slate-800 text-strong text-center border-2 border-slate-600 focus:border-blue-500 focus:outline-none p-1"
                      placeholder={`${rowIndex * 5 + colIndex + 1}`}
                    />
                  );
                }

                return (
                  <button
                    key={cellId}
                    onClick={(e) => handleCellClick(e, rowIndex, colIndex)}
                    className={`bingo-cell aspect-square rounded-lg font-bold transition-colors flex items-center justify-center ${
                      cell.checked
                        ? isCompleted
                          ? "bg-gradient-to-br from-purple-600 to-pink-600 text-white scale-95 shadow-[0_0_15px_rgba(168,85,247,0.5)]"
                          : "bg-blue-600 text-white scale-95"
                        : "bg-slate-700 text-strong hover:bg-slate-600"
                    } ${mode === "number" ? "text-xl" : "text-[10px]"}`}
                  >
                    {cell.checked ? (
                      <div className="relative w-full h-full flex items-center justify-center">
                        <div className="line-through opacity-50">{cell.text}</div>
                        <div className="absolute inset-0 flex items-center justify-center text-2xl drop-shadow-md">✓</div>
                      </div>
                    ) : (
                      <div className="break-words p-1 leading-tight">{cell.text}</div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* 하단 컨트롤 영역 */}
        <div className="space-y-4 px-4 pb-4">
          <div className="text-center text-slate-400 text-xs">
            {mode === "custom-input" ? "모든 칸을 채우고 시작하기를 누르세요" : "클릭하여 빙고를 완성하세요!"}
          </div>
          <div className="flex gap-2">
            {mode === "custom-input" ? (
              <>
                <button onClick={initializeNumberBoard} className="flex-1 py-4 bg-slate-700 hover:bg-slate-600 text-strong font-bold rounded-xl transition-all">취소</button>
                <button onClick={startCustomGame} className="flex-1 py-4 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl shadow-lg">시작하기</button>
              </>
            ) : (
              <>
                <button onClick={initializeNumberBoard} className="flex-1 py-4 bg-slate-700 hover:bg-slate-600 text-strong font-bold rounded-xl transition-all">숫자 빙고</button>
                <button onClick={initializeCustomBoard} className="flex-1 py-4 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl shadow-lg">커스텀 빙고</button>
              </>
            )}
          </div>
        </div>
      </div>
    </GameLayout>
  );
}
