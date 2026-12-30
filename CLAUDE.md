# CLAUDE.md

이 저장소에서 작업할 때 지켜야 할 규칙입니다. 소개는 `README.md`, 상세 설명은 `docs/`에 있습니다.

**JJang Games** — React 19 + TypeScript + Vite 기반 한국어 미니게임 SPA. 홈 노출 22종, 인증 없음. GitHub Pages(`jun-gamebox.com`)에 정적 배포하고 Supabase는 랭킹 3종에만 씁니다.

| 필요한 정보 | 문서 |
|---|---|
| 구조, 라우팅, 테마 | `docs/02-architecture.md` |
| 게임 규칙과 수치 | `docs/03-games.md` |
| 콘텐츠 데이터, DB | `docs/04-data-backend.md` |
| 환경변수, 배포, SEO | `docs/05-build-deploy.md` |
| **알려진 문제** | `docs/06-code-analysis.md` |
| **게임 개편 계획과 진행 상황** | `docs/09-game-redesign.md` |

페이지를 고치기 전에 `docs/06-code-analysis.md`에서 그 파일의 알려진 문제를 확인하세요.

## 보안 (최우선)

1. **`.env`를 읽지 않습니다.** 필요한 변수는 이름만 안내합니다.
2. API 키와 토큰 값을 출력하거나 코드, 로그, 문서, 커밋 메시지에 쓰지 않습니다.
3. `VITE_` 변수는 번들에 평문으로 들어갑니다. 비밀값이 필요하면 Supabase RPC나 Edge Function을 제안합니다.
4. Supabase는 **publishable(anon) 키만** 씁니다. `service_role`이나 `sb_secret_` 키를 발견하면 즉시 알리고 폐기를 권합니다.
5. 테스트할 때 운영 Supabase에 기록을 남기지 않습니다. 반사신경 성공, 1 to 48 완주는 자동으로 저장 요청을 보내므로 외부 요청을 차단하고 실행합니다.

## 명령어와 검증

```bash
npm run dev      # 개발 서버 (localhost:5173)
npm run build    # 타입 검사 + 빌드
npm run lint     # ESLint
npm run preview  # 빌드 결과 실행
```

- 개발 환경은 Windows / PowerShell입니다.
- 테스트 프레임워크가 없습니다. 코드를 고치면 **최소 `npm run build`를 통과**시키고 바뀐 화면을 직접 확인합니다.
- 린트에는 기존 경고 1건이 있습니다(2026-12-29). 새로 늘리지 않습니다. **오류가 있으면 배포가 멈춥니다.**
- 화면을 고치면 다크·라이트 테마와 320px 폭을 확인합니다.

## 구조 규칙

- 모든 화면은 `MainLayout`(홈, 약관)이나 `GameLayout`(게임, `title` 필수)으로 감쌉니다. **새 레이아웃을 만들지 않습니다.**
- 라우트는 모두 `src/App.tsx`에 등록합니다.
- `BrowserRouter`를 유지합니다. `deploy.yml`의 `404.html` 복사 단계와 `vite.config.ts`의 `base: '/'`를 지우거나 바꾸지 않습니다.
- 상태는 각 페이지의 `useState`/`useRef`로 관리합니다. 상태 관리, 데이터 페칭, UI, 애니메이션 라이브러리를 추가하려면 먼저 사용자에게 확인합니다.

### Supabase

- 페이지에서 직접 호출하지 않고 `src/lib/reflex.ts`, `speedrun.ts`, `tower.ts`를 거칩니다.
- **DB 실패가 게임을 막으면 안 됩니다.** `console.error`를 남기고 빈 값을 반환합니다.
- 닉네임 규칙은 `src/lib/nickname.ts`에 있습니다. 비속어는 화면에서만 막기로 정했습니다(2026-12-23). 길이나 글자 종류를 바꾸면 DB 함수도 함께 고칩니다.

## TypeScript

다음은 빌드 실패 사유입니다.

- 사용하지 않는 변수나 파라미터
- 타입 import에서 `type` 누락 → `import type { GameMeta } from "../data/games"`
- `enum`, 파라미터 프로퍼티 → `as const` 객체나 유니온 타입 사용
- switch fallthrough

## 게임 로직

이 저장소에서 실제로 반복된 실수입니다.

- `setTimeout`, `setInterval`, `requestAnimationFrame`은 **언마운트 때 반드시 해제**합니다.
- 타이머 콜백에서 오래된 state를 쓰지 않습니다. 최신 값은 ref나 함수형 갱신으로 읽습니다.
- state 갱신 함수 안에서 `alert`, 다른 `setState`, 타이머 시작 같은 부수 효과를 실행하지 않습니다.
- 셔플은 `src/lib/shuffle.ts`의 `shuffle`을 씁니다. `sort(() => Math.random() - 0.5)`는 결과가 치우칩니다.
- 진동은 `src/lib/vibrate.ts`, planck body 제거는 `src/lib/physics.ts`의 `safeDestroy`를 씁니다.
- 경과 시간은 호출 횟수가 아니라 `performance.now()`의 차이로 계산합니다.
- 물리는 고정 시간 간격으로 계산합니다(`DicePage`, `LottoPage`, `pinball/engine.ts` 참고).
- GSAP은 대상 요소가 그려진 뒤 `useLayoutEffect`에서 실행합니다.
- 터치와 클릭을 함께 받아야 하면 `onPointerDown` 하나를 씁니다. `onTouchStart`와 `onClick`을 같이 걸면 한 번의 탭이 두 번 처리됩니다. 누르는 순간 새 버튼이 나타나는 화면은 손을 뗄 때의 클릭이 그 버튼에 들어가므로 따로 막습니다(`ReflexPage`의 `endedByTapRef` 참고).

- 캔버스 네온 효과(빛 번짐, 불꽃, 네온 선)는 `src/lib/neon.ts`를 씁니다. `shadowBlur`는 모바일에서 느리므로 쓰지 않습니다. 캔버스는 투명하게 두고 사이트 배경 위에 바로 그립니다. 게임 안에 별도 배경 상자를 만들지 않습니다.

연출 도구는 기존 선택을 따릅니다: 타임라인은 GSAP, 2D 물리는 planck-js, 단순 전환은 Tailwind, 아이콘은 lucide-react.

## 스타일

- **Tailwind CSS v3** 유틸리티 클래스를 JSX에 직접 씁니다. v4 문법, CSS 모듈, styled-components는 쓰지 않습니다.
- `style` 속성은 좌표, 진행률, 데이터의 색처럼 **실행 중에 계산되는 값**에만 씁니다.
- 본문 폭은 `max-w-md`이고 모바일이 우선입니다. flex 안의 `input`에는 `min-w-0`을 붙입니다.
- 같은 속성의 클래스를 겹쳐 쓰지 않습니다. `bg-slate-800 bg-rose-900/60`은 적힌 순서와 상관없이 CSS 순서로 결정됩니다.
- 폰트는 `tailwind.config.js`의 Pretendard를 씁니다. 숫자 정렬용 `font-mono`는 유지합니다.
- 키프레임은 `src/index.css`에 추가합니다.

### 테마

라이트(기본), 다크, 시스템을 지원합니다. 색은 `src/index.css`의 CSS 변수가 정하므로 **`dark:` 변형을 새로 추가하지 말고 토큰을 사용합니다.**

`slate-*`는 테마에 따라 뒤집히는 표면 토큰입니다.

| 용도 | 클래스 |
|---|---|
| 바깥 여백, 트랙 | `slate-950` |
| 앱 바탕 | `slate-900` |
| 카드, 바 | `slate-800` |
| 경계선, hover | `slate-700`, `slate-600` |
| 보조 글자 | `slate-400`, `slate-500` |
| 본문 글자 | `slate-50` ~ `slate-300` |

| 글자가 놓이는 곳 | 글자색 |
|---|---|
| slate 표면 | `text-strong` 또는 본문용 slate |
| 진한 유채색(`bg-blue-600` 등), 어두운 이미지 | `text-white` |
| 밝은 유채색(`bg-yellow-500` 등) | `text-black` |

- 반투명 선과 오버레이는 `white/10` 대신 `veil/10`을 씁니다.
- 테마와 무관한 장식색에는 slate 대신 `zinc`나 `gray`를 씁니다.
- SVG 색도 테마를 따라야 하면 `rgb(var(--s-600))`처럼 변수를 씁니다.

## 이미지

- 새 이미지는 **WebP**로 넣습니다.
- 코드에서 import하는 이미지는 `src/assets/`, 문자열 경로나 정적 파일이 참조하는 이미지는 `public/`에 둡니다.
- 다음은 WebP로 바꾸지 않습니다: `favicon.*`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `ogImage.png`.
- `src/assets/mainlogo.svg`는 `Logo.tsx`와 `LogoMark.tsx`의 원본입니다. 지우지 않습니다.

## 자주 하는 작업

### 게임 추가

1. `src/pages/NewGamePage.tsx`: `GameLayout`으로 감싼 화면
2. `src/App.tsx`: `lazy` import와 `<Route>`
3. `src/assets/new.webp`: 타일 이미지
4. `src/data/games.ts`: `GAME_LIST` 항목. 배열 순서가 홈 표시 순서이며 한 줄에 4개. **돌려돌림판은 첫 줄 네 번째 자리에 고정**하고, 게임을 추가·삭제·이동해도 위치를 바꾸지 않음
5. `src/data/seo.ts`와 `seoGuide.ts`: 검색용 제목, 설명, 하는 방법. 주소별 HTML과 `sitemap.xml`은 빌드할 때 여기서 만들어짐
6. `docs/03-games.md`와 `README.md`: 게임 목록과 개수

### 콘텐츠만 추가

`src/data/`의 배열만 고칩니다. 파일이 크므로 필요한 구간만 읽습니다.

| 대상 | 파일 |
|---|---|
| 라이어 단어 | `liarData.ts` |
| 발음 문장 | `phrases.ts` |

### 숨긴 게임 노출

`liar`는 버그 없이 잠시 숨긴 상태라 바로 노출할 수 있습니다(2026-12-23). `games.ts`의 import와 항목 주석을 함께 풀고 `src/data/seo.ts`와 `seoGuide.ts`에 추가합니다.

## 주의할 파일

| 파일 | 주의 |
|---|---|
| `RoulettePage.tsx`, `components/roulette/` | 자주 쓰는 사용자가 있음. 화면, 이름 넣는 방식, 도는 느낌이 바뀌는 수정은 먼저 알림. `wheel.ts`의 `stepWheel`은 미리 계산과 화면이 함께 쓰므로 고정 간격(`FIXED_DT`)을 유지 |
| `SudokuPage.tsx`, `CatSudokuPage.tsx`, `NumberGamePage.tsx` | `GameLayout` return이 여러 곳. 함께 확인 |
| `index.html` | 테마 초기화 키는 `src/lib/theme.ts`, 배경색은 `src/index.css`와 일치해야 함 |
| `deploy.yml` | `VITE_*` 이름을 바꾸면 함께 수정 |
| `BottomBar.tsx` | 화면에 표시되는 버전(`v1.1`)이 직접 적혀 있음. `package.json`과 별개 |

## 작업 방식

- 주석과 화면 문구는 한국어로 씁니다. 기존 코드의 주석 밀도를 따릅니다.
- **커밋과 푸시는 사용자가 요청할 때만 합니다.** `main`에 푸시하면 바로 운영에 배포됩니다.
- 문서에 적힌 동작이 바뀌면 해당 문서도 고칩니다. `docs/06-code-analysis.md`의 문제를 해결하면 완료 표시를 남깁니다.
