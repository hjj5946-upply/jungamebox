/** 짧은 진동. 지원하지 않는 기기(iOS 사파리 등)에서는 무시된다. */
export function vibrate(pattern: number | number[]) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // 사용자 제스처 없이 호출되면 막는 브라우저가 있다 → 무시
  }
}
