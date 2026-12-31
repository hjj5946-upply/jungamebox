/**
 * 화면마다 다른 검색용 제목과 설명.
 * 빌드할 때 vite.config.ts 가 이 목록으로 주소별 HTML 과 sitemap.xml 을 만들고,
 * 화면을 옮길 때는 SeoHead 가 같은 값을 쓴다. 게임을 추가하면 여기와 seoGuide.ts 에도 추가한다.
 */

export const SITE = "https://jun-gamebox.com";
export const SITE_NAME = "JJang Games";

export type SeoPage = {
  path: string;
  /** 화면에 쓰는 이름 */
  name: string;
  title: string;
  description: string;
};

export const SEO_PAGES: SeoPage[] = [
  {
    path: "/", name: "홈",
    title: "JJang Games 짱게임즈 - 설치 없이 바로 하는 무료 미니게임",
    description: "돌림판, 사다리타기, 제비뽑기, 로또번호 생성부터 무기강화, 젤리키우기, 벽돌깨기, 탑 쌓기, 스도쿠까지. 설치와 로그인 없이 휴대폰과 PC에서 바로 즐기는 무료 미니게임 22종.",
  },
  {
    path: "/games/reflexes", name: "반사신경",
    title: "반사신경 테스트 - 내 반응속도는 몇 ms? | JJang Games",
    description: "화면이 번쩍이는 순간 누르세요. 거북이부터 고양이까지 8명의 상대와 겨루는 반응속도 테스트입니다. 내 최고 기록과 전체 TOP 10 랭킹을 확인할 수 있어요.",
  },
  {
    path: "/games/str", name: "무기강화하기",
    title: "무기강화하기 - 검 강화 시뮬레이터 +20 도전 | JJang Games",
    description: "주방 식칼을 +20까지 강화해 보세요. 성공, 하락, 파괴의 긴장감 넘치는 검 강화 게임입니다. 골드와 무기가 자동으로 저장되어 언제든 이어서 할 수 있어요.",
  },
  {
    path: "/games/ladder", name: "사다리타기",
    title: "사다리타기 게임 - 온라인 사다리 무료 | JJang Games",
    description: "2명부터 8명까지 이름과 결과를 직접 넣어 만드는 온라인 사다리타기. 한 명씩 따라가거나 한꺼번에 출발할 수 있어 내기, 당번, 순서 정하기에 좋아요.",
  },
  {
    path: "/games/roulette", name: "돌려돌림판",
    title: "돌려돌림판 - 이름 넣고 돌리는 룰렛 돌리기 | JJang Games",
    description: "이름이나 항목을 2개부터 24개까지 넣고 돌리는 무료 온라인 돌림판. 뽑힌 항목을 빼고 이어서 돌릴 수 있어 발표자 뽑기, 메뉴 정하기, 경품 추첨에 딱 맞아요.",
  },
  {
    path: "/games/dice", name: "주사위굴리기",
    title: "주사위 굴리기 - 온라인 3D 주사위 1~5개 | JJang Games",
    description: "손가락으로 튕기거나 휴대폰을 흔들어 굴리는 3D 주사위. 1개부터 5개까지 한 번에 던지고 합계와 더블, 야찌 같은 조합을 바로 확인하세요. 보드게임에도 좋아요.",
  },
  {
    path: "/games/lotto", name: "로또번호생성",
    title: "로또번호 생성기 - 무료 로또 번호 자동 추첨 | JJang Games",
    description: "복돼지가 공을 하나씩 뱉어 뽑아 주는 로또번호 생성기. 한 번에 5게임까지 본번호 6개와 보너스 번호를 무작위로 뽑고 바로 복사할 수 있어요.",
  },
  {
    path: "/games/bingo", name: "빙고",
    title: "빙고 게임 - 5×5 숫자·단어 빙고판 만들기 | JJang Games",
    description: "숫자 빙고와 직접 단어를 넣는 주제 빙고를 무료로 즐기세요. 음식, 동물, 나라로 빈칸을 채워 주고 번호도 대신 뽑아 줘서 모임과 수업에 좋아요.",
  },
  {
    path: "/games/pinball", name: "핀볼룰렛",
    title: "핀볼룰렛 - 이름 넣고 구슬 굴리는 추첨 게임 | JJang Games",
    description: "참가자 이름을 넣으면 구슬이 핀볼 코스를 굴러 1등이나 꼴찌를 정해요. 최대 20명, 공 100개, 판마다 달라지는 코스에서 막판 역전이 터지는 추첨 게임입니다.",
  },
  {
    path: "/games/card", name: "카드뽑기",
    title: "카드뽑기 - 트럼프 카드 랜덤 뽑기 | JJang Games",
    description: "52장의 트럼프 카드에서 중복 없이 한 장씩 뽑아 보세요. 카드를 밀어 살짝 들춰 보는 쪼는 맛이 있어요. 순서 정하기, 벌칙 정하기에 좋은 랜덤 카드 뽑기입니다.",
  },
  {
    path: "/games/catsudoku", name: "색상 스도쿠",
    title: "색상 스도쿠 - 고양이 찾기 퍼즐 (퀸즈 규칙) | JJang Games",
    description: "색, 행, 열마다 한 마리씩 숨은 고양이를 찾는 논리 퍼즐. 서로 붙어 앉지 않는 고양이를 추리해 보세요. 7칸, 8칸, 10칸 크기를 무료로 무제한 즐길 수 있어요.",
  },
  {
    path: "/games/speed", name: "1 to 48",
    title: "1 to 48 - 숫자 순서대로 누르기 순발력 게임 | JJang Games",
    description: "1부터 48까지 숫자를 순서대로 가장 빨리 누르는 순발력 게임. 뽁뽁이를 터뜨리며 내 최고 기록과 겨루고 전체 TOP 10 랭킹에 도전하세요.",
  },
  {
    path: "/games/memory", name: "기억력테스트",
    title: "기억력 테스트 - 순서 외우기 두뇌 게임 | JJang Games",
    description: "젤리가 뛰어오른 순서를 외워 그대로 누르는 기억력 게임. 라운드마다 길고 빨라집니다. 4마리, 6마리, 8마리 중에서 골라 내 기억력이 어디까지인지 확인해 보세요.",
  },
  {
    path: "/games/math", name: "암산의 달인",
    title: "암산의 달인 - 60초 암산 게임, 두뇌 훈련 | JJang Games",
    description: "60초 동안 덧셈, 뺄셈, 곱셈을 풀며 기와를 격파하는 암산 게임. 콤보가 길수록 더 많이 부수고, 결과에 따라 흰띠부터 검은띠까지 승급합니다.",
  },
  {
    path: "/games/namepick", name: "제비뽑기",
    title: "제비뽑기 - 이름 뽑기, 랜덤 추첨 | JJang Games",
    description: "최대 40명의 이름을 넣고 한 번에 1명부터 5명까지 뽑는 온라인 제비뽑기. 뽑힌 사람을 빼고 다시 뽑을 수 있어 발표자, 당번, 이벤트 당첨자 추첨에 좋아요.",
  },
  {
    path: "/games/order", name: "1빠정하기",
    title: "1빠정하기 - 달리기로 순서 정하기 게임 | JJang Games",
    description: "2명부터 10명까지 이름을 넣으면 운동회 달리기로 순위를 정해 줘요. 넘어지고 역전하는 실시간 중계까지, 순서 정하기와 커피 내기가 재밌어지는 게임입니다.",
  },
  {
    path: "/games/color", name: "스투룹테스트",
    title: "스투룹 테스트 - 색깔과 글자 집중력 게임 | JJang Games",
    description: "글자의 뜻과 실제 색이 같은지 45초 동안 빠르게 고르는 스트룹(스투룹) 테스트. 헷갈리는 색과 글자로 집중력과 순간 판단력을 시험해 보세요.",
  },
  {
    path: "/games/sudoku", name: "스도쿠",
    title: "스도쿠 무료 게임 - 쉬움부터 극한까지 6단계 | JJang Games",
    description: "광고 없이 깔끔하게 즐기는 무료 온라인 스도쿠. 난이도 6단계, 메모, 되돌리기, 이어 하기를 지원하고 난이도별 최고 기록이 저장됩니다.",
  },
  {
    path: "/games/timing", name: "타이밍캐치",
    title: "타이밍캐치 - 10초 맞추기 게임 | JJang Games",
    description: "정확히 10.00초에 멈출 수 있나요? 10초 맞추기와 움직이는 막대를 가운데에 멈추는 타이밍 게임. 친구와 번갈아 하는 내기 게임으로도 좋아요.",
  },
  {
    path: "/games/reading", name: "나도아나운서",
    title: "나도아나운서 - 발음 연습 게임, 잰말놀이 | JJang Games",
    description: "간장 공장 공장장 같은 어려운 문장을 생방송 앵커처럼 읽어 보세요. 읽은 속도로 시청률이 정해지는 발음 연습 게임으로, 난이도 3단계를 무료로 즐길 수 있어요.",
  },
  {
    path: "/games/jelly", name: "젤리키우기",
    title: "젤리키우기 - 방치형 젤리 공장 클리커 게임 | JJang Games",
    description: "젤리를 눌러 돈을 벌고 기계 16종으로 공장을 키우는 방치형 클리커 게임. 12단계 진화, 젤리 도감 36종, 공장 이전까지. 꺼 둔 동안에도 돈이 쌓이고 자동으로 저장돼요.",
  },
  {
    path: "/games/brick", name: "벽돌깨기",
    title: "벽돌깨기 - 강화하고 보스 잡는 로그라이크 벽돌깨기 | JJang Games",
    description: "방향을 정해 쏘면 수십, 수백 개로 불어난 공이 벽돌을 부수는 벽돌깨기 게임. 강화를 모아 새로운 기술로 진화시키고 10라운드마다 보스와 싸웁니다. 설치 없이 하고, 껐다 켜도 이어집니다.",
  },
  {
    path: "/games/tower", name: "탑 쌓기",
    title: "탑 쌓기 게임 - 타이밍 맞춰 우주까지 | JJang Games",
    description: "움직이는 층을 딱 맞춰 쌓아 올리는 한 손가락 타이밍 게임. 어긋난 만큼 잘려 나가고, 완벽하게 이어 쌓으면 다시 넓어져요. 우주까지 올라가 전체 TOP 10 랭킹에 도전하세요.",
  },
  {
    path: "/games/planet", name: "행성 합치기",
    title: "행성 합치기 - 달에서 블랙홀까지 키우는 우주 합치기 게임 | JJang Games",
    description: "같은 행성끼리 부딪혀 더 큰 행성으로 키우는 합치기 게임. 사방에서 가운데로 쏘아 넣어 운석에서 지구, 목성, 태양을 지나 블랙홀까지 만들어 보세요. 설치 없이 하고, 껐다 켜도 이어집니다.",
  },
  {
    path: "/terms", name: "이용약관",
    title: "이용약관 | JJang Games",
    description: "JJang Games의 서비스 성격, 책임의 한계, 지식재산권과 문의 방법을 안내합니다.",
  },
];
