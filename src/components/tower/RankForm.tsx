import { useEffect, useState, type FormEvent } from "react";
import { fetchTowerLeaderboard, isRanked, recordTowerScore, type TowerSaveResult } from "../../lib/tower";
import { NICKNAME_MAX, validateNickname } from "../../lib/nickname";

const NAME_KEY = "jgb-tower-nickname";

const readName = () => {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
};

const MESSAGES = {
  lower: "이 닉네임의 더 높은 기록이 이미 있어요",
  out: "아쉽지만 10위 안에 들지 못했어요",
  failed: "랭킹에 저장하지 못했어요",
} as const;

/** 10위 안에 든 판에서만 보이는 랭킹 등록 칸. 랭킹을 불러오지 못하면 아무것도 보이지 않는다 */
export default function RankForm({ floors, perfects }: { floors: number; perfects: number }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(readName);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<TowerSaveResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchTowerLeaderboard()
      .then((rows) => {
        if (!cancelled && rows && isRanked(rows, floors, perfects)) setOpen(true);
      })
      .catch((error) => console.error("[Tower] 랭킹을 불러오지 못했습니다.", error));
    return () => {
      cancelled = true;
    };
  }, [floors, perfects]);

  if (!open) return null;

  if (result && result.status !== "failed") {
    return (
      <p className="mt-3 rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-strong" aria-live="polite">
        {result.status === "ranked" ? `🏆 전체 ${result.rank}위에 올랐어요!` : MESSAGES[result.status]}
      </p>
    );
  }

  const nickname = name.trim();
  const problem = validateNickname(name);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving || problem) return;
    setSaving(true);
    try {
      localStorage.setItem(NAME_KEY, nickname);
    } catch {
      // 다음에 다시 적으면 된다
    }
    const saved = await recordTowerScore(floors, perfects, nickname).catch((error): TowerSaveResult => {
      console.error("[Tower] 기록을 저장하지 못했습니다.", error);
      return { status: "failed" };
    });
    setResult(saved);
    setSaving(false);
  };

  return (
    <form onSubmit={submit} className="mt-3 rounded-xl bg-slate-900 p-3">
      <p className="text-sm font-bold text-amber-500">🏆 TOP 10에 들었어요! 이름을 남기세요</p>
      <div className="mt-2 flex gap-2">
        <input
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={NICKNAME_MAX}
          placeholder={`닉네임 (${NICKNAME_MAX}자 이하)`}
          aria-label="닉네임"
          // text-base: 16px 보다 작으면 아이폰이 입력할 때 화면을 확대한다
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-base text-strong placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={saving || problem !== null}
          className="shrink-0 rounded-lg bg-yellow-500 px-4 text-sm font-bold text-black transition active:scale-95 disabled:opacity-40"
        >
          {saving ? "저장 중" : "등록"}
        </button>
      </div>
      {(result || (nickname && problem)) && (
        <p className="mt-1.5 text-xs text-rose-500" aria-live="polite">{result ? `${MESSAGES.failed}. 다시 눌러 주세요` : problem}</p>
      )}
    </form>
  );
}
