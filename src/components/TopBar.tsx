import { useNavigate } from "react-router-dom";
import Logo from "./Logo";
import ThemeMenu from "./ThemeMenu";

export default function TopBar() {
  const navigate = useNavigate();

  return (
    // relative: 로고는 가운데 정렬을 유지하고 버튼만 우측에 겹쳐 배치하기 위함
    // z-20: 테마 메뉴가 본문 위로 펼쳐지도록
    <header
      onClick={() => navigate("/")}
      className="relative z-20 h-14 flex items-center justify-center px-4 bg-slate-800 border-b border-slate-700 shadow-sm cursor-pointer select-none hover:bg-slate-700 transition-colors"
    >
      {/* 로고에 워드마크가 포함되어 있어 별도 텍스트를 두지 않음.
          인라인 SVG + currentColor 라서 text-strong 으로 테마에 맞춰 색이 바뀐다.
          (라이트=거의 검정, 다크=흰색) */}
      <Logo className="h-7 w-auto text-strong" />

      <ThemeMenu />
    </header>
  );
}
