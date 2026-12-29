import { useEffect, useImperativeHandle, useRef, type Ref } from "react";
import { createSparks, fitCanvas, syncNeonTheme } from "../lib/neon";

export type BurstHandle = {
  /** 화면 좌표(clientX, clientY)에서 불꽃을 터뜨린다 */
  burst: (clientX: number, clientY: number, color: string, count?: number, speed?: number, life?: number) => void;
  ring: (clientX: number, clientY: number, color: string, speed?: number) => void;
};

/** 부모를 덮는 투명한 불꽃 판. 터진 것이 있는 동안에만 그린다. */
export default function BurstCanvas({ ref, gravity = 500 }: { ref?: Ref<BurstHandle>; gravity?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controlRef = useRef<BurstHandle | null>(null);

  useImperativeHandle(ref, () => ({
    burst: (...args) => controlRef.current?.burst(...args),
    ring: (...args) => controlRef.current?.ring(...args),
  }), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const root = canvas?.parentElement;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !root || !ctx) return;

    const sparks = createSparks();
    let dpr = 1;
    let raf = 0;
    let last = 0;
    let until = 0; // 이 시각까지는 살아 있는 불꽃이 있다
    const stopFit = fitCanvas(canvas, root, (_w, _h, d) => {
      dpr = d;
    });

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      syncNeonTheme();
      sparks.update(dt, gravity);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sparks.draw(ctx);
      raf = now < until ? requestAnimationFrame(frame) : 0;
    };
    const wake = (life: number) => {
      const now = performance.now();
      // 프레임이 밀리면 불꽃 시간이 느리게 흐르므로 넉넉히 잡는다
      until = Math.max(until, now + life * 1000 + 600);
      if (raf) return;
      last = now;
      raf = requestAnimationFrame(frame);
    };
    const local = (x: number, y: number) => {
      const box = canvas.getBoundingClientRect();
      return { x: x - box.left, y: y - box.top };
    };

    controlRef.current = {
      burst: (cx, cy, color, count = 14, speed = 260, life = 0.5) => {
        const p = local(cx, cy);
        sparks.burst(p.x, p.y, color, count, speed, 7, life);
        wake(life);
      },
      ring: (cx, cy, color, speed = 220) => {
        const p = local(cx, cy);
        sparks.ring(p.x, p.y, color, speed);
        wake(0.45);
      },
    };

    return () => {
      controlRef.current = null;
      stopFit();
      cancelAnimationFrame(raf);
    };
  }, [gravity]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 z-20 h-full w-full" />;
}
