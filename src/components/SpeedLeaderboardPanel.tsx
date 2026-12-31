import LeaderboardPanel from "./LeaderboardPanel";
import { fetchSpeedLeaderboard } from "../lib/speedrun";

const fetchRows = async () =>
  (await fetchSpeedLeaderboard())?.map((row) => ({
    ...row,
    record: `${(row.elapsed_ms / 1000).toFixed(2)}초`,
  })) ?? null;

export default function SpeedLeaderboardPanel() {
  return (
    <LeaderboardPanel title="1 to 48 상위 10위" recordColor="#38bdf8" fetchRows={fetchRows} />
  );
}
