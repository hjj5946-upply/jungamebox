# 05. 빌드·배포·SEO

## 명령어

| 명령 | 동작 |
|---|---|
| `npm run dev` | 개발 서버(http://localhost:5173) |
| `npm run build` | 타입 검사 후 `dist/` 생성 |
| `npm run lint` | ESLint |
| `npm run preview` | 빌드 결과 확인 |

## 환경변수

| 이름 | 값 | GitHub 등록 위치 |
|---|---|---|
| `VITE_SUPABASE_URL` | Supabase Project URL. 끝에 `/` 없음 | Actions Variables |
| `VITE_SUPABASE_ANON_KEY` | publishable(anon) 키 | Actions Secrets |

- `VITE_` 변수는 번들에 평문으로 들어갑니다. `service_role`, `sb_secret_` 키는 절대 넣지 않습니다.
- `.env`를 고치면 개발 서버를 다시 시작해야 합니다.
- 값이 없거나 주소 형식이 틀려도 빌드는 성공하고 게임도 됩니다. **랭킹만 조용히 꺼지므로** 배포 후 랭킹이 비어 있으면 이 값과 브라우저 콘솔을 확인하세요.

## 배포 흐름

`main`에 push하거나 Actions에서 직접 실행하면 `.github/workflows/deploy.yml`이 동작합니다.

1. Node 24 설치, `npm ci`. `package.json`만 고치고 `package-lock.json`을 함께 커밋하지 않으면 여기서 실패합니다
2. Supabase URL과 키 길이 출력(키 값은 출력하지 않음)
3. `npm run lint`(오류가 있으면 중단), `npm run build`
4. `dist/index.html`을 `dist/404.html`로 복사
5. GitHub Pages에 배포

검색에 올리는 화면은 주소별 HTML이 있어 바로 열립니다(아래 SEO 참고). 숨긴 게임처럼 목록에 없는 주소는 4번 덕분에 앱이 열리지만 HTTP 상태 코드는 404이고 검색에 올라가지 않습니다.

`vite.config.ts`의 `base: '/'`는 커스텀 도메인 기준입니다.

## SEO와 PWA

| 항목 | 상태 |
|---|---|
| title, description, canonical, OG, Twitter, JSON-LD | 화면마다 다름. 내용은 `src/data/seo.ts`, 하는 방법 안내는 `src/data/seoGuide.ts` |
| 주소별 HTML | 빌드할 때 `vite.config.ts`의 `seoPages`가 `dist/games/dice.html`처럼 만듦. GitHub Pages가 200으로 응답 |
| `sitemap.xml` | 빌드할 때 `seo.ts`로 만듦. 홈, 노출 게임 23종, 약관(25개 URL). `public/`에는 두지 않음 |
| `robots.txt`, 검색엔진 소유 확인 | 있음 |
| 아이콘 | `favicon.svg/png/ico`, `apple-touch-icon.png`, `icon-192/512.png` 모두 있음 |
| `manifest.json` | 있음. 서비스 워커가 없어 오프라인에서는 동작하지 않음 |

사이트 이름은 `JJang Games`로 통일했습니다(2026-12-23). 도메인과 저장소 이름은 그대로입니다.

도메인을 바꿀 때는 `index.html`, `src/data/seo.ts`의 `SITE`, `public/robots.txt`를 함께 수정합니다.
