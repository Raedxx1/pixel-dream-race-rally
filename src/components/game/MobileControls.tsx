import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { ArrowUp, ChevronsRight, Sparkles, Crosshair } from "lucide-react";
import { Button } from "@/components/ui/button";
import { C } from "@/game/sim";
import { IN_ATTACK, IN_DASH, IN_JUMP, IN_RANGED } from "@/game/input";
import { touchDirection, type TouchInputs, type TouchSettings } from "@/game/touchControls";

export function MobileControls({ settings, inputs, charge = 0, cooldown = 0 }: { settings: TouchSettings; inputs: TouchInputs; charge?: number; cooldown?: number }) {
  const zone = useRef<HTMLDivElement>(null);
  const stick = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const owner = useRef<number | null>(null);
  const origin = useRef({ x: 0, y: 0, radius: 40 });
  const [held, setHeld] = useState(0);
  useEffect(() => {
    const reset = () => {
      inputs.clear(); owner.current = null; setHeld(0);
      if (stick.current) { stick.current.style.left = ""; stick.current.style.top = ""; stick.current.dataset['active'] = "false"; }
      if (knob.current) knob.current.style.transform = "translate(-50%, -50%)";
    };
    window.addEventListener("resize", reset);
    return () => { window.removeEventListener("resize", reset); inputs.clear(); };
  }, [inputs]);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const { x, y, radius } = origin.current;
    const direction = touchDirection(e.clientX - x, e.clientY - y, radius, settings.sensitivity / 100);
    inputs.set(e.pointerId, direction.input);
    if (knob.current) knob.current.style.transform = `translate(calc(-50% + ${direction.x * radius}px), calc(-50% + ${direction.y * radius}px))`;
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    if (owner.current !== e.pointerId) return;
    inputs.release(e.pointerId);
    owner.current = null;
    if (stick.current) { stick.current.style.left = ""; stick.current.style.top = ""; stick.current.dataset['active'] = "false"; }
    if (knob.current) knob.current.style.transform = "translate(-50%, -50%)";
  };
  const action = (bit: number, label: string, Icon: typeof ArrowUp, name: string) => <Button
    key={bit} type="button" variant="ghost" aria-label={label} title={label} aria-pressed={(held & bit) !== 0}
    className={`touch-control-button touch-control-button--${name}`} data-active={(held & bit) !== 0}
    onContextMenu={e => e.preventDefault()}
    onPointerDown={e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setHeld(inputs.set(e.pointerId, bit, true)); }}
    onPointerUp={e => setHeld(inputs.release(e.pointerId))}
    onPointerCancel={e => setHeld(inputs.release(e.pointerId))}
    onLostPointerCapture={e => setHeld(inputs.release(e.pointerId))}
  >{bit === IN_ATTACK && <svg className="touch-charge-ring" viewBox="0 0 64 64" aria-hidden="true" data-ready={charge >= C.chargeFrames} data-cooling={cooldown > 0}>
    <circle cx="32" cy="32" r="29" fill="none" stroke="currentColor" strokeWidth="3" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - 100 * (cooldown > 0 ? 1 - cooldown / C.finisherCooldown : charge / C.chargeFrames)} />
  </svg>}<Icon aria-hidden="true" /><span>{label}</span></Button>;

  return <div className="touch-controls" dir="ltr" data-left-handed={settings.leftHanded}
    style={{ "--touch-scale": settings.size / 100, "--touch-opacity": settings.opacity / 100 } as CSSProperties}>
    <div ref={zone} className="touch-movement-zone" role="group" aria-label="عصا الحركة"
      onContextMenu={e => e.preventDefault()}
      onPointerDown={e => {
        if (owner.current !== null || !stick.current) return;
        e.preventDefault(); owner.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId);
        const rect = e.currentTarget.getBoundingClientRect();
        const size = stick.current.getBoundingClientRect().width;
        if (settings.floating) {
          const x = Math.max(size / 2, Math.min(rect.width - size / 2, e.clientX - rect.left));
          const y = Math.max(size / 2, Math.min(rect.height - size / 2, e.clientY - rect.top));
          stick.current.style.left = `${x}px`; stick.current.style.top = `${y}px`;
        }
        const base = stick.current.getBoundingClientRect();
        origin.current = { x: base.left + base.width / 2, y: base.top + base.height / 2, radius: base.width * .3 };
        stick.current.dataset['active'] = "true";
        move(e);
      }}
      onPointerMove={e => { if (owner.current === e.pointerId) move(e); }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <div ref={stick} className="touch-joystick">
        <span className="touch-joystick__axis touch-joystick__axis--horizontal" />
        <span className="touch-joystick__axis touch-joystick__axis--vertical" />
        <div ref={knob} className="touch-joystick__knob" />
      </div>
    </div>
    <div className="touch-control-actions">
      {action(IN_ATTACK, "ضرب", Sparkles, "attack")}
      {action(IN_RANGED, "بعيدة", Crosshair, "ranged")}
      {action(IN_DASH, "اندفاع", ChevronsRight, "dash")}
      {action(IN_JUMP, "قفز", ArrowUp, "jump")}
    </div>
  </div>;
}