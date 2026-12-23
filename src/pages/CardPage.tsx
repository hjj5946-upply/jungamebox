import { useEffect, useLayoutEffect, useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import { gsap } from "gsap";

type CardSuit = "♠" | "♥" | "♦" | "♣";
type CardValue = "A" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K";

type Card = {
  id: number;
  suit: CardSuit;
  value: CardValue;
  color: "black" | "red";
};

const suits: CardSuit[] = ["♠", "♥", "♦", "♣"];
const values: CardValue[] = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];

const createDeck = (): Card[] => {
  const deck: Card[] = [];
  let id = 0;
  suits.forEach((suit) => {
    values.forEach((value) => {
      deck.push({
        id: id++,
        suit,
        value,
        color: suit === "♥" || suit === "♦" ? "red" : "black",
      });
    });
  });
  return deck;
};

export default function CardPage() {
  const [deck, setDeck] = useState<Card[]>(createDeck);
  const [drawnCards, setDrawnCards] = useState<Card[]>([]);
  const [currentCard, setCurrentCard] = useState<Card | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  
  const cardRef = useRef<HTMLDivElement>(null);
  const exitTweenRef = useRef<gsap.core.Tween | null>(null);

  const lastDrawn = drawnCards[drawnCards.length - 1];

  // 페이지를 떠나면 퇴장 애니메이션 정리
  useEffect(() => () => {
    exitTweenRef.current?.kill();
  }, []);

  // 새 카드가 그려진 뒤 등장 애니메이션 (날아오면서 뒤집기)
  // opacity 는 쓰지 않는다. 1보다 작으면 3D 가 평면으로 합쳐져 뒷면이 보이지 않는다.
  useLayoutEffect(() => {
    if (!currentCard) return;
    const tween = gsap.fromTo(cardRef.current,
      { x: -420, rotationY: 180, rotation: -20, transformPerspective: 1000 },
      {
        x: 0,
        rotationY: 0,
        rotation: 0,
        duration: 0.6,
        ease: "back.out(1.2)",
        onComplete: () => {
          // 다 뒤집힌 뒤에 기록해야 결과가 먼저 보이지 않는다
          setDeck((prev) => prev.filter((c) => c.id !== currentCard.id));
          setDrawnCards((prev) => [...prev, currentCard]);
          setIsDrawing(false);
        },
      }
    );
    return () => {
      tween.kill();
    };
  }, [currentCard]);

  // 카드 뽑기
  const drawCard = () => {
    if (isDrawing || deck.length === 0) return;

    setIsDrawing(true);
    const drawn = deck[Math.floor(Math.random() * deck.length)];

    if (!currentCard) {
      setCurrentCard(drawn);
      return;
    }

    // 기존 카드를 먼저 날려보낸 뒤 새 카드를 등장시킨다
    exitTweenRef.current = gsap.to(cardRef.current, {
      x: 200,
      opacity: 0,
      rotation: 20,
      duration: 0.3,
      onComplete: () => setCurrentCard(drawn),
    });
  };

  const reset = () => {
    // 뽑는 도중이면 예약된 카드가 뒤늦게 나타나지 않게 취소
    exitTweenRef.current?.kill();
    setDeck(createDeck());
    setDrawnCards([]);
    setCurrentCard(null);
    setIsDrawing(false);
  };

  return (
    <GameLayout title="카드뽑기">
      {/* 카드가 화면 끝에서 드나들도록 좌우 여백(p-4)까지 넓혀서 자른다. 세로는 main 이 스크롤한다. */}
      <div className="-mx-4 flex min-h-full flex-col gap-6 overflow-x-clip px-8 py-4">
        
        {/* 카드 표시 영역 */}
        <div className="flex-1 flex flex-col items-center justify-center">
          <div className="relative w-64 h-96 min-h-[384px]">
            {/* 카드 뒷면 (덱 쌓여있는 연출) */}
            {!currentCard && !isDrawing && (
              <div
                onClick={drawCard}
                className="absolute inset-0 bg-gradient-to-br from-indigo-600 via-blue-700 to-blue-900 rounded-2xl border-4 border-veil/20 shadow-[0_20px_50px_rgba(0,0,0,0.5)] flex flex-col items-center justify-center cursor-pointer hover:scale-105 transition-transform group"
              >
                <div className="w-full h-full border-2 border-veil/10 m-2 rounded-xl flex items-center justify-center">
                  <span className="text-6xl group-hover:scale-125 transition-transform">🃏</span>
                </div>
                <div className="absolute bottom-6 text-blue-200 font-bold tracking-widest text-sm uppercase">Tap to Draw</div>
              </div>
            )}

            {/* 뽑힌 카드 (앞면 + 뒷면) */}
            {currentCard && (
              <div
                key={currentCard.id}
                ref={cardRef}
                className="absolute inset-0 [transform-style:preserve-3d]"
              >
                <div className="absolute inset-0 rounded-2xl border-4 border-white/20 bg-gradient-to-br from-indigo-600 via-blue-700 to-blue-900 flex items-center justify-center text-6xl [backface-visibility:hidden] [transform:rotateY(180deg)]">
                  🃏
                </div>
                <div className="absolute inset-0 bg-white rounded-2xl border-[6px] border-zinc-900 shadow-2xl p-6 [backface-visibility:hidden]">
                  <div className="h-full flex flex-col justify-between border-2 border-zinc-100 rounded-lg p-2">
                    <div className={`flex flex-col items-start leading-none ${currentCard.color === "red" ? "text-red-600" : "text-black"}`}>
                      <span className="text-5xl font-black">{currentCard.value}</span>
                      <span className="text-3xl ml-1">{currentCard.suit}</span>
                    </div>

                    <div className={`text-center text-9xl ${currentCard.color === "red" ? "text-red-600" : "text-black"}`}>
                      {currentCard.suit}
                    </div>

                    <div className={`flex flex-col items-start leading-none rotate-180 ${currentCard.color === "red" ? "text-red-600" : "text-black"}`}>
                      <span className="text-5xl font-black">{currentCard.value}</span>
                      <span className="text-3xl ml-1">{currentCard.suit}</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* 하단 정보 및 컨트롤 */}
        <div className="bg-slate-800/50 p-6 rounded-3xl border border-slate-700 backdrop-blur-sm space-y-4">
          <div className="flex justify-between items-center px-2">
            <div className="text-slate-400 font-medium">
              Remaining: <span className="text-blue-400 font-bold text-xl ml-1">{deck.length}</span>
            </div>
            {lastDrawn && (
              <div className="bg-blue-600/20 px-3 py-1 rounded-full border border-blue-500/30">
                <span className="text-blue-400 font-bold">Last: {lastDrawn.suit}{lastDrawn.value}</span>
              </div>
            )}
          </div>

          <div className="flex gap-3">
            <button
              onClick={drawCard}
              disabled={isDrawing || deck.length === 0}
              className="flex-[2] py-4 bg-gradient-to-r from-green-600 to-emerald-700 hover:from-green-500 hover:to-emerald-600 text-white font-black text-xl rounded-2xl shadow-lg disabled:opacity-30 transition-all active:scale-95"
            >
              {isDrawing ? "DRAWING..." : "다음 카드 뽑기"}
            </button>
            <button
              onClick={reset}
              className="flex-1 py-4 bg-slate-700 hover:bg-slate-600 text-strong font-bold rounded-2xl transition-all"
            >
              리셋
            </button>
          </div>

          {/* 히스토리 */}
          {drawnCards.length > 0 && (
            <div className="mt-4">
              <div className="text-slate-500 text-xs font-bold uppercase tracking-wider mb-2 px-1">History</div>
              <div className="flex gap-2 overflow-x-auto pb-2">
                {drawnCards.slice().reverse().map((card, idx) => (
                  <div 
                    key={card.id} 
                    className={`flex-shrink-0 w-10 h-14 rounded-md border flex flex-col items-center justify-center text-xs font-bold ${idx === 0 ? 'bg-yellow-400 border-yellow-500 text-black' : 'bg-slate-900 border-slate-700 text-strong'}`}
                  >
                    <span className={card.color === "red" && idx !== 0 ? "text-red-500" : ""}>{card.suit}</span>
                    <span>{card.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </GameLayout>
  );
}
