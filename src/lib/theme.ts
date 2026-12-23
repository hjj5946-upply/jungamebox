import { useSyncExternalStore } from "react";

/**
 * 라이트/다크/시스템 테마 상태.
 *
 * - 기본값은 라이트. 저장된 값이 없으면 시스템 설정과 무관하게 라이트로 시작한다.
 * - "system" 은 기기 설정을 따르고, 기기 설정이 바뀌면 바로 반영한다.
 * - 사용자가 직접 고른 값만 저장한다.
 * - html 요소의 .dark 클래스로 전환하고(tailwind darkMode: "class"),
 *   실제 색은 src/index.css 의 CSS 변수가 담당한다.
 * - 첫 페인트 전에 index.html 의 인라인 스크립트가 같은 로직으로 클래스를 미리 붙여
 *   새로고침 시 색이 번쩍이는 현상을 막는다. (STORAGE_KEY 를 바꾸면 그쪽도 같이 수정)
 */

export type ThemeMode = "light" | "dark" | "system";

// 예전 키(jgb-theme)는 고르지 않은 사람에게도 "dark" 를 저장했으므로 이어받지 않는다.
const STORAGE_KEY = "jgb-theme-mode";

const systemDark = window.matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();

function readMode(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "dark" || saved === "system" ? saved : "light";
  } catch {
    // localStorage 차단 환경 → 기본값
    return "light";
  }
}

let mode = readMode();

function applyTheme() {
  const dark = mode === "dark" || (mode === "system" && systemDark.matches);
  document.documentElement.classList.toggle("dark", dark);

  // 모바일 브라우저 상단 UI 색도 함께 맞춘다.
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#0f101c" : "#f7f8fc");
}

/** 앱 시작 때 한 번 호출한다. 전환 버튼이 없는 게임 화면에서도 기기 설정 변경을 따라간다. */
export function initTheme() {
  applyTheme();
  systemDark.addEventListener("change", applyTheme);
}

export function setThemeMode(next: ThemeMode) {
  mode = next;
  applyTheme();
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // 저장 실패는 무시 — 이번 세션에만 적용된다.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, () => mode);
}
