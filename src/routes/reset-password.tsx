import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";

import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "استعادة كلمة المرور — اكس دريم مومب" },
      { name: "description", content: "غيّر كلمة مرور حسابك في اكس دريم مومب من رابط الاستعادة." },
      { property: "og:title", content: "استعادة كلمة المرور — اكس دريم مومب" },
      { property: "og:description", content: "استعادة آمنة لكلمة مرور حساب اللاعب." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [recovery, setRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    setRecovery(hash.get("type") === "recovery");
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!recovery) return;
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      setMessage("تعذر تغيير كلمة المرور. اطلب رابطًا جديدًا وحاول مرة ثانية.");
      return;
    }
    setMessage("تم تغيير كلمة المرور بنجاح.");
    window.setTimeout(() => void navigate({ to: "/profile" }), 800);
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4 text-foreground">
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl border-2 border-primary/40 bg-card p-6"
      >
        <h1 className="text-2xl font-black text-primary">كلمة مرور جديدة</h1>
        {!recovery ? (
          <p className="mt-4 text-sm text-muted-foreground">
            الرابط غير مكتمل أو منتهي. ارجع لصفحة الدخول واطلب رابط استعادة جديد.
          </p>
        ) : (
          <>
            <label className="mt-5 block text-sm font-bold">
              كلمة المرور الجديدة
              <input
                type="password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                dir="ltr"
                className="mt-1 w-full rounded-lg border bg-background px-3 py-2"
              />
            </label>
            <button
              disabled={busy}
              className="mt-4 w-full rounded-xl bg-primary px-4 py-3 font-black text-primary-foreground disabled:opacity-50"
            >
              {busy ? "جارٍ الحفظ..." : "احفظ كلمة المرور"}
            </button>
          </>
        )}
        {message && (
          <p role="status" className="mt-4 text-sm font-bold text-accent">
            {message}
          </p>
        )}
        <Link to="/auth" className="mt-5 block text-center text-sm font-bold text-accent">
          رجوع لتسجيل الدخول
        </Link>
      </form>
    </main>
  );
}
