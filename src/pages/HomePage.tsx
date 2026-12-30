import MainLayout from "../layouts/MainLayout";
import GameGrid from "../components/GameGrid";
import { GAME_LIST } from "../data/games";

export default function HomePage() {
  return (
    <MainLayout>
      <h1 className="sr-only">JJang Games 짱게임즈 - 무료 미니게임 모음</h1>
      <GameGrid games={GAME_LIST} />
    </MainLayout>
  );
}
