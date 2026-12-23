import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import GameLayout from "../layouts/GameLayout";

type NoticeProps = {
  title: string;
  emoji: string;
  heading: string;
  description: string;
  /** "홈으로 가기" 옆에 둘 추가 버튼 */
  action?: ReactNode;
};

/** 게임 대신 보여 주는 안내 화면 (없는 주소, 오류) */
export default function Notice({ title, emoji, heading, description, action }: NoticeProps) {
  return (
    <GameLayout title={title}>
      <div className="flex flex-col items-center pt-24 text-center">
        <div className="text-6xl">{emoji}</div>
        <h2 className="mt-6 text-xl font-bold text-strong">{heading}</h2>
        <p className="mt-2 text-sm text-slate-400">{description}</p>
        <div className="mt-8 flex gap-3">
          {action}
          <Link
            to="/"
            className="rounded-xl bg-blue-600 px-6 py-3 font-semibold text-white transition-colors hover:bg-blue-700"
          >
            홈으로 가기
          </Link>
        </div>
      </div>
    </GameLayout>
  );
}
