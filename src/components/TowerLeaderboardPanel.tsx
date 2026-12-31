import LeaderboardPanel from "./LeaderboardPanel";
import { fetchTowerLeaderboard } from "../lib/tower";

const fetchRows = async () =>
  (await fetchTowerLeaderboard())?.map((row) => ({
    ...row,
    record: `${row.floors}층 · 완벽 ${row.perfects}번`,
  })) ?? null;

export default function TowerLeaderboardPanel() {
  return (
    <LeaderboardPanel title="탑 쌓기 상위 10위" note="층수가 같으면 완벽 횟수 순" recordColor="#8b5cf6" fetchRows={fetchRows} />
  );
}
