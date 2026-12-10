import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";

interface InstallPrompt extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/** Home-screen metadata only: no worker, caching or change to online services. */
export function InstallGame() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone)");
    const sync = () => setInstalled(mode.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    const ready = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const done = () => {
      setInstalled(true);
      setPrompt(null);
      setOpen(false);
    };
    sync();
    mode.addEventListener("change", sync);
    window.addEventListener("beforeinstallprompt", ready);
    window.addEventListener("appinstalled", done);
    return () => {
      mode.removeEventListener("change", sync);
      window.removeEventListener("beforeinstallprompt", ready);
      window.removeEventListener("appinstalled", done);
    };
  }, []);

  async function install() {
    if (!prompt || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === "accepted") setOpen(false);
    } catch {
      setFailed(true);
    } finally {
      // Browser prompts are single-use, including when dismissed.
      setPrompt(null);
      setBusy(false);
    }
  }

  if (installed) return null;
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className="rounded-xl border border-accent/50 bg-card/80 px-4 py-2 text-sm font-bold text-accent hover:bg-card">
          📲 تثبيت اللعبة
        </button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-background/90" />
        <Dialog.Content dir="rtl" className="fixed left-1/2 top-1/2 z-[81] flex max-h-[85dvh] w-[calc(100%_-_2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col gap-4 overflow-hidden rounded-2xl border border-primary/50 bg-card p-5 text-right text-foreground shadow-xl">
          <Dialog.Title className="shrink-0 text-xl font-black text-primary">اللعبة على جهازك</Dialog.Title>
          <Dialog.Description className="shrink-0 text-sm text-muted-foreground">
            أضف اكس دريم مومب كأيقونة، وافتحها من جهازك بنافذة مستقلة. تحتاج اتصال بالنت للعبة والحسابات والتوب ورفع الجولات.
          </Dialog.Description>
          {prompt ? (
            <button type="button" onClick={() => void install()} disabled={busy} className="rounded-xl bg-primary px-4 py-3 font-bold text-primary-foreground disabled:opacity-60">
              {busy ? "جارٍ فتح التثبيت…" : "ثبّت الآن"}
            </button>
          ) : (
            <div className="min-h-0 space-y-3 overflow-y-auto text-sm leading-7">
              <p><strong className="text-accent">أندرويد:</strong> افتح رابط اللعبة المنشور في كروم، ثم قائمة ⋮ ← «تثبيت التطبيق» أو «الإضافة إلى الشاشة الرئيسية».</p>
              <p><strong className="text-accent">آيفون وآيباد:</strong> افتح الرابط في سفاري، ثم «مشاركة» ← «إضافة إلى الشاشة الرئيسية»؛ فعّل «فتح كتطبيق» إذا ظهر.</p>
              <p><strong className="text-accent">البيسي:</strong> افتح الرابط في كروم أو إيدج، واستخدم علامة التثبيت بجانب العنوان أو خيار تثبيت الموقع من قائمة المتصفح.</p>
              <p className="text-xs text-muted-foreground">إذا ما ظهر الخيار، جرّب متصفحًا يدعم التثبيت. التثبيت يكون من الموقع المنشور، مو نافذة المعاينة.</p>
            </div>
          )}
          {failed && <p role="alert" className="text-sm text-destructive">ما فتح طلب التثبيت. جرّب من قائمة المتصفح بالطريقة الموضحة.</p>}
          <Dialog.Close className="shrink-0 rounded-xl border border-border px-4 py-2 text-sm font-bold">رجوع للعبة</Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}