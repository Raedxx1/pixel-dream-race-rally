import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { useEffect, useState, type FormEvent } from "react";

import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { authErrorText, normalizeAuthEmail, signupEmailText, validAuthEmail } from "@/lib/auth-feedback";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "الدخول والتسجيل — اكس دريم مومب" },
      {
        name: "description",
        content: "سجّل حسابك واسمك في اكس دريم مومب لحفظ السبيد رن وإرسال الفيديو للمراجعة.",
      },
      { property: "og:title", content: "الدخول والتسجيل — اكس دريم مومب" },
      { property: "og:description", content: "أنشئ حسابك وسجّل نتائجك في منافسة اكس دريم مومب." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function GoogleIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function AuthPage() {
  const navigate = useNavigate();
  const [signup, setSignup] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => {
      if (data.user) void navigate({ to: "/profile" });
    });
  }, [navigate]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (signup) {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizeAuthEmail(email),
          password,
          options: {
            data: { display_name: displayName.trim() },
            emailRedirectTo: window.location.origin,
          },
        });
        if (signUpError) throw signUpError;
        if (!data.session) {
          setMessage(signupEmailText(data.user?.identities));
          return;
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email: normalizeAuthEmail(email), password });
        if (signInError) throw signInError;
      }
      await navigate({ to: "/profile" });
    } catch (cause) {
      setError(authErrorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const social = async (provider: "google" | "lovable") => {
    setBusy(true);
    setError("");
    const result = await lovable.auth.signInWithOAuth(provider, {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      setError("تعذر فتح تسجيل الدخول. حاول مرة ثانية.");
      setBusy(false);
      return;
    }
    if (!result.redirected) await navigate({ to: "/profile" });
  };

  const sendEmail = async (kind: "confirmation" | "recovery") => {
    setError("");
    setMessage("");
    if (!validAuthEmail(email)) {
      setError("اكتب إيميلك الصحيح أولًا عشان نرسل الرابط.");
      return;
    }
    setBusy(true);
    try {
      const address = normalizeAuthEmail(email);
      const { error: sendError } = kind === "confirmation"
        ? await supabase.auth.resend({ type: "signup", email: address, options: { emailRedirectTo: window.location.origin } })
        : await supabase.auth.resetPasswordForEmail(address, { redirectTo: `${window.location.origin}/reset-password` });
      if (sendError) throw sendError;
      setMessage(kind === "confirmation"
        ? "تم طلب رسالة التأكيد. إذا حسابك ينتظر التأكيد بتوصلك رسالة؛ شيّك البريد غير المرغوب فيه. إذا إيميلك مؤكّد من قبل، سجّل دخولك مباشرة."
        : "تم طلب رابط الاستعادة. إذا عندك حساب بهذا الإيميل بتوصلك رسالة؛ شيّك البريد غير المرغوب فيه.");
    } catch (cause) {
      setError(authErrorText(cause));
    } finally {
      setBusy(false);
    }
  };

  const socialClass =
    "flex w-full items-center justify-center gap-3 rounded-xl border px-4 py-3 text-sm font-medium disabled:opacity-50";

  return (
    <main className="min-h-dvh bg-background px-4 py-8 text-foreground">
      <div className="mx-auto w-full max-w-md rounded-2xl border-2 border-primary/40 bg-card p-6 shadow-xl">
        <Link to="/" className="text-sm font-bold text-accent">
          ← رجوع للعبة
        </Link>
        <h1 className="mt-4 text-3xl font-black text-primary">
          {signup ? "حساب جديد" : "أهلًا برجوعك"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          حسابك يحفظ اسمك ونتائجك وفيديوهات السبيد رن.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          {signup && (
            <label className="block text-sm font-bold">
              اسمك في قائمة اللاعبين
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                minLength={2}
                maxLength={24}
                required
                className="mt-1 w-full rounded-lg border bg-background px-3 py-2"
                placeholder="مثال: دريم برو"
              />
            </label>
          )}
          <label className="block text-sm font-bold">
            الإيميل
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              dir="ltr"
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-left"
            />
          </label>
          <label className="block text-sm font-bold">
            كلمة المرور
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
              dir="ltr"
              className="mt-1 w-full rounded-lg border bg-background px-3 py-2 text-left"
            />
          </label>
          {error && (
            <p
              role="alert"
              className="rounded-lg bg-destructive/15 px-3 py-2 text-sm font-bold text-destructive"
            >
              {error}
            </p>
          )}
          {message && (
            <p
              role="status"
              className="rounded-lg bg-accent/15 px-3 py-2 text-sm font-bold text-accent"
            >
              {message}
            </p>
          )}
          <button
            disabled={busy}
            className="w-full rounded-xl bg-primary px-4 py-3 font-black text-primary-foreground disabled:opacity-50"
          >
            {busy ? "لحظة..." : signup ? "أنشئ الحساب" : "سجّل دخولي"}
          </button>
        </form>
        {!signup && (
          <button type="button" disabled={busy} onClick={() => void sendEmail("recovery")} className="mt-3 text-sm font-bold text-accent disabled:opacity-50">
            نسيت كلمة المرور؟
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => void sendEmail("confirmation")} className="mt-3 block text-sm font-bold text-accent disabled:opacity-50">
          إعادة إرسال رسالة التأكيد
        </button>
        <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
          <span className="h-px flex-1 bg-border" />
          أو
          <span className="h-px flex-1 bg-border" />
        </div>
        <div className="space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void social("google")}
            className={socialClass}
            style={{ backgroundColor: "#131314", borderColor: "#8E918F", color: "#E3E3E3" }}
          >
            <GoogleIcon /> المتابعة مع Google
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void social("lovable")}
            className={`${socialClass} border-input bg-background`}
          >
            <LovableMark /> المتابعة مع Lovable
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            setSignup(!signup);
            setError("");
            setMessage("");
          }}
          className="mt-6 w-full text-center text-sm font-bold text-primary"
        >
          {signup ? "عندك حساب؟ سجّل دخولك" : "ما عندك حساب؟ سجّل الحين"}
        </button>
      </div>
    </main>
  );
}
