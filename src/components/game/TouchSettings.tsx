import { Button } from "@/components/ui/button";
import { DEFAULT_TOUCH, type TouchSettings as Settings } from "@/game/touchControls";

export function TouchSettings({ settings, onChange }: { settings: Settings; onChange: (settings: Settings) => void }) {
  return <section className="touch-settings w-full space-y-3 text-start" dir="rtl" aria-label="إعدادات تحكم الجوال">
    <div className="flex items-center justify-between gap-2">
      <h2 className="font-black text-primary">تحكم الجوال</h2>
      <Button variant="ghost" size="sm" onClick={() => onChange({ ...DEFAULT_TOUCH })}>إعادة الضبط</Button>
    </div>
    {([
      ["size", "حجم الأزرار", 85, 115],
      ["opacity", "وضوح الأزرار", 35, 100],
      ["sensitivity", "منطقة سكون العصا", 12, 35],
    ] as const).map(([key, label, min, max]) => <label key={key} className="block text-xs font-bold">
      <span className="flex justify-between"><span>{label}</span><span className="tabular-nums text-accent">{settings[key]}%</span></span>
      <input className="mt-1 h-8 w-full accent-primary" type="range" aria-label={label} min={min} max={max} value={settings[key]} onChange={e => onChange({ ...settings, [key]: Number(e.target.value) })} />
    </label>)}
    <div className="flex flex-wrap gap-x-5 gap-y-3 text-xs font-bold">
      <label className="flex min-h-11 items-center gap-2"><input className="size-5 accent-primary" type="checkbox" checked={settings.leftHanded} onChange={e => onChange({ ...settings, leftHanded: e.target.checked })} />تبديل جهة الأزرار</label>
      <label className="flex min-h-11 items-center gap-2"><input className="size-5 accent-primary" type="checkbox" checked={settings.floating} onChange={e => onChange({ ...settings, floating: e.target.checked })} />عصا مرنة</label>
    </div>
  </section>;
}