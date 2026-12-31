# 02. 아키텍처

## 실행 흐름

```
index.html          저장된 테마를 첫 페인트 전에 적용
  └ src/main.tsx    콘솔 배너, createRoot, StrictMode
      └ src/App.tsx 앱 셸, 배경 장식, BrowserRouter, 전체 라우트
          ├ MainLayout → 홈, 이용약관
          └ GameLayout → 모든 게임
                └ 랭킹 게임만 src/lib/* → Supabase
```

## 폴더

```
.github/workflows/deploy.yml   자동 배포
public/                        해시 없이 그대로 복사되는 파일
src/
  App.tsx                      앱 셸과 라우트 전체
  index.css                    테마 색 변수, 키프레임
  layouts/                     MainLayout, GameLayout
  pages/                       화면 1개 = 파일 1개
  components/                  공용 컴포넌트
    PixelDrift.tsx             배경 픽셀 장식
    Logo.tsx, LogoMark.tsx     mainlogo.svg에서 만든 인라인 SVG
    LeaderboardPanel.tsx       랭킹 패널 공용. Reflex/Speed/Tower 패널이 사용
    BurstCanvas.tsx            화면 위에 불꽃을 터뜨리는 투명 캔버스. 주사위, 빙고, 1 to 48이 사용
    Notice.tsx                 안내 화면(없는 주소, 오류)
    ErrorBoundary.tsx          화면 오류 처리
    pinball/engine.ts          핀볼 물리와 규칙(화면과 분리)
    pinball/PinballStage.tsx   핀볼 그리기, 카메라
    ladder/ladder.ts           사다리 생성과 경로
    ladder/LadderStage.tsx     사다리 그리기
    namepick/swallow.ts        제비 그림
    namepick/NamePickStage.tsx 제비뽑기 통, 쪽지, 제비의 움직임
  data/                        게임 목록, 문항, 단어 등
  lib/                         Supabase, 닉네임 검증, 테마, 이벤트 시각, 셔플, 진동, 물리, 네온 효과
  assets/                      import해서 쓰는 이미지
supabase/speed_scores.sql      1 to 48 랭킹 스키마
supabase/tower_scores.sql      탑 쌓기 랭킹 스키마
```

## 앱 셸과 레이아웃

`App.tsx`의 바깥 컨테이너가 화면 높이(`h-dvh`)를 고정하고, 가운데 `#app-shell`(최대 448px)에 모든 화면을 그립니다. 문서 전체가 아니라 **레이아웃 안쪽이 스크롤**됩니다.

| | MainLayout | GameLayout |
|---|---|---|
| 사용처 | 홈, 이용약관 | 게임 전체 |
| 높이 | `h-full` | `h-full` |
| 상단 | `TopBar`(로고, 테마 전환) | 홈으로 가는 뒤로가기, 제목 |
| 하단 | `BottomBar`. 카카오페이 후원은 `SHOW_DONATION`으로 숨김 | 없음 |
| 스크롤 | 본문만. 스크롤바 대신 `ScrollHint` 표시 | `main` 영역 |

레이아웃에는 배경색이 없습니다. `#app-shell`의 바탕색과 `PixelDriftBackdrop`이 비쳐 보이게 하기 위해서입니다.

## 라우팅

- 라우트는 모두 `src/App.tsx`에 등록합니다. 홈과 안내 화면을 뺀 페이지는 `lazy`로 불러와 들어갈 때 내려받습니다.
- `BrowserRouter`를 쓰므로 주소에 `#`이 없습니다. GitHub Pages에서 직접 진입했을 때의 404는 `404.html` 사본으로 처리합니다([05](05-build-deploy.md)).
- 일치하는 경로가 없으면 `NotFoundPage`를 보여줍니다.
- `ErrorBoundary`가 라우트 전체를 감쌉니다. 화면에서 오류가 나면 안내 화면을 보여주고, 다른 주소로 이동하면 풀립니다.

## 상태 관리

각 페이지가 `useState`로 화면 상태를, `useRef`로 타이머·물리 객체·애니메이션 핸들을 갖습니다. 페이지 바깥에 남는 값은 다음 두 가지뿐입니다.

| 저장소 | 키 | 용도 |
|---|---|---|
| localStorage | `jgb-theme-mode` | 테마(`light`, `dark`, `system`). 직접 고른 값만 저장 |
| localStorage | `jgb-memory-best-4` / `-6` / `-8` | 기억력 테스트 최고 기록 |
| localStorage | `jgb-stroop-best` | 스투룹테스트 최고 점수 |
| localStorage | `jgb-math-best` | 암산의 달인 최고 기록(기와 장수) |
| localStorage | `jgb-sudoku-game` | 스도쿠에서 풀던 판 |
| localStorage | `jgb-sudoku-best` | 스도쿠 난이도별 최고 기록(초) |
| localStorage | `jgb-catsudoku-best` | 색상 스도쿠 크기별 최고 기록(초) |
| localStorage | `jgb-reflex-duel` | 반사신경 내 최고 기록(ms)과 이긴 상대 수 |
| localStorage | `jgb-speed-best` | 1 to 48 내 최고 기록과 번호별 시각(ms) |
| localStorage | `jgb-reading-best` | 나도아나운서 난이도별 최고 시청률 |
| localStorage | `jgb-forge-save` | 무기강화하기 진행 상황(단계, 골드, 최고 단계, 기록, 파괴 여부) |
| localStorage | `jgb-jelly-factory` | 젤리키우기 진행 상황 전체(돈, 기계, 레벨, 진화, 사탕, 별, 연구, 도감, 미션, 마지막 계산 시각) |
| localStorage | `jgb-brick-run` | 벽돌깨기 하던 판(라운드, 공, 벽돌, 보스, 강화, 레벨, 장벽)과 최고 라운드. 예전 `jgb-brick-save`는 열 때 지움 |
| localStorage | `jgb-tower-best`, `jgb-tower-nickname` | 탑 쌓기 최고 층, 랭킹에 마지막으로 쓴 닉네임 |
| localStorage | `jgb-planet-run` | 행성 합치기 하던 판, 최고 점수, 지금까지 만든 가장 큰 천체 |

## 테마

기본은 라이트이고 홈 상단 메뉴에서 라이트, 다크, 시스템을 고릅니다. 시스템은 기기 설정을 따르며, 기기 설정이 바뀌면 게임 중에도 바로 반영됩니다.

`html.dark` 클래스로 전환하고 색은 `src/index.css`의 CSS 변수가 정합니다. `tailwind.config.js`가 `slate-*`를 이 변수에 연결하므로 기존 클래스가 테마에 따라 자동으로 바뀝니다. 색 선택 규칙은 `CLAUDE.md`에 있습니다.

다음 값은 서로 맞아야 합니다.

- `index.html`의 저장 키와 `lib/theme.ts`의 `STORAGE_KEY`
- `index.html`의 첫 페인트 배경색과 `index.css`의 `--s-950`

## 연출 방식

| 방식 | 사용처 |
|---|---|
| GSAP | 사다리(`components/ladder/`), `PixelDrift` |
| planck-js | 주사위, 로또, 핀볼, 제비뽑기 |
| Canvas | 로또, 핀볼, 사다리, 제비뽑기, `Confetti` |
| 자체 물리 + Canvas | 돌려돌림판(`components/roulette/`) |
| CSS 키프레임 | `bounceIn`, `memoryTimeBar`, `scrollArrow` |

주사위, 로또, 핀볼, 제비뽑기는 고정 시간 간격으로 물리를 계산해 화면 주사율에 영향을 받지 않습니다. 새 물리 연출을 만들 때는 이 방식을 따르세요.
