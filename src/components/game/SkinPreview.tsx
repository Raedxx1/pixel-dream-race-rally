import { useEffect, useRef } from "react";

import { buildDream } from "@/game/render";
import { phaseFor, skinById, type PoseState, type SkinId } from "@/game/skins";
import { getSkinCanvas } from "@/game/skinSprites";

const LOGICAL = 32;

/** Small live preview of a skin: runs while `active`, breathes while idle. */
export function SkinPreview({ skinId, active }: { skinId: SkinId; active: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    ctx.imageSmoothingEnabled = false;
    const def = skinById(skinId);
    const dream = def.paint ? null : buildDream(null);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let t = 0;
    let raf = 0;
    const draw = () => {
      t += reduced ? 0 : 1;
      ctx.clearRect(0, 0, LOGICAL, LOGICAL);
      // ground line
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(2, LOGICAL - 3, LOGICAL - 4, 1);
      const st: PoseState = active ? "run" : "idle";
      const frame = dream ?? getSkinCanvas(def, { st, ph: phaseFor(st, t) });
      if (frame) {
        const bob = dream ? Math.round(Math.abs(Math.sin(t / (active ? 3 : 20))) * (active ? 2 : 1)) : 0;
        ctx.drawImage(frame, Math.round((LOGICAL - frame.width) / 2), LOGICAL - 3 - frame.height - bob);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [skinId, active]);

  return (
    <canvas
      ref={ref}
      width={LOGICAL}
      height={LOGICAL}
      aria-hidden="true"
      className="h-16 w-16 [image-rendering:pixelated] md:h-24 md:w-24"
    />
  );
}
