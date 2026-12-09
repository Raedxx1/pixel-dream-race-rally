import { CARD_DEFS, cardValueText, type CardRarity } from "@/game/cards";
import { CardIcon } from "./ChestOverlay";
import { PRACTICE_CARD_LIMIT } from "@/game/progression";

const RARITIES: readonly { id: CardRarity; label: string; stars: number }[] = [
  { id: "common", label: "شائعة", stars: 1 },
  { id: "rare", label: "نادرة", stars: 2 },
  { id: "epic", label: "ملحمية", stars: 3 },
  { id: "legendary", label: "أسطورية", stars: 4 },
];

interface PracticeCardPickerProps {
  loadout: readonly number[];
  discovered: ReadonlySet<string>;
  onCycle: (index: number) => void;
  onClear: () => void;
  onDone: () => void;
}

export function PracticeCardPicker({ loadout, discovered, onCycle, onClear, onDone }: PracticeCardPickerProps) {
  const selectedTypes = loadout.filter(count => count > 0).length;
  const selectedCopies = loadout.reduce((total, count) => total + count, 0);
  const full = selectedCopies >= PRACTICE_CARD_LIMIT;
  const discoveredCount = CARD_DEFS.filter(card => discovered.has(card.id)).length;

  return (
    <section className="practice-picker" dir="rtl" aria-labelledby="practice-cards-title">
      <header className="practice-picker__header">
        <div>
          <h2 id="practice-cards-title">🃏 جهّز كروت التدريب</h2>
          <p>كل البطاقات متاحة للتجربة · الحد {PRACTICE_CARD_LIMIT} نسخ · اكتشفت {discoveredCount} من {CARD_DEFS.length}</p>
        </div>
        <div className="practice-picker__summary" aria-live="polite">
          <strong>{selectedTypes}</strong> نوع مختار · <strong>{selectedCopies}/{PRACTICE_CARD_LIMIT}</strong> نسخة{full ? " · ممتلئ" : ""}
        </div>
      </header>

      <div className="practice-picker__scroll">
        {RARITIES.map(rarity => (
          <section key={rarity.id} className="practice-rarity" aria-labelledby={`practice-rarity-${rarity.id}`}>
            <h3 id={`practice-rarity-${rarity.id}`} data-rarity={rarity.id}>
              {rarity.label} · {"★".repeat(rarity.stars)}
            </h3>
            <div className="practice-card-grid">
              {CARD_DEFS.map((card, index) => ({ card, index })).filter(({ card }) => card.rarity === rarity.id).map(({ card, index }) => {
                const count = loadout[index] ?? 0;
                const withoutThisCard = loadout.map((value, cardIndex) => cardIndex === index ? 0 : value);
                const known = discovered.has(card.id);
                const description = cardValueText(index, withoutThisCard);
                return (
                  <button
                    key={card.id}
                    type="button"
                    data-rarity={card.rarity}
                    data-selected={count > 0 ? "true" : "false"}
                    data-discovered={known ? "true" : "false"}
                    className="practice-card"
                    aria-pressed={count > 0}
                    aria-label={`${card.name}، ${known ? "مكتشفة" : "لم تكتشفها بعد"}، ${description}. ${count ? `مختارة ${count} من ${card.maxStacks}` : "غير مختارة"}`}
                    onClick={() => onCycle(index)}
                  >
                    <span className="practice-card__heading">
                      <CardIcon id={card.id} />
                      <strong>{card.name}</strong>
                      <span className="practice-card__badge">{known ? "مكتشفة" : "جديدة ؟"}</span>
                    </span>
                    <span className="practice-card__value">{description}</span>
                    <span className="practice-card__count">{count ? `مختارة ×${count} ✓` : full ? "الحد ممتلئ" : "اضغط للاختيار"}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <footer className="practice-picker__footer">
        <button type="button" className="practice-picker__clear" onClick={onClear} disabled={selectedCopies === 0}>تصفير الكروت</button>
        <button type="button" className="practice-picker__done" onClick={onDone}>تم — اختر المرحلة ←</button>
      </footer>
    </section>
  );
}
