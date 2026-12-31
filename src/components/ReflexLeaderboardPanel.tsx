import LeaderboardPanel from "./LeaderboardPanel";
import { fetchReflexLeaderboard } from "../lib/reflex";

const fetchRows = async () =>
  (await fetchReflexLeaderboard())?.map((row) => ({ ...row, record: `${row.latency_ms} ms` })) ?? null;

export default function ReflexLeaderboardPanel() {
  return (
    <LeaderboardPanel title="반사신경 상위 10위" recordColor="#f97316" fetchRows={fetchRows} />
  );
}
