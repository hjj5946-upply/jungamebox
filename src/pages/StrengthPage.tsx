import { useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import Confetti from "../components/Confetti";
import ForgeStage from "../components/forge/ForgeStage";
import type { ForgeJob } from "../components/forge/forge";
import {
  getCost, getProbability, getSellPrice, MAX_LEVEL, PROTECTION_COST, rollOutcome,
  SAFE_LEVEL, START_GOLD, SWORD_NAMES, type Outcome,
} from "../components/forge/weapons";

type Panel = "destroy" | "sell" | "reset";
type Notice = { id: number; text: string; tone: string };

const TAP_GUARD_MS = 500;
const EMPTY_STATS = { success: 0, fail: 0, destroy: 0, protected: 0, spent: 0, earned: 0 };

const RESULT: Record<Outcome, { text: string; tone: string }> = {
  success: { text: "강화 성공!", tone: "text-green-500" },
  keep: { text: "강화 실패! 단계 유지", tone: "text-orange-500" },
  drop: { text: "강화 실패! 1단계 하락", tone: "text-orange-500" },
  destroy: { text: "무기가 산산조각 났어요", tone: "text-red-500" },
};

const won = (value: number) => `${value.toLocaleString()}G`;

export default function StrengthPage() {
  const idRef = useRef(0);
  // 같은 자리의 버튼이 바뀐 시각. 연달아 누른 탭이 새 버튼에 들어가지 않게 한다
  const switchedAtRef = useRef(-TAP_GUARD_MS);
  const [level, setLevel] = useState(0);
  const [best, setBest] = useState(0);
  const [gold, setGold] = useState(START_GOLD);
  const [streak, setStreak] = useState(0);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [job, setJob] = useState<ForgeJob | null>(null);
  // 파괴된 뒤 보호권 여부를 정할 때까지 이 창이 강화와 판매를 대신한다 (무기가 복제되는 것을 막는다)
  const [panel, setPanel] = useState<Panel | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  const cost = getCost(level);
  const odds = getProbability(level);
  const isMax = level >= MAX_LEVEL;
  const broke = gold < cost && !isMax;
  const bankrupt = level === 0 && broke;
  const busy = job !== null;

  const tappedTooSoon = () => performance.now() - switchedAtRef.current < TAP_GUARD_MS;
  const switchPanel = (next: Panel | null) => {
    switchedAtRef.current = performance.now();
    setPanel(next);
  };
  const say = (text: string, tone: string) => setNotice({ id: ++idRef.current, text, tone });

  const enhance = () => {
    if (busy || panel || isMax || gold < cost || tappedTooSoon()) return;
    setGold(gold - cost);
    setStats((prev) => ({ ...prev, spent: prev.spent + cost }));
    setNotice(null);
    setJob({ id: ++idRef.current, kind: "enhance", from: level, outcome: rollOutcome(level) });
  };

  const handleReveal = (shown: ForgeJob) => {
    if (shown.kind === "restore") {
      say("보호권으로 무기를 되살렸어요", "text-blue-500");
      return;
    }
    const { from, outcome } = shown;
    if (outcome === "success") {
      const next = streak + 1;
      setLevel(from + 1);
      setBest((prev) => Math.max(prev, from + 1));
      setStreak(next);
      setStats((prev) => ({ ...prev, success: prev.success + 1 }));
      say(next >= 3 ? `${next}연속 성공!` : RESULT.success.text, RESULT.success.tone);
      return;
    }
    if (outcome === "drop") setLevel(from - 1);
    setStreak(0);
    setStats((prev) =>
      outcome === "destroy" ? { ...prev, destroy: prev.destroy + 1 } : { ...prev, fail: prev.fail + 1 }
    );
    say(RESULT[outcome].text, RESULT[outcome].tone);
  };

  const handleDone = (done: ForgeJob) => {
    if (done.kind === "enhance" && done.outcome === "destroy") switchPanel("destroy");
    // 파괴된 뒤에는 job 을 남겨 두어 무대가 부서진 상태를 유지하게 한다
    else setJob(null);
  };

  const protect = () => {
    if (gold < PROTECTION_COST || tappedTooSoon()) return;
    setGold(gold - PROTECTION_COST);
    setStats((prev) => ({ ...prev, spent: prev.spent + PROTECTION_COST, protected: prev.protected + 1 }));
    switchPanel(null);
    setNotice(null);
    setJob({ id: ++idRef.current, kind: "restore", from: level });
  };

  const giveUp = () => {
    if (tappedTooSoon()) return;
    switchPanel(null);
    setNotice(null);
    setJob(null);
    setLevel(0);
  };

  const sell = () => {
    if (tappedTooSoon()) return;
    const price = getSellPrice(level);
    setGold(gold + price);
    setStats((prev) => ({ ...prev, earned: prev.earned + price }));
    setLevel(0);
    setStreak(0);
    switchPanel(null);
    say(`${won(price)}에 팔았어요`, "text-emerald-500");
  };

  const reset = () => {
    if (tappedTooSoon()) return;
    setLevel(0);
    setBest(0);
    setGold(START_GOLD);
    setStreak(0);
    setStats(EMPTY_STATS);
    setNotice(null);
    switchPanel(null);
  };

  const openPanel = (next: Panel) => {
    if (busy || panel || tappedTooSoon()) return;
    switchPanel(next);
  };

  const canProtect = gold >= PROTECTION_COST;
  const profit = stats.earned - stats.spent;
  const mainButton = "min-h-[4.5rem] min-w-0 flex-[2] rounded-2xl font-bold transition active:scale-95 disabled:opacity-50";
  const subButton = "min-h-[4.5rem] min-w-0 flex-1 rounded-2xl bg-slate-700 font-bold text-strong transition active:scale-95 disabled:opacity-50";

  return (
    <GameLayout title="무기강화하기">
      <div className="flex flex-col gap-3">
        {/* 치켜든 망치에 가리지 않게 왼쪽에 모은다 */}
        <div className="px-1">
          <p className="text-xl font-extrabold tabular-nums text-strong">
            {gold.toLocaleString()}
            <span className="ml-1 text-sm text-amber-500">골드</span>
          </p>
          <p className="text-xs font-semibold text-slate-400">최고 +{best}</p>
        </div>

        <ForgeStage level={level} job={job} onReveal={handleReveal} onDone={handleDone} />

        <div className="text-center">
          {/* 높이를 고정해 문구가 바뀌어도 버튼이 움직이지 않게 한다 */}
          <p className="h-6 font-bold">
            {notice && (
              <span key={notice.id} className={`inline-block animate-forge-pop ${notice.tone}`}>{notice.text}</span>
            )}
          </p>
          <h2 className="mt-1 truncate text-2xl font-extrabold text-strong">
            <span key={level} className="mr-2 inline-block animate-forge-pop text-orange-500">+{level}</span>
            {SWORD_NAMES[level]}
          </h2>
          <p className="mt-1 text-sm text-slate-400">판매가 {won(getSellPrice(level))}</p>
        </div>

        {/* 버튼 자리. 확인할 일이 생기면 같은 자리에서 묻는다 */}
        <div className="rounded-3xl bg-slate-800 p-4">
          <div className="mb-3 flex h-10 flex-col justify-center text-center text-sm">
            {panel === "destroy" ? (
              <p className="text-strong">
                {canProtect
                  ? `보호권(${won(PROTECTION_COST)})으로 +${level}을 되살릴까요?`
                  : `보호권(${won(PROTECTION_COST)})을 살 골드가 부족해요`}
              </p>
            ) : panel === "sell" ? (
              <p className="text-strong">+{level} 무기를 {won(getSellPrice(level))}에 팔까요?</p>
            ) : panel === "reset" ? (
              <p className="text-strong">골드와 기록을 모두 처음으로 돌릴까요?</p>
            ) : isMax ? (
              <p className="font-bold text-amber-500">최고 단계에 도달했어요!</p>
            ) : (
              <>
                <div className="flex h-2 overflow-hidden rounded-full bg-slate-950">
                  <div className="bg-green-500" style={{ width: `${odds.success}%` }} />
                  <div className="bg-orange-500" style={{ width: `${odds.fail}%` }} />
                  <div className="bg-red-600" style={{ width: `${odds.destroy}%` }} />
                </div>
                <p className="mt-2 flex justify-between text-xs font-semibold text-slate-300">
                  <span>성공 {odds.success}%</span>
                  {odds.fail > 0 && <span>{level > SAFE_LEVEL ? "하락" : "유지"} {odds.fail}%</span>}
                  {odds.destroy > 0 && <span className="text-red-500">파괴 {odds.destroy}%</span>}
                </p>
              </>
            )}
          </div>

          <div className="flex gap-2">
            {panel === "destroy" ? (
              <>
                {canProtect && (
                  <button onClick={protect} className={`${mainButton} bg-blue-600 text-white`}>되살리기</button>
                )}
                <button onClick={giveUp} className={subButton}>{canProtect ? "포기" : "새 무기로 시작"}</button>
              </>
            ) : panel ? (
              <>
                <button
                  onClick={panel === "sell" ? sell : reset}
                  className={`${mainButton} ${panel === "sell" ? "bg-emerald-600" : "bg-red-600"} text-white`}
                >
                  {panel === "sell" ? "판매하기" : "초기화"}
                </button>
                <button onClick={() => !tappedTooSoon() && switchPanel(null)} className={subButton}>취소</button>
              </>
            ) : bankrupt && !busy ? (
              <button onClick={reset} className={`${mainButton} bg-orange-600 text-white`}>
                파산! {won(START_GOLD)}로 다시 시작
              </button>
            ) : (
              <>
                <button
                  onClick={enhance}
                  disabled={busy || isMax || broke}
                  className={`${mainButton} bg-gradient-to-r from-orange-600 to-red-600 text-white`}
                >
                  {isMax ? "강화 완료" : job ? (job.kind === "restore" ? "되살리는 중" : "두드리는 중") : broke ? "골드 부족" : "강화하기"}
                  {!isMax && <span className="block text-xs font-semibold">{won(cost)}</span>}
                </button>
                <button onClick={() => openPanel("sell")} disabled={level === 0 || busy} className={subButton}>
                  판매
                </button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-1 text-xs text-slate-400">
          <span>성공 {stats.success}</span>
          <span>실패 {stats.fail}</span>
          <span>파괴 {stats.destroy}</span>
          <span>보호 {stats.protected}</span>
          <span className={profit >= 0 ? "text-emerald-500" : "text-red-500"}>수익 {won(profit)}</span>
          <button onClick={() => openPanel("reset")} disabled={busy || panel !== null} className="py-1 underline">
            초기화
          </button>
        </div>
      </div>
      <Confetti run={isMax} duration={3500} />
    </GameLayout>
  );
}
