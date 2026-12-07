import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { CARD_DEFS, lootWeights, cardValueText, type CardRarity } from "@/game/cards";
import { audio } from "@/game/audio";

const RARITY_LABEL: Record<CardRarity, string> = { common: "شائع", rare: "نادر", epic: "ملحمي", legendary: "أسطوري" };
const RARITY_STARS: Record<CardRarity, number> = { common: 1, rare: 2, epic: 3, legendary: 4 };

export function CardIcon({ id }: { id: string }) {
  const paths: Record<string, string> = {
    lightness: "M3 14h5v3H5v3H2v-4h1zm7-5h5v3h-3v3H8v-3H6v-2h4zm7-5h4v3h-3v3h-4V7h3z",
    far_burst: "M2 11h12v2H2zm12-5h3v3h3v6h-3v3h-3v-3h3v-6h-3z",
    fast_strike: "M13 2L4 13h6l-1 9 11-13h-7z",
    wide_burst: "M10 2h4v5h5V4h3v5h-5v6h5v5h-3v-3h-5v5h-4v-5H5v3H2v-5h5V9H2V4h3v3h5z",
    energy_shield: "M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5zm0 5l-4 5h4l-1 5 5-7h-4z",
    extended_dash: "M2 7h8v3H2zm0 7h6v3H2zm9-11h4v4h5V5h3v6h-3v2h3v6h-3v-2h-5v4h-4v-4h4v-6h-4z",
    large_reach: "M2 10h8V5h4v3h4V4h4v4h-3v8h3v4h-4v-4h-4v3h-4v-5H2z",
    hunter: "M11 2h2v6h6v2h-6v4h6v2h-6v6h-2v-6H5v-2h6v-4H5V8h6zm-8 1h3v3H3zm15 16h3v3h-3z",
    electric_dash: "M2 10h8V4h4v5h5V5h3v6h-4v3h4v6h-3v-3h-5v4h-4v-6H2z",
    fall_save: "M10 2h4v10h4l-6 6-6-6h4zm-7 17h6v3H3zm12 0h6v3h-6z",
    two_shields: "M9 3l6 2v5c0 4-3 6-6 8-3-2-6-4-6-8V5zm10 3l4 2v5c0 3-2 5-4 6l-3-3c2-1 3-2 3-4V9z",
    chain: "M7 4h6v3H9v4H6v3h4v3H4v-3H2V8h2V5h3zm10 3h3v3h2v6h-2v3h-3v3h-6v-3h4v-4h3v-3h-4V9h3z",
    earthquake: "M10 2h4v9h4l-6 6-6-6h4zM2 19h5v3H2zm7 1h6v2H9zm8-1h5v3h-5z",
    boss_barrier: "M12 2l9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6zm0 5L7 12l3 2-2 4 5-5 2 3 2-5-4-2z",
  };
  const aliases: Record<string, string> = {
    fleet_step: "lightness", quick_hands: "fast_strike", burst_fan: "wide_burst", duelist: "fast_strike",
    wind_runner: "extended_dash", long_lance: "large_reach", guard_runner: "energy_shield",
    bounty_hunter: "hunter", dash_duelist: "extended_dash", storm_hunter: "electric_dash",
    rescue_guard: "fall_save", combo_master: "chain", thunder_fist: "fast_strike", siege_breaker: "large_reach",
    storm_king: "electric_dash", phoenix: "fall_save", titan: "earthquake", dream_core: "chain",
  };
  return <svg className="chest-card__icon" viewBox="0 0 24 24" aria-hidden="true" shapeRendering="crispEdges"><path d={paths[id] ?? paths[aliases[id] ?? "lightness"]} fill="currentColor" /></svg>;
}

interface ChestOverlayProps {
  levelIndex?: number;
  offer: number[];
  picks: number[];
  loadout: number[];
  boss: boolean;
  bossName?: string;
  onPick: (index: number) => void;
}

export function ChestOverlay({ levelIndex = 0, offer, picks, loadout: liveLoadout, boss, bossName = "خشمريتا", onPick }: ChestOverlayProps) {
  // Show "before → after" against the loadout at chest open, so a second boss pick never re-rolls numbers of a claimed card.
  const [loadout] = useState(() => [...liveLoadout]);
  const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [revealed, setRevealed] = useState(reduced);
  const revealedRef = useRef(reduced);
  const [focused, setFocused] = useState(() => offer.findIndex((_, index) => !picks.includes(index)));
  const [selected, setSelected] = useState<number | null>(null);
  const selectingRef = useRef(false);
  const buttons = useRef<Array<HTMLButtonElement | null>>([]);
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  const weights = lootWeights(levelIndex, boss ? (bossName === "سولاتري" ? "solatri" : true) : false);
  const needed = Math.min(boss ? 2 : 1, offer.length);

  const reveal = useCallback(() => {
    if (revealedRef.current) return;
    revealedRef.current = true;
    setRevealed(true);
    audio.sfx("cardFlip");
    const best = Math.max(...offer.map(index => RARITY_STARS[CARD_DEFS[index]?.rarity ?? "common"]));
    if (best >= 3) audio.sfx(best === 4 ? "legendary" : "rareReveal");
  }, [offer]);

  useEffect(() => {
    selectingRef.current = false;
    setSelected(null);
    const next = offer.findIndex((_, index) => !picks.includes(index));
    if (next >= 0) setFocused(next);
  }, [offer, picks]);

  useEffect(() => {
    audio.sfx("chestOpen");
    if (reduced) return;
    timers.current.push(setTimeout(reveal, 650));
    return () => { for (const timer of timers.current) clearTimeout(timer); timers.current = []; };
  }, [reduced]);

  const pick = useCallback((index: number) => {
    if (!revealed || selectingRef.current || picks.includes(index) || offer[index] === undefined) return;
    selectingRef.current = true;
    setSelected(index);
    audio.sfx("cardPick");
    const timer = setTimeout(() => onPick(index), reduced ? 0 : 140);
    timers.current.push(timer);
  }, [offer, onPick, picks, reduced, revealed]);

  const move = useCallback((direction: number) => {
    const available = offer.map((_, index) => index).filter(index => !picks.includes(index));
    if (!available.length) return;
    const current = available.indexOf(focused);
    const next = available[(current + direction + available.length) % available.length] ?? available[0]!;
    setFocused(next);
    buttons.current[next]?.focus();
    buttons.current[next]?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", inline: "center", block: "nearest" });
  }, [focused, offer, picks, reduced]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code === "Escape") { event.preventDefault(); reveal(); return; }
      if (!revealed && (event.code === "Space" || event.code === "Enter")) { event.preventDefault(); reveal(); return; }
      if (/^Digit[1-5]$/.test(event.code)) { event.preventDefault(); pick(Number(event.code.slice(5)) - 1); return; }
      if (event.code === "ArrowLeft" || event.code === "ArrowUp") { event.preventDefault(); move(-1); }
      if (event.code === "ArrowRight" || event.code === "ArrowDown") { event.preventDefault(); move(1); }
      if (event.code === "Enter" || event.code === "Space") { event.preventDefault(); pick(focused); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [focused, move, pick, reveal, revealed]);

  useEffect(() => {
    if (typeof navigator.getGamepads !== "function") return;
    let raf = 0;
    let prior = { left: false, right: false, confirm: false };
    const poll = () => {
      const pad = Array.from(navigator.getGamepads()).find(item => item?.connected);
      const left = !!pad && ((pad.axes[0] ?? 0) < -.55 || !!pad.buttons[14]?.pressed);
      const right = !!pad && ((pad.axes[0] ?? 0) > .55 || !!pad.buttons[15]?.pressed);
      const confirm = !!pad?.buttons[0]?.pressed;
      if (left && !prior.left) move(-1);
      if (right && !prior.right) move(1);
      if (confirm && !prior.confirm) revealed ? pick(focused) : reveal();
      prior = { left, right, confirm };
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [focused, move, pick, reveal, revealed]);

  return (
    <div className={`chest-overlay ${revealed ? "is-revealed" : ""}`} dir="rtl" role="dialog" aria-modal="true" aria-labelledby="chest-title">
      <div className="chest-rays" aria-hidden="true" />
      {!revealed && <div className="chest-drop" aria-hidden="true"><span className="chest-lid" /><span className="chest-body">◆</span>{Array.from({ length: 10 }, (_, i) => <i key={i} style={{ "--spark": i } as CSSProperties} />)}</div>}
      <div className="chest-heading">
        <span className="chest-timer">المؤقت متوقف</span>
        <h2 id="chest-title">{boss ? `غنيمة ${bossName}` : "صندوق الطاقة"}</h2>
        <p>{boss && needed === 2 ? `اختر بطاقتين · ${picks.length}/${needed}` : "اختر بطاقة واحدة"}</p>
        <p className="chest-odds">حظ جديد كل جولة · فرص الرتب لكل سحبة قبل استبعاد البطاقات المكتملة</p>
        <p className="chest-odds">{(["common", "rare", "epic", "legendary"] as const).map((rarity, index) => `${RARITY_LABEL[rarity]} ${(weights[index] ?? 0) / 10}%`).join(" · ")}</p>
      </div>
      {!revealed && <button type="button" className="chest-skip" onClick={reveal}>تخطي الأنيميشن ←</button>}
      <div className="chest-cards" role="list" aria-label="البطاقات المعروضة">
        {offer.map((cardIndex, index) => {
          const card = CARD_DEFS[cardIndex]!;
          const claimed = picks.includes(index);
          const description = cardValueText(cardIndex, claimed ? loadout : liveLoadout);
          return (
            <button
              key={`${card.id}-${index}`}
              ref={node => { buttons.current[index] = node; }}
              type="button"
              role="listitem"
              data-rarity={card.rarity}
              className={`chest-card ${revealed ? "is-facing" : ""} ${selected === index ? "is-selected" : ""}`}
              style={{ "--card-order": index } as CSSProperties}
              disabled={!revealed || claimed || selected !== null}
              onClick={() => pick(index)}
              aria-label={`${index + 1}. ${card.name}، ${RARITY_LABEL[card.rarity]}، ${description}`}
            >
              <span className="chest-card__back" aria-hidden="true">◆</span>
              <span className="chest-card__front">
                <span className="chest-card__number">{index + 1}</span>
                <span className="chest-card__rarity">{RARITY_LABEL[card.rarity]} · {"★".repeat(RARITY_STARS[card.rarity])}</span>
                <CardIcon id={card.id} />
                <strong>{card.name}</strong>
                <span className="chest-card__value">{description}</span>
                <span className="chest-card__stack">التكديس {Math.min(card.maxStacks, (loadout[cardIndex] ?? 0) + 1)}/{card.maxStacks}</span>
                {claimed && <span className="chest-card__claimed">تم الاختيار ✓</span>}
                {selected === index && <span className="chest-card__shards" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ "--shard": i } as CSSProperties} />)}</span>}
              </span>
            </button>
          );
        })}
      </div>
      {revealed && <p className="chest-help">1–5 للاختيار · ← → للتنقل · Enter للتأكيد</p>}
    </div>
  );
}
