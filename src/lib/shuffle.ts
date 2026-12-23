/**
 * 배열을 고르게 섞은 새 배열을 반환한다 (Fisher–Yates).
 * sort(() => Math.random() - 0.5) 는 결과가 특정 자리로 치우치므로 쓰지 않는다.
 */
export function shuffle<T>(items: readonly T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
