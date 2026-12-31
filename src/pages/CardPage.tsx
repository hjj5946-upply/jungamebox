import { useEffect, useRef, useState } from "react";
import { ChevronUp, X } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import CardStage, { type CardStageHandle, type Phase } from "../components/cards/CardStage";
import { cardName, cardTier, createDeck, DECK_SIZE, SUITS, type Card } from "../components/cards/cards";

const TAP_GUARD_MS = 600; // 마지막 카드를 넘기며 연달아 누른 탭이 "새로 섞기"에 들어가지 않게
const FAN_SIZE = 9; // 부채꼴로 보여 주는 최근 카드 수
const PEEK_TEXT = ["카드를 천천히 밀어 들춰 보세요", "살살… 조금만 더…", "이제 넘어가요!"];

function MiniCard({ card }: { card: Card }) {
  const suit = SUITS[card.suit];
  return (
    <span
      role="img"
      aria-label={cardName(card)}
      className={`flex h-14 w-10 flex-col items-center justify-center gap-0.5 rounded-md border border-zinc-300 bg-white font-bold leading-none shadow-sm ${
        suit.red ? "text-red-600" : "text-black"
      }`}
    >
      <span>{card.value}</span>
      <svg viewBox="0 0 100 100" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d={suit.path} />
      </svg>
    </span>
  );
}

export default function CardPage() {
  const stageRef = useRef<CardStageHandle>(null);
  const upAtRef = useRef(0); // 카드가 다 펼쳐진 시각
  const [round, setRound] = useState(() => ({ id: 0, deck: createDeck() }));
  // 다 펼쳐진 카드 수. 넘어가는 도중에는 늘지 않아 결과가 먼저 보이지 않는다
  const [opened, setOpened] = useState(0);
  const [phase, setPhase] = useState<Phase>("deal");
  const [peek, setPeek] = useState(0);
  const [listOpen, setListOpen] = useState(false);

  const showing = phase === "up" || phase === "leaving";
  const current = showing && opened > 0 ? round.deck[opened - 1] : null;
  const drawn = round.deck.slice(0, opened);
  // 펼쳐 둔 카드는 치운 뒤에 부채에 들어간다
  const fan = drawn.slice(0, current ? -1 : undefined).slice(-FAN_SIZE);
  const finished = opened === DECK_SIZE;

  useEffect(() => {
    if (!listOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setListOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [listOpen]);

  const reset = () => {
    setRound((prev) => ({ id: prev.id + 1, deck: createDeck() }));
    setOpened(0);
    setPhase("deal");
    setPeek(0);
    setListOpen(false);
  };

  const handlePhase = (next: Phase) => {
    if (next === "up") upAtRef.current = performance.now();
    setPhase(next);
  };
  const resetGuarded = () => {
    if (performance.now() - upAtRef.current > TAP_GUARD_MS) reset();
  };

  const main = finished
    ? { label: "새로 섞기", run: resetGuarded, on: phase === "up" }
    : showing
      ? { label: "다음 카드", run: () => stageRef.current?.next(), on: phase === "up" }
      : { label: "바로 뒤집기", run: () => stageRef.current?.open(), on: phase === "down" };

  return (
    <GameLayout title="카드뽑기">
      {/* -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
      <div className="relative -m-4 flex h-[calc(100dvh-3rem)] min-h-[26rem] select-none flex-col overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-3">
          <p className="text-sm font-semibold text-slate-400">
            남은 카드 <span className="text-lg font-extrabold tabular-nums text-strong">{DECK_SIZE - opened}</span>장
          </p>
          <button
            onClick={reset}
            disabled={opened === 0}
            className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-bold text-slate-300 transition hover:bg-slate-700 disabled:opacity-40"
          >
            새로 섞기
          </button>
        </div>

        <CardStage
          key={round.id}
          ref={stageRef}
          deck={round.deck}
          onPhase={handlePhase}
          onOpened={() => setOpened((n) => n + 1)}
          onPeek={setPeek}
        />

        <div className="pointer-events-none relative z-20 flex h-14 items-center justify-center px-4 text-center" aria-live="polite">
          {current && phase === "up" ? (
            <p
              key={current.id}
              className={`animate-forge-pop text-3xl font-extrabold ${cardTier(current) === 0 ? "text-strong" : "text-amber-500"}`}
            >
              {cardName(current)}
              {cardTier(current) === 2 && "!"}
            </p>
          ) : (
            phase === "down" && (
              <p className={peek === 2 ? "text-lg font-extrabold text-amber-500" : "text-slate-400"}>{PEEK_TEXT[peek]}</p>
            )
          )}
        </div>

        <button
          onClick={() => setListOpen(true)}
          disabled={opened === 0}
          aria-label="뽑은 카드 모두 보기"
          className="relative z-20 h-20 w-full"
        >
          {fan.length === 0 ? (
            <span className="text-sm text-slate-500">뽑은 카드가 여기에 모여요</span>
          ) : (
            <>
              {fan.map((card, i) => {
                const off = i - (fan.length - 1) / 2;
                return (
                  <span
                    key={card.id}
                    className="absolute left-1/2 top-1 -ml-5 transition-transform duration-200"
                    style={{ transform: `translate(${off * 25}px, ${off * off * 1.1}px) rotate(${off * 5}deg)` }}
                  >
                    <MiniCard card={card} />
                  </span>
                );
              })}
              <ChevronUp size={18} className="absolute right-3 top-6 text-slate-400" />
            </>
          )}
        </button>

        <div className="relative z-20 px-4 pb-4 pt-1">
          <button
            onClick={main.run}
            disabled={!main.on}
            className="h-14 w-full rounded-2xl bg-rose-700 text-xl font-extrabold text-white transition hover:bg-rose-600 active:scale-95 disabled:opacity-50"
          >
            {main.label}
          </button>
        </div>

        {listOpen && (
          <div className="absolute inset-0 z-30 flex flex-col justify-end bg-black/50" onClick={() => setListOpen(false)}>
            <div
              role="dialog"
              aria-label="뽑은 카드"
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[75%] flex-col rounded-t-3xl bg-slate-800 p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <p className="font-bold text-strong">뽑은 순서대로 {opened}장</p>
                <button onClick={() => setListOpen(false)} aria-label="닫기" className="p-1 text-slate-400 hover:text-strong">
                  <X size={22} />
                </button>
              </div>
              <div className="flex flex-wrap gap-2 overflow-y-auto">
                {drawn.map((card) => (
                  <MiniCard key={card.id} card={card} />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
