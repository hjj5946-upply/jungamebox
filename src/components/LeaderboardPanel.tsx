import { useEffect, useState } from "react";

export type LeaderboardRow = {
  id: number;
  nickname: string;
  created_at: string;
  /** 화면에 표시할 기록 (예: "210 ms", "32.10초") */
  record: string;
};

type LeaderboardPanelProps = {
  title: string;
  recordColor: string;
  /** 순위를 매기는 기준 안내 */
  note?: string;
  /** 렌더마다 새로 만들지 않은 함수를 넘긴다(바뀌면 다시 조회한다). 불러오지 못하면 null */
  fetchRows: () => Promise<LeaderboardRow[] | null>;
};

/** 상위 10위 랭킹 패널. 게임별 패널이 제목과 기록 형식만 정해서 쓴다. */
export default function LeaderboardPanel({ title, recordColor, note = "값이 작을수록 빠른 기록입니다", fetchRows }: LeaderboardPanelProps) {
  const [rows, setRows] = useState<LeaderboardRow[] | null>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      const data = await fetchRows().catch((error): null => {
        console.error("[Leaderboard] 랭킹을 불러오지 못했습니다.", error);
        return null;
      });
      if (cancelled) return;
      setRows(data);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchRows]);

  return (
    <div className="mt-3 w-full rounded-xl bg-slate-900/80 p-4 text-strong shadow-lg">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold">🏆 {title}</h3>
        <span className="text-[11px] text-slate-400">
          {note}
        </span>
      </div>

      {loading && <p className="text-[12px] text-slate-400">불러오는 중…</p>}

      {!loading && rows === null && (
        <p className="text-[12px] text-slate-400">랭킹을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>
      )}

      {!loading && rows?.length === 0 && (
        <p className="text-[12px] text-slate-400">아직 기록이 없습니다.</p>
      )}

      {!loading && rows !== null && rows.length > 0 && (
        <ul className="space-y-1">
          {rows.map((row, idx) => {
            const rank = idx + 1;

            const badge =
              rank === 1 ? "👑" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : "";

            // 1·2·3위 배경/테두리 차별화
            const rowClass =
              rank === 1
                ? "bg-yellow-500/15 border-yellow-400/60"
                : rank === 2
                ? "bg-sky-500/15 border-sky-400/60"
                : rank === 3
                ? "bg-rose-500/15 border-rose-400/60"
                : "bg-slate-800/80 border-slate-700/70";

            return (
              <li
                key={row.id}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${rowClass}`}
              >
                <div className="w-8 text-right text-xs font-semibold">
                  {rank}위{badge && <span className="ml-0.5">{badge}</span>}
                </div>

                <div className="flex flex-1 items-center justify-between text-[13px]">
                  <div className="flex flex-col">
                    <span className="font-semibold">{row.nickname}</span>
                    <span
                      className="text-[11px] font-bold"
                      style={{ color: recordColor }}
                    >
                      {row.record}
                    </span>
                  </div>

                  <span className="text-[11px] text-slate-400">
                    {new Date(row.created_at).toLocaleString()}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
