import { useEffect, useRef, useState } from "react";
import { createForge, type Forge, type ForgeJob } from "./forge";

type Props = {
  level: number;
  /** 무기가 부서져 조각만 남은 상태 */
  broken: boolean;
  /** 진행할 연출. id 가 바뀔 때마다 한 번 재생한다 */
  job: ForgeJob | null;
  onReveal: (job: ForgeJob) => void;
  onDone: (job: ForgeJob) => void;
};

const SKIPPABLE_FROM = 11; // 뜸이 짧은 낮은 단계에는 건너뛰기를 두지 않는다

export default function ForgeStage({ level, broken, job, onReveal, onDone }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const forgeRef = useRef<Forge | null>(null);
  const startLevelRef = useRef(level);
  const callbacksRef = useRef({ onReveal, onDone });
  const [revealedId, setRevealedId] = useState(0);

  useEffect(() => {
    callbacksRef.current = { onReveal, onDone };
  }, [onReveal, onDone]);

  useEffect(() => {
    if (!wrapRef.current || !canvasRef.current) return;
    const forge = createForge(canvasRef.current, wrapRef.current, startLevelRef.current);
    forgeRef.current = forge;
    return () => {
      forge?.destroy();
      forgeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!job) return;
    forgeRef.current?.play(job, {
      onReveal: (done) => {
        setRevealedId(done.id);
        callbacksRef.current.onReveal(done);
      },
      onDone: (done) => callbacksRef.current.onDone(done),
    });
  }, [job]);

  useEffect(() => {
    if (job) return;
    if (broken) forgeRef.current?.scatter(level);
    else forgeRef.current?.sync(level);
  }, [level, broken, job]);

  const skippable = job?.kind === "enhance" && job.from >= SKIPPABLE_FROM && revealedId !== job.id;

  return (
    <div className="relative h-60">
      {/* 불꽃이 잘리지 않게 캔버스를 자리보다 넓게 잡는다 */}
      <div ref={wrapRef} className="pointer-events-none absolute -inset-x-4 -bottom-4 -top-14 z-10">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      </div>
      {skippable && (
        <button
          onClick={() => forgeRef.current?.skip()}
          className="absolute bottom-0 right-0 z-20 rounded-full bg-slate-800 px-3 py-1.5 text-xs font-semibold text-strong ring-1 ring-veil/15"
        >
          건너뛰기
        </button>
      )}
    </div>
  );
}
