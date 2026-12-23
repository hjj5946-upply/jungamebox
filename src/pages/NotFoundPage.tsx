import Notice from "../components/Notice";

export default function NotFoundPage() {
  return (
    <Notice
      title="페이지 없음"
      emoji="🔍"
      heading="페이지를 찾을 수 없어요"
      description="주소가 바뀌었거나 지금은 없는 게임이에요."
    />
  );
}
