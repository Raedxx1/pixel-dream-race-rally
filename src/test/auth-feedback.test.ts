import { describe, expect, it } from "vitest";
import { authErrorText, normalizeAuthEmail, signupEmailText, validAuthEmail } from "@/lib/auth-feedback";

describe("auth email feedback", () => {
  it("normalizes email only, preserving password handling separately", () => {
    expect(normalizeAuthEmail(" Player@Example.com ")).toBe("player@example.com");
  });
  it("rejects incomplete addresses before requesting email", () => {
    expect(validAuthEmail("player")).toBe(false);
    expect(validAuthEmail("player@ ")).toBe(false);
    expect(validAuthEmail(" Player@Example.com ")).toBe(true);
  });
  it("explains unconfirmed email instead of hiding the cause", () => {
    expect(authErrorText({ code: "email_not_confirmed" })).toContain("إعادة إرسال");
  });
  it("explains email throttling without claiming delivery", () => {
    expect(authErrorText({ code: "over_email_send_rate_limit" })).toContain("انتظر");
    expect(authErrorText({ status: 429 })).toContain("انتظر");
  });
  it("does not claim a repeated signup created a new account or sent mail", () => {
    expect(signupEmailText([])).toContain("ما يعني إرسال تأكيد جديد");
    expect(signupEmailText([{}])).toContain("إذا إيميلك يحتاج تأكيد");
  });
});