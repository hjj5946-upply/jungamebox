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

4번이 있어야 `/games/dice` 같은 주소로 직접 들어오거나 새로고침해도 앱이 열립니다. 이때 서버의 HTTP 상태 코드는 404이므로 검색엔진이 하위 페이지를 색인하지 않을 수 있습니다. 확실히 하려면 라우트별 사전 렌더링이 필요합니다.

`vite.config.ts`의 `base: '/'`는 커스텀 도메인 기준입니다.

## SEO와 PWA

| 항목 | 상태 |
|---|---|
| title, description, canonical, OG, Twitter, JSON-LD | `index.html`에 한 벌. 모든 라우트가 같은 값을 사용 |
| `sitemap.xml` | 홈, 노출 게임 19종, 약관(21개 URL) |
| `robots.txt`, 검색엔진 소유 확인 | 있음 |
| 아이콘 | `favicon.svg/png/ico`, `apple-touch-icon.png`, `icon-192/512.png` 모두 있음 |
| `manifest.json` | 있음. 서비스 워커가 없어 오프라인에서는 동작하지 않음 |

사이트 이름은 `JJang Games`로 통일했습니다(2026-12-23). 도메인과 저장소 이름은 그대로입니다.

도메인을 바꿀 때는 `index.html`, `public/sitemap.xml`, `public/robots.txt`를 함께 수정합니다.
