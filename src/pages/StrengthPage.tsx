import { useEffect, useRef, useState } from "react";
import GameLayout from "../layouts/GameLayout";
import { gsap } from "gsap";

// 이미지 임포트 (기존 경로 유지)
import sword0 from "../assets/sword0.webp";
import sword1 from "../assets/sword1.webp";
import sword2 from "../assets/sword2.webp";
import sword3 from "../assets/sword3.webp";
import sword4 from "../assets/sword4.webp";
import sword5 from "../assets/sword5.webp";
import sword6 from "../assets/sword6.webp";
import sword7 from "../assets/sword7.webp";
import sword8 from "../assets/sword8.webp";
import sword9 from "../assets/sword9.webp";
import sword10 from "../assets/sword10.webp";
import sword11 from "../assets/sword11.webp";
import sword12 from "../assets/sword12.webp";
import sword13 from "../assets/sword13.webp";
import sword14 from "../assets/sword14.webp";
import sword15 from "../assets/sword15.webp";
import sword16 from "../assets/sword16.webp";
import sword17 from "../assets/sword17.webp";
import sword18 from "../assets/sword18.webp";
import sword19 from "../assets/sword19.webp";
import sword20 from "../assets/sword20.webp";
import WeaponImage from '../assets/weapon_w.webp';

// 데이터 설정
const SWORD_IMAGES = [
  sword0, sword1, sword2, sword3, sword4, sword5, sword6, sword7, sword8, sword9,
  sword10, sword11, sword12, sword13, sword14, sword15, sword16, sword17, sword18, sword19, sword20,
];

const SWORD_NAMES = [
  "주방 식칼", "삼각자마다르", "닌자도", "한아비", "텐겐 일륜도", "미츠리 일륜도", "귀검사의 검",
  "그륜힐", "광선검", "전기 검", "나스쥬로 검", "염화 카타나", "렌고쿠 일륜도", "토르의 망치",
  "수절포정", "쿠사나기", "엑스칼리버", "무한의대검", "황제드라몬 소드", "K2 소총", "태극기",
];

const PROTECTION_COST = 40000;
// keep: 실패했지만 단계 유지(+10 이하), drop: 실패로 한 단계 하락
type EnhanceResult = "success" | "keep" | "drop" | "destroy";

export default function StrengthPage() {
  const [level, setLevel] = useState(0);
  const [gold, setGold] = useState(100000);
  const [isEnhancing, setIsEnhancing] = useState(false);
  // 파괴 후 보호권 여부가 정해질 때까지 버튼을 잠근다 (이 사이 판매하면 무기가 복제됨)
  const [isDestroying, setIsDestroying] = useState(false);
  const [result, setResult] = useState<EnhanceResult | null>(null);
  const [totalSpent, setTotalSpent] = useState(0);
  const [totalEarned, setTotalEarned] = useState(0);
  const [stats, setStats] = useState({ success: 0, fail: 0, destroy: 0, sold: 0, protected: 0 });

  // Refs for Animation
  const cardRef = useRef<HTMLDivElement>(null);
  const weaponRef = useRef<HTMLDivElement>(null);
  const flashRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<number | undefined>(undefined);

  // 강화 도중 페이지를 떠나면 결과 타이머(확인창)와 무한 회전을 정리
  useEffect(() => {
    const targets = [cardRef.current, weaponRef.current, flashRef.current];
    return () => {
      window.clearTimeout(timerRef.current);
      gsap.killTweensOf(targets);
    };
  }, []);

  const isBusy = isEnhancing || isDestroying;

  // 밸런스 함수들
  const getCost = (lv: number) => {
    if (lv <= 3) return 500;
    if (lv <= 5) return 700;
    if (lv <= 7) return 2000;
    if (lv <= 8) return 3000;
    if (lv <= 10) return 5000;
    if (lv <= 12) return 7000;
    if (lv <= 13) return 10000;
    if (lv <= 14) return 15000;
    if (lv <= 15) return 25000;
    if (lv <= 18) return 50000;
    return 70000;
  };

  const getSellPrice = (lv: number) => {
    const prices = [0, 500, 1000, 2500, 4000, 6000, 10000, 15000, 20000, 25000, 30000, 50000, 70000, 100000, 140000, 170000, 250000, 500000, 800000, 1300000, 3000000];
    return prices[lv] || 0;
  };

  const getProbability = (lv: number) => {
    if (lv <= 5) return { success: 100, fail: 0, destroy: 0 };
    if (lv <= 10) return { success: 85, fail: 15, destroy: 0 };
    if (lv <= 13) return { success: 75, fail: 25, destroy: 0 };
    if (lv <= 15) return { success: 65, fail: 30, destroy: 5 };
    if (lv === 16) return { success: 50, fail: 35, destroy: 15 };
    if (lv === 17) return { success: 40, fail: 40, destroy: 20 };
    if (lv === 18) return { success: 30, fail: 40, destroy: 30 };
    if (lv === 19) return { success: 15, fail: 45, destroy: 40 };
    return { success: 10, fail: 30, destroy: 60 };
  };

  const getZoneColor = (lv: number) => {
    if (lv >= 16) return "border-red-500 shadow-[0_0_25px_rgba(239,68,68,0.4)]";
    if (lv >= 11) return "border-yellow-500 shadow-[0_0_20px_rgba(234,179,8,0.3)]";
    return "border-slate-600";
  };

  const handleEnhance = () => {
    const cost = getCost(level);
    if (gold < cost || level >= 20 || isBusy) return;
    const goldAfterCost = gold - cost;

    setIsEnhancing(true);
    setResult(null);
    setGold(prev => prev - cost);
    setTotalSpent(prev => prev + cost);

    // 1. 강화 애니메이션 시작 (GSAP 타임라인 생성)
    const tl = gsap.timeline();
    
    // 처음엔 살짝 커지면서 한 바퀴 돌고, 그 뒤부턴 무한 회전!
    tl.to(weaponRef.current, { 
      scale: 1.2, 
      rotation: 360, 
      duration: 0.4, 
      ease: "power2.inOut" 
    })
    .to(weaponRef.current, { 
      rotation: "+=360", 
      repeat: -1, // 무한 반복
      duration: 0.2, 
      ease: "none" 
    });

    // 화면(카드)도 미세하게 떨리게 해서 긴장감 추가
    // (repeat 는 홀수여야 yoyo 가 원위치에서 끝난다)
    gsap.to(cardRef.current, { x: 2, yoyo: true, repeat: 21, duration: 0.05 });

    timerRef.current = window.setTimeout(() => {
      // 애니메이션 종료 처리: 무한 회전 중지 및 원래 상태로 복구
      tl.kill(); 
      gsap.to(weaponRef.current, { 
        rotation: 0, 
        scale: 1, 
        duration: 0.3, 
        ease: "back.out(1.7)" 
      });

      const prob = getProbability(level);
      const rand = Math.random() * 100;
      const currentLevel = level;

      // 결과 판정
      if (rand < prob.success) {
        // [성공]
        setResult("success");
        setLevel(prev => prev + 1);
        setStats(prev => ({ ...prev, success: prev.success + 1 }));
        
        gsap.fromTo(flashRef.current, 
          { opacity: 0, scale: 0.5 }, 
          { opacity: 0.6, scale: 2, duration: 0.4, onComplete: () => gsap.to(flashRef.current, { opacity: 0 }) }
        );
      } else if (rand < prob.success + prob.fail) {
        // [실패]
        const drops = level > 10;
        setResult(drops ? "drop" : "keep");
        if (drops) setLevel(prev => prev - 1);
        setStats(prev => ({ ...prev, fail: prev.fail + 1 }));
        
        // 아래로 툭 떨어지는 느낌
        gsap.to(weaponRef.current, { y: 15, duration: 0.2, yoyo: true, repeat: 1 });
      } else {
        // [파괴]
        setResult("destroy");
        setStats(prev => ({ ...prev, destroy: prev.destroy + 1 }));
        
        // 화면 흔들림 크게!
        gsap.to(cardRef.current, { x: 10, yoyo: true, repeat: 9, duration: 0.05 });
        
        // 파괴 보호권 로직
        setIsDestroying(true);
        timerRef.current = window.setTimeout(() => {
          if (goldAfterCost >= PROTECTION_COST) {
            if (confirm(`💥 무기가 파괴되었습니다!\n🛡️ 보호권을 사용하여 +${currentLevel}을 유지하시겠습니까?\n(비용: ${PROTECTION_COST.toLocaleString()}G)`)) {
              setGold(prev => prev - PROTECTION_COST);
              setTotalSpent(prev => prev + PROTECTION_COST);
              setStats(prev => ({ ...prev, protected: prev.protected + 1 }));
              setLevel(currentLevel);
              setResult(null);
              alert("보호권으로 무기를 지켰습니다!");
            } else { setLevel(0); }
          } else { alert("골드가 부족해 무기가 소멸되었습니다."); setLevel(0); }
          setIsDestroying(false);
        }, 500);
      }
      
      setIsEnhancing(false);
    }, 1200);
  };

  const handleSell = () => {
    if (level === 0 || isBusy) return;
    const price = getSellPrice(level);
    if (confirm(`+${level} 무기를 ${price.toLocaleString()}G에 판매하시겠습니까?`)) {
      setGold(prev => prev + price);
      setTotalEarned(prev => prev + price);
      setStats(prev => ({ ...prev, sold: prev.sold + 1 }));
      setLevel(0);
      setResult(null);
    }
  };

  return (
    <GameLayout title="무기 강화하기">
      <div className="flex flex-col items-center gap-6 p-4 max-w-md mx-auto">
        
        {/* 골드 정보 리뉴얼 */}
        <div className="w-full grid grid-cols-2 gap-3">
          <div className="bg-slate-800 p-3 rounded-xl border border-veil/5">
            <p className="text-[10px] text-slate-400 font-bold uppercase">My Assets</p>
            <p className="text-lg font-black text-yellow-400">{gold.toLocaleString()} G</p>
          </div>
          <div className="bg-slate-800 p-3 rounded-xl border border-veil/5">
            <p className="text-[10px] text-slate-400 font-bold uppercase">Cost</p>
            <p className="text-lg font-black text-orange-500">{getCost(level).toLocaleString()} G</p>
          </div>
        </div>

        {/* 메인 강화 카드 */}
        <div ref={cardRef} className={`w-full bg-slate-800 rounded-[2rem] p-6 flex flex-col items-center gap-5 border-2 transition-all duration-500 ${getZoneColor(level)}`}>
          
          <div className="relative w-40 h-40 flex items-center justify-center bg-slate-900/50 rounded-2xl overflow-hidden shadow-inner">
            <div ref={flashRef} className="absolute inset-0 bg-yellow-400 rounded-full blur-2xl opacity-0" />
            <div ref={weaponRef} className="z-10 w-32 h-32">
              <img src={isEnhancing ? WeaponImage : SWORD_IMAGES[level]} className={`w-full h-full object-contain ${isEnhancing ? 'animate-pulse' : ''}`} alt="sword" />
            </div>
          </div>

          <div className="text-center">
            <p className="text-blue-500 font-black text-lg">+{level}</p>
            <h2 className="text-2xl font-bold text-strong mt-1">{SWORD_NAMES[level]}</h2>
          </div>

          {/* 판매가 및 확률 정보 */}
          <div className="w-full space-y-2">
            <div className="flex justify-between text-xs px-1">
              <span className="text-slate-500">판매 가치</span>
              <span className="text-emerald-400 font-bold">{getSellPrice(level).toLocaleString()} G</span>
            </div>
            <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden flex">
              <div className="bg-green-500 h-full" style={{ width: `${getProbability(level).success}%` }} />
              <div className="bg-orange-500 h-full" style={{ width: `${getProbability(level).fail}%` }} />
              <div className="bg-red-600 h-full" style={{ width: `${getProbability(level).destroy}%` }} />
            </div>
          </div>

          {/* 결과 메시지 */}
          <div className="h-6">
            {result === "success" && <p className="text-green-400 font-bold animate-bounce">✨ 강화 성공!</p>}
            {result === "keep" && <p className="text-orange-400 font-bold">😢 강화 실패! 단계 유지</p>}
            {result === "drop" && <p className="text-orange-400 font-bold">😢 강화 실패! 1단계 하락</p>}
            {result === "destroy" && <p className="text-red-500 font-bold uppercase">💥 Destroyed</p>}
          </div>

          {/* 버튼 세트 */}
          <div className="w-full flex gap-2">
            <button
              onClick={handleEnhance}
              disabled={isBusy || level >= 20 || gold < getCost(level)}
              className="flex-[2] py-4 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:from-slate-700 disabled:to-slate-700 text-white disabled:text-slate-400 font-black rounded-xl transition-all active:scale-95 shadow-lg shadow-indigo-900/20"
            >
              {isEnhancing ? "강화 중..." : "강화하기"}
            </button>
            <button
              onClick={handleSell}
              disabled={level === 0 || isBusy}
              className="flex-1 py-4 bg-slate-700 hover:bg-slate-600 text-strong font-bold rounded-xl transition-all"
            >
              판매
            </button>
          </div>
        </div>

        {/* 보호권 안내 카드 */}
        <div className="w-full bg-indigo-900/20 border border-indigo-500/30 rounded-xl p-3 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <span className="text-lg">🛡️</span>
            <div>
              <p className="text-strong text-xs font-bold">파괴 보호권 자동 대기</p>
              <p className="text-[10px] text-slate-400">파괴 시 {PROTECTION_COST.toLocaleString()}G 소모</p>
            </div>
          </div>
          <span className={`text-xs font-bold ${gold >= PROTECTION_COST ? 'text-green-400' : 'text-red-400'}`}>
            {gold >= PROTECTION_COST ? "구매 가능" : "잔액 부족"}
          </span>
        </div>

        {/* 통계 섹션 (접이식 느낌으로 슬림하게) */}
        <div className="w-full bg-slate-900/50 rounded-2xl p-4 text-[11px]">
          <h3 className="text-slate-500 font-bold mb-2 tracking-widest uppercase">Performance Stats</h3>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-slate-300">
            <div className="flex justify-between"><span>성공</span><span className="text-green-500">{stats.success}</span></div>
            <div className="flex justify-between"><span>실패</span><span className="text-orange-500">{stats.fail}</span></div>
            <div className="flex justify-between"><span>파괴</span><span className="text-red-500">{stats.destroy}</span></div>
            <div className="flex justify-between"><span>보호</span><span className="text-blue-400">{stats.protected}</span></div>
            <div className="col-span-2 border-t border-veil/5 my-1 pt-1 flex justify-between">
              <span className="text-slate-400">순수익</span>
              <span className={`font-bold ${totalEarned - totalSpent >= 0 ? 'text-yellow-400' : 'text-red-400'}`}>
                {(totalEarned - totalSpent).toLocaleString()} G
              </span>
            </div>
          </div>
        </div>

        <button onClick={() => confirm("초기화하시겠습니까?") && window.location.reload()} className="text-slate-600 text-[10px] underline">RESET DATA</button>
      </div>
    </GameLayout>
  );
}
