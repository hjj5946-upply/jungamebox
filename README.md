# 🎮 JJang Games

설치와 로그인 없이 브라우저에서 바로 즐기는 한국어 미니게임 23종입니다.

🔗 **https://jun-gamebox.com**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite)
![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?logo=tailwindcss)
![Supabase](https://img.shields.io/badge/Supabase-Ranking-3ECF8E?logo=supabase)

## 게임

| 분류 | 게임 |
|---|---|
| 뽑기·결정 | 주사위굴리기, 제비뽑기, 돌려돌림판, 사다리타기, 핀볼룰렛, 1빠정하기, 카드뽑기, 로또번호생성 |
| 여럿이 함께 | 빙고 |
| 기록·두뇌 | 반사신경, 1 to 48, 타이밍캐치, 스투룹테스트, 암산의 달인, 기억력테스트, 스도쿠, 색상 스도쿠, 나도아나운서 |
| 재미 | 무기강화하기, 젤리키우기, 벽돌깨기, 탑 쌓기, 행성 합치기 |

모든 게임은 오락·교육 목적이며 실제 금전 거래나 배팅 기능은 없습니다. 규칙과 수치는 [게임 명세](docs/03-games.md)에 있습니다.

## 시작하기

Node.js 20.19 이상이 필요합니다.

```bash
npm install
npm run dev
```

실행하기 전에 루트에 `.env`를 만드세요. **값이 없으면 앱이 열리지 않습니다.**

```bash
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxx
```

> `VITE_` 값은 브라우저에 그대로 공개됩니다. publishable(anon) 키만 사용하고 `service_role`이나 `sb_secret_` 키는 넣지 마세요.

| 명령 | 동작 |
|---|---|
| `npm run dev` | 개발 서버(http://localhost:5173) |
| `npm run build` | 타입 검사와 배포용 빌드 |
| `npm run lint` | 코드 검사 |
| `npm run preview` | 빌드 결과 확인 |

## 구조

```
src/
  App.tsx       앱 셸과 전체 라우트
  pages/        화면 1개 = 파일 1개
  layouts/      홈용, 게임용 레이아웃
  components/   공용 컴포넌트
  data/         게임 목록과 콘텐츠
  lib/          랭킹, 닉네임 검증, 테마
  assets/       이미지
public/         정적 파일
supabase/       랭킹 SQL
docs/           프로젝트 문서
```

게임은 모두 브라우저에서 동작합니다. Supabase는 반사신경, 1 to 48, 탑 쌓기의 랭킹에만 사용합니다.

## 배포

`main`에 push하면 GitHub Actions가 GitHub Pages에 바로 배포합니다. 설정은 [빌드·배포·SEO](docs/05-build-deploy.md)를 참고하세요.

## 문서

| 문서 | 내용 |
|---|---|
| [개요와 스펙](docs/01-overview.md) | 기술 스택과 규모 |
| [아키텍처](docs/02-architecture.md) | 구조, 라우팅, 테마 |
| [게임 명세](docs/03-games.md) | 게임별 규칙과 수치 |
| [데이터와 백엔드](docs/04-data-backend.md) | 콘텐츠, Supabase |
| [빌드·배포·SEO](docs/05-build-deploy.md) | 환경변수, CI, 메타 정보 |
| [코드 분석](docs/06-code-analysis.md) | **알려진 문제와 수정 순서** |
| [화이트박스 테스트](docs/07-whitebox-test.md) | 로직·데이터 검증 |
| [드라이런 테스트](docs/08-dryrun-test.md) | 브라우저 실행 결과 |

개발 규칙은 [CLAUDE.md](CLAUDE.md)에 있습니다.

## 후원과 문의

- [카카오페이로 후원하기](https://link.kakaopay.com/__/kAMNmIW)
- [Buy Me a Coffee](https://buymeacoffee.com/hjj5946)
- Jun (Hong JeongJun) · hjj5946@gmail.com

## 라이선스

**© 2025 Jun. All Rights Reserved.**

- 비상업적 연구·학습 목적의 참고는 허용합니다.
- 무단 복제, 배포, 상업적 이용은 금지합니다.
- 'JJang Games' 명칭, 로고, 디자인, 게임 구성요소는 저작권법의 보호를 받습니다.
- 일부 아이콘과 이미지의 저작권은 Flaticon, Freepik 제작자에게 있습니다.
