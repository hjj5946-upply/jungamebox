import { useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import Confetti from "../components/Confetti";
import RaceStage, { type RacerInfo } from "../components/race/RaceStage";
import { createRace, type RaceScript } from "../components/race/race";
import { shuffle } from "../lib/shuffle";

// 선수 이미지
import stamp1 from "../assets/stamp1.webp";
import stamp2 from "../assets/stamp2.webp";
import stamp3 from "../assets/stamp3.webp";
import stamp4 from "../assets/stamp4.webp";
import stamp5 from "../assets/stamp5.webp";
import stamp6 from "../assets/stamp6.webp";
import stamp7 from "../assets/stamp7.webp";
import stamp8 from "../assets/stamp8.webp";
import stamp9 from "../assets/stamp9.webp";
import stamp10 from "../assets/stamp10.webp";

const IMAGES = [stamp1, stamp2, stamp3, stamp4, stamp5, stamp6, stamp7, stamp8, stamp9, stamp10];
const COUNTS = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const NAME_MAX = 4;
const TAP_GUARD_MS = 500;

type Round = { id: number; racers: RacerInfo[]; script: RaceScript };

// 메달 색은 장식이므로 테마와 무관하게 고정한다
const PODIUM = [
  { place: 1, height: "h-20", color: "bg-zinc-300 text-black" },
  { place: 0, height: "h-28", color: "bg-yellow-400 text-black" },
  { place: 2, height: "h-14", color: "bg-orange-400 text-black" },
];

export default function RacePage() {
  // 버튼이 바뀐 시각. 연달아 누른 탭이 새 버튼에 들어가지 않게 한다
  const switchedAtRef = useRef(-TAP_GUARD_MS);
  const [images] = useState(() => shuffle(IMAGES));
  const [count, setCount] = useState(4);
  const [names, setNames] = useState<string[]>(() => IMAGES.map(() => ""));
  const [speed, setSpeed] = useState(1);
  const [round, setRound] = useState<Round | null>(null);
  const [phase, setPhase] = useState<"race" | "result">("race");

  const tappedTooSoon = () => performance.now() - switchedAtRef.current < TAP_GUARD_MS;

  const start = () => {
    if (tappedTooSoon()) return;
    switchedAtRef.current = performance.now();
    // 이름을 비워 두면 번호로 달린다
    const racers = Array.from({ length: count }, (_, i) => ({
      name: names[i].trim() || `${i + 1}번`,
      image: images[i],
    }));
    setPhase("race");
    setRound((prev) => ({ id: (prev?.id ?? 0) + 1, racers, script: createRace(count) }));
  };

  const showResult = () => {
    switchedAtRef.current = performance.now();
    setPhase("result");
  };

  const leave = () => {
    if (tappedTooSoon()) return;
    switchedAtRef.current = performance.now();
    setRound(null);
  };

  if (round && phase === "race") {
    return (
      <GameLayout title="1빠정하기">
        {/* -m-4: GameLayout 의 안쪽 여백을 지우고 화면 끝까지 쓴다. 3rem 은 상단바 높이 */}
        <div className="-m-4 flex h-[calc(100dvh-3rem)] flex-col overflow-hidden">
          <div className="min-h-0 flex-1">
            <RaceStage
              key={round.id}
              racers={round.racers}
              script={round.script}
              speed={speed}
              onFinish={showResult}
            />
          </div>
          <div className="flex shrink-0 gap-2 p-4">
            <button
              onClick={leave}
              className="rounded-full bg-slate-800 px-4 py-2 text-sm font-semibold text-strong ring-1 ring-veil/15 transition active:scale-95"
            >
              그만하기
            </button>
            <button
              onClick={() => setSpeed((s) => (s === 1 ? 2 : 1))}
              aria-pressed={speed === 2}
              className={`rounded-full px-4 py-2 text-sm font-semibold ring-1 transition active:scale-95 ${
                speed === 2 ? "bg-amber-400 text-black ring-amber-300" : "bg-slate-800 text-strong ring-veil/15"
              }`}
            >
              2배속
            </button>
          </div>
        </div>
      </GameLayout>
    );
  }

  if (round) {
    const { racers, script } = round;
    const { order, tracks } = script;
    const gapOf = (rank: number) => tracks[order[rank]].finish - tracks[order[0]].finish;
    const isLast = (rank: number) => rank === order.length - 1;

    return (
      <GameLayout title="1빠정하기">
        {/* 색종이가 이름과 순위를 가리지 않게 글자 뒤에서 날린다 */}
        <div className="relative isolate z-0">
          <Confetti run duration={1600} />
        </div>
        <div className="relative z-10 flex flex-col gap-4">
          <div className="flex items-end justify-center gap-2 pt-2">
            {PODIUM.filter(({ place }) => place < order.length).map(({ place, height, color }) => {
              const racer = racers[order[place]];
              return (
                <div key={place} className="flex min-w-0 flex-1 flex-col items-center">
                  <img
                    src={racer.image}
                    alt=""
                    className={`object-contain ${place === 0 ? "h-24 w-24 animate-bounce" : "h-16 w-16"}`}
                  />
                  <p className={`mt-1 w-full truncate text-center font-extrabold text-strong ${place === 0 ? "text-2xl" : "text-base"}`}>
                    {racer.name}
                  </p>
                  <div className={`mt-2 flex w-full items-center justify-center rounded-t-xl text-3xl font-extrabold ${height} ${color}`}>
                    {place + 1}
                  </div>
                </div>
              );
            })}
          </div>

          <ol className="space-y-2">
            {order.map((i, rank) => (
              <li key={i} className="flex items-center gap-3 rounded-xl bg-slate-800 px-3 py-2">
                <span className="w-6 text-center text-lg font-extrabold tabular-nums text-strong">{rank + 1}</span>
                <img src={racers[i].image} alt="" className="h-9 w-9 shrink-0 object-contain" />
                <span className="min-w-0 flex-1 truncate font-bold text-strong">{racers[i].name}</span>
                {isLast(rank) && <span className="shrink-0 text-xs font-bold text-rose-500">응 너 꼴찌 ㅋㅋ</span>}
                <span className="shrink-0 text-xs tabular-nums text-slate-400">
                  {rank === 0 ? `${tracks[i].finish.toFixed(2)}초` : `+${gapOf(rank).toFixed(2)}`}
                </span>
              </li>
            ))}
          </ol>

          <div className="flex gap-2">
            <button onClick={leave} className="flex-1 rounded-2xl bg-slate-700 py-4 font-bold text-strong transition active:scale-95">
              참가자 바꾸기
            </button>
            <button onClick={start} className="flex-1 rounded-2xl bg-blue-600 py-4 font-bold text-white transition active:scale-95">
              한 번 더
            </button>
          </div>
        </div>
      </GameLayout>
    );
  }

  return (
    <GameLayout title="1빠정하기">
      <div className="flex flex-col gap-4">
        <div>
          <p className="mb-2 px-1 text-sm font-semibold text-slate-400">몇 명이 달릴까요?</p>
          <div className="grid grid-cols-9 gap-1">
            {COUNTS.map((n) => (
              <button
                key={n}
                onClick={() => setCount(n)}
                aria-pressed={count === n}
                aria-label={`${n}명`}
                className={`rounded-lg py-3 font-bold tabular-nums transition-colors ${
                  count === n ? "bg-blue-600 text-white" : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {names.slice(0, count).map((name, i) => (
            <label key={i} className="flex min-w-0 items-center gap-2 rounded-xl bg-slate-800 p-2">
              <img src={images[i]} alt="" className="h-10 w-10 shrink-0 object-contain" />
              <input
                value={name}
                onChange={(e) => {
                  const value = e.target.value;
                  setNames((prev) => prev.map((n, k) => (k === i ? value : n)));
                }}
                placeholder={`${i + 1}번`}
                aria-label={`${i + 1}번 참가자 이름`}
                maxLength={NAME_MAX}
                className="w-full min-w-0 rounded-lg bg-slate-900 px-2 py-2 text-base font-medium text-strong placeholder-slate-500"
              />
            </label>
          ))}
        </div>

        <button
          onClick={start}
          className="rounded-2xl bg-gradient-to-r from-blue-600 to-violet-600 py-4 text-lg font-bold text-white shadow-lg transition active:scale-95"
        >
          출발!
        </button>
      </div>
    </GameLayout>
  );
}
