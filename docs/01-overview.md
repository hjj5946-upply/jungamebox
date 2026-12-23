# 01. 개요와 스펙

## 서비스

J GameBox는 설치와 로그인 없이 브라우저에서 바로 즐기는 한국어 미니게임 모음입니다.

| 항목 | 내용 |
|---|---|
| 주소 | https://jun-gamebox.com |
| 형태 | 정적 SPA. 서버 렌더링 없음 |
| 대상 | 모바일 우선. PC에서는 가운데 448px(`max-w-md`) 열로 표시 |
| 게임 | 홈 노출 23종 + 홈에 없는 게임 2종(핀볼룰렛, 사다리타기) |
| 인증 | 없음 |
| 서버 의존 | Supabase. 반사신경, 1 to 48의 랭킹에만 사용 |
| 테마 | 다크(기본), 라이트 |
| 배포 | `main` push → GitHub Actions → GitHub Pages |

## 기술 스택

| 구분 | 패키지 | 용도 |
|---|---|---|
| UI | React 19, TypeScript 5.9 | 화면, 타입 |
| 라우팅 | react-router-dom 7 | `BrowserRouter` |
| 빌드 | Vite 7, plugin-react-swc | 개발 서버, 번들 |
| 스타일 | Tailwind CSS 3.4, Pretendard | 유틸리티 CSS, 본문 폰트 |
| 연출 | GSAP 3 | 타임라인 애니메이션, 배경 장식 |
| 물리 | planck-js 1.3 | 주사위, 로또, 핀볼 |
| 아이콘 | lucide-react | 아이콘 |
| 백엔드 | @supabase/supabase-js 2 | 랭킹 저장·조회 |
| 검사 | ESLint 9, typescript-eslint 8 | 린트 |

전역 상태 라이브러리, 데이터 페칭 라이브러리, UI 컴포넌트 라이브러리는 의도적으로 쓰지 않습니다. 테스트 프레임워크도 없습니다.

## 규모

| 항목 | 값 |
|---|---:|
| 소스(TS·TSX·CSS·SQL) | 14,730줄 |
| 페이지 파일 / 라우트 | 28개 / 28개 |
| `src/assets` | 72개(WebP 68개) |
| JS 번들 | 1,005KB(gzip 302KB), 단일 파일 |
| CSS 번들 | 121KB(gzip 26KB) |
| 폰트 | 92조각. 화면에 쓰인 글자 조각만 다운로드 |

줄 수가 큰 페이지는 `CatSudokuPage`(1,433), `RoulettePage`(907, 그중 324줄은 죽은 코드), `DicePage`(877), `StrengthPage`(824, 그중 512줄은 죽은 코드), `LottoPage`(814)입니다.

## 권리 정보

| 항목 | 내용 |
|---|---|
| 저작물명 | J GameBox (웹 미니게임 플랫폼) |
| 저작자 | Jun (개발자) |
| 창작연도 / 최초 공개일 | 2025 / 2025-11-06 |
| 형태 | 컴퓨터프로그램 / 웹 서비스 |
| 저작권 등록 | 예정 |
| 외부 리소스 | 일부 아이콘·이미지의 저작권은 Flaticon, Freepik 제작자에게 있음 |

## 검색 키워드

- 서비스: 음료내기, 로또번호, 로또번호생성, 라이어게임, 제비뽑기, 무기강화하기, 강화하기, 돌려돌림판, 룰렛, 주사위, 가위바위보, 반사신경, 타이밍캐치, 핀볼, 스도쿠, 빙고, 스투룹테스트
- 기술: React Game, Mini Game WebApp, J GameBox, Korean Gamebox, Free Web Games, React Tailwind Project, PWA Game, Vite SPA, Supabase Leaderboard
