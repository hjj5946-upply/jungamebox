# 04. 데이터와 백엔드

## 콘텐츠 데이터

| 파일 | 내용 | 현재 수량 |
|---|---|---|
| `games.ts` | 홈 게임 목록 | 23종 |
| `quizData.ts` | 일반 상식, IT & 프로그래밍, 관용어 | 270문제(주제·난이도별 30) |
| `quotes.ts` | 명언 | 70개 |
| `phrases.ts` | 쉬움 10, 보통 15, 어려움 15 | 40문장 |
| `liarData.ts` | 20개 주제 × 20개 단어 | 400개 |
| `ifelseQuestions.ts` | 가정 질문 | 9개 |

- "만약에"는 질문이 9개뿐이고 직전 질문을 제외하지 않아 같은 질문이 연달아 나올 수 있습니다.
- IT 퀴즈 90문제 중 정답이 A인 문제는 없습니다. 선택지를 섞지 않으므로 A를 지우고 풀 수 있습니다.

## Supabase

페이지는 Supabase를 직접 호출하지 않고 `src/lib`의 함수를 거칩니다. 실패하면 콘솔에 기록하고 빈 값을 돌려주므로, 요청 실패가 게임을 멈추지는 않습니다.

| 기능 | 모듈 | 저장 | 조회 | 저장소의 SQL |
|---|---|---|---|---|
| 반사신경 | `reflex.ts` | RPC `submit_reflex_score(p_latency, p_nickname)` | `reflex_scores`, 10건 | 없음 |
| 1 to 48 | `speedrun.ts` | RPC `submit_speed_score(p_elapsed, p_nickname)` | `speed_scores`, 10건 | `supabase/speed_scores.sql` |

> 반사신경은 실제 DB 스키마와 정책을 저장소에서 확인할 수 없습니다. 아래 SQL은 **코드가 기대하는 형태**이며 운영 DB를 그대로 옮긴 것이 아닙니다.

```sql
create table if not exists public.reflex_scores (
  id         bigint generated always as identity primary key,
  latency_ms integer not null,
  nickname   text not null,
  created_at timestamptz not null default now()
);
```

### 권한 원칙

브라우저에 들어가는 키는 공개된 것과 같으므로 보호는 RLS와 DB 함수가 맡아야 합니다.

| 대상 | anon 권한 |
|---|---|
| `reflex_scores`, `speed_scores` | select만. 저장은 `security definer` RPC로만 |

### 1 to 48 저장 규칙

- 7,000~600,000ms를 벗어난 기록은 오류 없이 버립니다.
- 닉네임은 10자 이하의 한글, 영문, 숫자, `_`만 허용합니다.
- 저장 후 11위 이하는 삭제합니다.

### 닉네임 검증

클라이언트 규칙은 `src/lib/nickname.ts`에 있습니다. RPC를 직접 호출하면 우회되므로 DB 함수에도 같은 규칙이 필요합니다. 현재 `submit_speed_score`에는 **비속어 검사가 없습니다**([06의 M-15](06-code-analysis.md)).
