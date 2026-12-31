import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import PixelDrift, { PixelDriftBackdrop } from "./components/PixelDrift";
import ErrorBoundary from "./components/ErrorBoundary";
import SeoHead from "./components/SeoHead";
import HomePage from "./pages/HomePage";
import NotFoundPage from "./pages/NotFoundPage";

// 게임은 들어갈 때 내려받는다(첫 접속을 가볍게). 홈과 안내 화면만 처음부터 포함한다.
const DicePage = lazy(() => import("./pages/DicePage"));
const NamePickerPage = lazy(() => import("./pages/NamePickerPage"));
const RacePage = lazy(() => import("./pages/RacePage"));
const RoulettePage = lazy(() => import("./pages/RoulettePage"));
const CardPage = lazy(() => import("./pages/CardPage"));
const LottoPage = lazy(() => import("./pages/LottoPage"));
const NumberGamePage = lazy(() => import("./pages/NumberGamePage"));
const BingoPage = lazy(() => import("./pages/BingoPage"));
const TimingPage = lazy(() => import("./pages/TimingPage"));
const StrengthPage = lazy(() => import("./pages/StrengthPage"));
const ReadingPage = lazy(() => import("./pages/ReadingPage"));
const Terms = lazy(() => import("./pages/Terms"));
const LiarPage = lazy(() => import("./pages/LiarPage"));
const ReflexPage = lazy(() => import("./pages/ReflexPage"));
const MemoryPage = lazy(() => import("./pages/MemoryPage"));
const ColorPage = lazy(() => import("./pages/ColorPage"));
const MathPage = lazy(() => import("./pages/MathPage"));
const PinballPage = lazy(() => import("./pages/PinballPage"));
const SudokuPage = lazy(() => import("./pages/SudokuPage"));
const LadderPage = lazy(() => import("./pages/LadderPage"));
const CatSudokuPage = lazy(() => import("./pages/CatSudokuPage"));
const JellyFactoryPage = lazy(() => import("./pages/JellyFactoryPage"));
const BrickPage = lazy(() => import("./pages/BrickPage"));
const TowerPage = lazy(() => import("./pages/TowerPage"));
const PlanetPage = lazy(() => import("./pages/PlanetPage"));

export default function App() {
  return (
    // 앱 셸: 화면 전체는 더 어두운 배경, 앱 본체는 모바일 폭(max-w-md)으로 중앙 고정.
    // 양옆 여백은 PixelDrift 장식이 채우고, 본체는 그림자+엣지 링으로 경계를 만든다.
    <div className="relative flex h-dvh justify-center overflow-hidden bg-slate-950">
      <PixelDrift />

      {/* id: 뷰포트 기준(position:fixed) 오버레이가 이 열의 크기에 맞춰지도록 참조용 */}
      <div
        id="app-shell"
        className="relative z-10 h-full w-full max-w-md bg-slate-900 shadow-2xl shadow-black/20 ring-1 ring-veil/10 dark:shadow-black/70"
      >
        {/* 본체 배경 장식. 여기(z-0)에 깔고 레이아웃들이 배경을 비워 두어 콘텐츠 뒤로 비쳐 보인다.
            본체 바탕색은 위 bg-slate-900 이 담당한다. */}
        <PixelDriftBackdrop />

        {/* BrowserRouter 사용 → URL 에 # 이 붙지 않는다.
            GitHub Pages 는 정적 서버라 /games/dice 로 직접 진입하면 파일을 못 찾아 404 가 되는데,
            배포 워크플로에서 index.html 을 404.html 로 복사해 두어 어떤 경로든 앱이 로드된다.
            (.github/workflows/deploy.yml 의 "SPA fallback" 스텝) */}
        {/* relative z-10: 위 배경 장식보다 항상 앞에 오도록 */}
        <div className="relative z-10 h-full">
          <BrowserRouter>
            <SeoHead />
            {/* ErrorBoundary 바깥에 두어야 화면을 옮길 때 다음 게임이 준비될 때까지 이전 화면이 유지된다 */}
            <Suspense fallback={<p className="pt-24 text-center text-sm text-slate-400">불러오는 중…</p>}>
              <ErrorBoundary>
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/games/dice" element={<DicePage />} />
                  <Route path="/games/namepick" element={<NamePickerPage />} />
                  <Route path="/games/order" element={<RacePage />} />
                  <Route path="/games/roulette" element={<RoulettePage />} />
                  <Route path="/games/card" element={<CardPage />} />
                  <Route path="/games/lotto" element={<LottoPage />} />
                  <Route path="/games/speed" element={<NumberGamePage />} />
                  <Route path="/games/bingo" element={<BingoPage />} />
                  <Route path="/games/timing" element={<TimingPage />} />
                  <Route path="/games/str" element={<StrengthPage />} />
                  <Route path="/games/reading" element={<ReadingPage />} />
                  <Route path="/games/liar" element={<LiarPage />} />
                  <Route path="/games/reflexes" element={<ReflexPage />} />
                  <Route path="/games/memory" element={<MemoryPage />} />
                  <Route path="/games/color" element={<ColorPage />} />
                  <Route path="/games/math" element={<MathPage />} />
                  <Route path="/games/pinball" element={<PinballPage />} />
                  <Route path="/games/sudoku" element={<SudokuPage />} />
                  <Route path="/games/ladder" element={<LadderPage />} />
                  <Route path="/games/catsudoku" element={<CatSudokuPage />} />
                  <Route path="/games/jelly" element={<JellyFactoryPage />} />
                  <Route path="/games/brick" element={<BrickPage />} />
                  <Route path="/games/tower" element={<TowerPage />} />
                  <Route path="/games/planet" element={<PlanetPage />} />

                  <Route path="/terms" element={<Terms />} />

                  {/* 없는 주소 */}
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </ErrorBoundary>
            </Suspense>
          </BrowserRouter>
        </div>
      </div>
    </div>
  );
}
