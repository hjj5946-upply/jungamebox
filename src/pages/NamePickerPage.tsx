import { useMemo, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import GameLayout from "../layouts/GameLayout";
import Confetti from "../components/Confetti";
import NamePickStage, { type PickJob } from "../components/namepick/NamePickStage";
import { shuffle } from "../lib/shuffle";

const MAX_NAMES = 40;
const NAME_MAX = 10;
const MAX_PICKS = 5;
const TAP_GUARD_MS = 500;

const WIN_MESSAGES = [
  "당첨! 축하합니다!",
  "걸렸넼ㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋㅋ",
  "에~~~너가 걸림 ㅋㅋㅋ",
  "축! 당! 첨!",
  "너가 사야겠다ㅋㅋㅋ",
  "잘먹을게~~~ ㅋㅋㅋ",
  "운이 없으시네요 ㅠㅠ",
];

type Round = { winners: string[]; message: string };

export default function NamePickerPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const jobIdRef = useRef(0);
  // 뽑기와 건너뛰기 버튼은 같은 자리에서 바뀐다. 연달아 누른 탭이 바뀐 버튼에 들어가지 않게 바뀐 시각을 기억한다
  const switchedAtRef = useRef(-TAP_GUARD_MS);
  const [names, setNames] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState(""); // 넣지 못한 이름이 있는 이유
  const [picks, setPicks] = useState(1);

  /** 이미 뽑혀서 통에서 빠진 이름 */
  const [out, setOut] = useState<string[]>([]);
  const [job, setJob] = useState<PickJob | null>(null);
  const [round, setRound] = useState<Round | null>(null);
  const [revealed, setRevealed] = useState(0);

  const slips = useMemo(() => names.filter((n) => !out.includes(n)), [names, out]);
  const picking = job !== null;
  const finished = round !== null && !picking;
  const pickCount = Math.min(picks, Math.max(1, Math.min(MAX_PICKS, names.length)));

  // 결과를 치우고 뽑힌 쪽지를 모두 통에 돌려놓는다
  const clearRound = () => {
    setRound(null);
    setRevealed(0);
    setOut([]);
  };

  // 뽑는 동안에는 목록을 바꾸지 않는다 (지운 이름이 당첨되는 것을 막는다)
  const addNames = () => {
    if (picking) return;
    const next = [...names];
    // 넣지 못한 이름은 입력칸에 남기고 이유를 알린다. 조용히 빼면 빠진 채로 뽑게 된다
    const left: string[] = [];
    let reason = "";
    for (const token of input.split(",")) {
      const name = token.trim();
      if (!name) continue;
      const problem =
        name.length > NAME_MAX ? `이름은 ${NAME_MAX}자까지 넣을 수 있어요`
        : next.includes(name) ? `"${name}" 이름이 이미 있어요. 구분되게 적어 주세요`
        : next.length >= MAX_NAMES ? `${MAX_NAMES}명까지 넣을 수 있어요`
        : "";
      if (problem) {
        left.push(name);
        reason ||= problem;
      } else next.push(name);
    }
    setInput(left.join(", "));
    setNotice(reason);
    if (next.length > names.length) {
      setNames(next);
      clearRound();
    }
    // 추가되지 않았더라도 포커스는 유지한다 (모바일 키보드가 닫히지 않게)
    inputRef.current?.focus();
  };

  const removeName = (name: string) => {
    setNames(names.filter((n) => n !== name));
    setNotice("");
    clearRound();
  };

  const tappedTooSoon = () => performance.now() - switchedAtRef.current < TAP_GUARD_MS;

  const draw = (from: string[]) => {
    if (picking || from.length === 0 || tappedTooSoon()) return;
    switchedAtRef.current = performance.now();
    setNotice("");
    // 당첨자는 연출과 상관없이 여기서 고르게 정한다
    const winners = shuffle(from).slice(0, pickCount);
    setOut(names.filter((n) => !from.includes(n)));
    setRevealed(0);
    setRound({ winners, message: WIN_MESSAGES[Math.floor(Math.random() * WIN_MESSAGES.length)] });
    setJob({ id: ++jobIdRef.current, winners });
    inputRef.current?.blur();
  };

  const finish = () => {
    if (!round) return;
    switchedAtRef.current = performance.now();
    setRevealed(round.winners.length);
    setOut((prev) => [...prev, ...round.winners]);
    setJob(null);
  };

  return (
    <GameLayout title="제비뽑기">
      <div className="flex flex-col gap-3">
        <div className="relative z-10 flex gap-2">
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setNotice("");
            }}
            onKeyDown={(e) => {
              // 한글 조합 중의 Enter 는 글자 확정이므로 무시한다
              if (e.key === "Enter" && !e.nativeEvent.isComposing) addNames();
            }}
            placeholder="이름 (예: 민수, 지은)"
            // text-base: 16px 미만이면 iOS Safari 가 포커스 시 화면을 확대해 버린다
            className="min-w-0 flex-1 rounded-xl bg-slate-800 px-4 py-3 text-base text-strong placeholder-slate-500"
          />
          <button
            // 버튼을 눌러도 input 이 포커스를 잃지 않게 한다 (모바일 키보드 유지)
            onMouseDown={(e) => e.preventDefault()}
            onClick={addNames}
            disabled={picking || !input.trim() || names.length >= MAX_NAMES}
            className="shrink-0 rounded-xl bg-blue-600 px-5 font-bold text-white transition-colors hover:bg-blue-700 disabled:opacity-50"
          >
            추가
          </button>
        </div>

        {/* 높이를 고정해 이름을 넣어도 통이 움직이지 않게 한다 */}
        {names.length === 0 ? (
          <p className="flex h-[4.5rem] items-center justify-center text-sm text-slate-400">
            이름을 넣으면 쪽지가 통에 떨어져요
          </p>
        ) : (
          <div className="flex h-[4.5rem] items-start gap-2">
            <ul className="no-scrollbar flex max-h-full min-w-0 flex-1 flex-wrap gap-1.5 overflow-y-auto p-px">
              {names.map((name) => (
                <li
                  key={name}
                  className={`flex max-w-full items-center rounded-full bg-slate-800 pl-3 text-sm font-medium text-strong ring-1 ring-veil/10 transition-opacity ${
                    out.includes(name) ? "line-through opacity-40" : ""
                  }`}
                >
                  <span className="truncate">{name}</span>
                  <button
                    onClick={() => removeName(name)}
                    disabled={picking}
                    aria-label={`${name} 삭제`}
                    className="flex h-8 w-8 shrink-0 items-center justify-center text-slate-400 hover:text-strong disabled:opacity-40"
                  >
                    <X size={15} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="flex shrink-0 flex-col items-end text-xs font-semibold text-slate-400">
              <span className="flex h-8 items-center tabular-nums">{names.length}/{MAX_NAMES}명</span>
              <button
                onClick={() => {
                  setNames([]);
                  setNotice("");
                  clearRound();
                }}
                disabled={picking}
                className="h-8 hover:text-strong disabled:opacity-40"
              >
                전체삭제
              </button>
            </div>
          </div>
        )}

        <div className="relative h-[calc(100dvh-18.5rem)] min-h-64">
          <NamePickStage slips={slips} job={job} onReveal={(i) => setRevealed(i + 1)} onDone={finish} />

          {/* 통 위에 띄워 안내가 나와도 통이 움직이지 않게 한다 */}
          <p className="pointer-events-none absolute inset-x-0 top-0 z-10 text-center text-sm font-bold text-rose-500" aria-live="polite">
            {notice}
          </p>

          {/* 결과 쪽지보다 먼저 두어 색종이가 이름을 가리지 않게 한다 */}
          <div className="pointer-events-none absolute -inset-x-4 -top-20 bottom-0">
            <Confetti run={finished} duration={2400} />
          </div>

          {round && revealed > 0 && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center pb-10">
              {/* 종이색은 테마와 상관없이 고정이라 글자도 고정색을 쓴다 */}
              <div
                key={finished ? "result" : revealed}
                className="animate-unfold pointer-events-auto relative w-full max-w-[17rem] rounded-md bg-amber-50 px-6 py-7 text-center text-zinc-900 shadow-2xl"
              >
                {finished && (
                  <button
                    onClick={clearRound}
                    aria-label="결과 닫기"
                    className="absolute right-1 top-1 flex h-10 w-10 items-center justify-center text-zinc-400 hover:text-zinc-900"
                  >
                    <X size={18} />
                  </button>
                )}
                {finished && round.winners.length > 1 ? (
                  <>
                    <p className="break-all text-sm font-semibold text-rose-600">{round.message}</p>
                    <ol className="mt-3 space-y-1.5">
                      {round.winners.map((name, i) => (
                        <li key={name} className="flex items-center justify-center gap-2 text-2xl font-extrabold">
                          <span className="text-sm font-bold text-zinc-400">{i + 1}</span>
                          <span className="break-all">{name}</span>
                        </li>
                      ))}
                    </ol>
                  </>
                ) : (
                  <>
                    <p className="break-all text-sm font-semibold text-rose-600">
                      {finished ? round.message : `${revealed}번째 당첨!`}
                    </p>
                    <p className="mt-2 break-all text-4xl font-extrabold">{round.winners[revealed - 1]}</p>
                  </>
                )}
              </div>
            </div>
          )}

        </div>

        {picking ? (
          <button
            onClick={() => {
              if (!tappedTooSoon()) finish();
            }}
            className="rounded-2xl bg-slate-700 py-3.5 text-lg font-bold text-strong transition active:scale-95"
          >
            건너뛰기
          </button>
        ) : finished ? (
          <div className="flex gap-2">
            {slips.length > 0 && (
              <button
                onClick={() => draw(slips)}
                className="flex-1 rounded-2xl bg-slate-700 py-3.5 font-bold text-strong transition active:scale-95"
              >
                빼고 다시 ({slips.length}명)
              </button>
            )}
            <button
              onClick={() => draw(names)}
              className="flex-1 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 py-3.5 font-bold text-white transition active:scale-95"
            >
              모두 넣고 다시
            </button>
          </div>
        ) : (
          <div className="flex gap-2">
            <div className="flex shrink-0 items-center rounded-2xl bg-slate-800 px-1">
              <button
                onClick={() => setPicks(pickCount - 1)}
                disabled={pickCount <= 1}
                aria-label="뽑을 인원 줄이기"
                className="flex h-11 w-9 items-center justify-center text-strong disabled:opacity-30"
              >
                <Minus size={17} />
              </button>
              <span className="w-9 text-center font-bold tabular-nums text-strong">{pickCount}명</span>
              <button
                onClick={() => setPicks(pickCount + 1)}
                disabled={pickCount >= Math.min(MAX_PICKS, names.length)}
                aria-label="뽑을 인원 늘리기"
                className="flex h-11 w-9 items-center justify-center text-strong disabled:opacity-30"
              >
                <Plus size={17} />
              </button>
            </div>
            <button
              onClick={() => draw(names)}
              disabled={names.length === 0}
              className="flex-1 rounded-2xl bg-gradient-to-r from-rose-500 to-orange-500 py-3.5 text-lg font-bold text-white transition active:scale-95 disabled:opacity-50"
            >
              제비 뽑기
            </button>
          </div>
        )}
      </div>
    </GameLayout>
  );
}
