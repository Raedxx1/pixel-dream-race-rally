export function normalizeAuthEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validAuthEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeAuthEmail(email));
}

export function authErrorText(cause: unknown): string {
  const error = cause as { code?: string; message?: string; status?: number } | null;
  const code = error?.code;
  const message = error?.message ?? "";
  if (code === "email_not_confirmed" || message.includes("Email not confirmed"))
    return "إيميلك ما تأكّد للحين. اضغط إعادة إرسال رسالة التأكيد، وافتح الرابط من بريدك.";
  if (code === "invalid_credentials" || message.includes("Invalid login"))
    return "الإيميل أو كلمة المرور غير صحيحة. إذا عندك حساب من قبل، سجّل دخولك بدل إنشاء حساب جديد.";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error?.status === 429)
    return "وصلنا حد المحاولات أو إرسال الرسائل مؤقتًا. انتظر شوي قبل إعادة المحاولة.";
  if (code === "email_address_invalid" || code === "validation_failed")
    return "تأكد من كتابة إيميل صحيح وكامل.";
  if (code === "weak_password") return "كلمة المرور ضعيفة. اختر كلمة أطول وأقوى.";
  if (code === "user_already_exists") return "عندك حساب من قبل. سجّل دخولك أو اطلب استعادة كلمة المرور.";
  if (code === "signup_disabled") return "إنشاء الحسابات متوقف حاليًا. تقدر تدخل بحسابك الموجود.";
  if (code === "unexpected_failure" || message.toLowerCase().includes("sending"))
    return "تعذر إرسال الرسالة حاليًا. حاول لاحقًا؛ المشكلة مو من كلمة المرور.";
  return "تعذر إكمال العملية. تأكد من اتصالك والبيانات وحاول مرة ثانية.";
}

export function signupEmailText(identities: readonly unknown[] | undefined): string {
  return identities?.length === 0
    ? "إذا عندك حساب من قبل، سجّل دخولك أو استعد كلمة المرور. إنشاء الحساب مرة ثانية ما يعني إرسال تأكيد جديد."
    : "طلب التسجيل اكتمل. إذا إيميلك يحتاج تأكيد، افتح رسالة التأكيد، وشيّك البريد غير المرغوب فيه. إذا ما وصلت، اضغط إعادة إرسال رسالة التأكيد.";
}