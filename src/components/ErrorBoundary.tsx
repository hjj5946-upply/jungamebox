import { Component, type ErrorInfo, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import Notice from "./Notice";

type Props = { children: ReactNode };
type State = { hasError: boolean };

class Boundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[JJang Games] 화면을 그리는 중 오류", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <Notice
        title="오류"
        emoji="🙀"
        heading="문제가 생겼어요"
        description="다시 시도하거나 다른 게임을 즐겨 보세요."
        action={
          <button
            onClick={() => window.location.reload()}
            className="rounded-xl bg-slate-700 px-6 py-3 font-semibold text-strong transition-colors hover:bg-slate-600"
          >
            다시 시도
          </button>
        }
      />
    );
  }
}

/**
 * 게임 하나에서 난 오류가 앱 전체를 멈추지 않게 막는다.
 * 주소를 key 로 써서 다른 화면으로 이동하면 오류 상태가 풀린다.
 */
export default function ErrorBoundary({ children }: Props) {
  const { pathname } = useLocation();
  return <Boundary key={pathname}>{children}</Boundary>;
}
