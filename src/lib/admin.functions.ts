import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";

async function requireReviewer(supabase: SupabaseClient<Database>, userId: string): Promise<void> {
  const [{ data: admin }, { data: moderator }] = await Promise.all([
    supabase.rpc("has_role", { _user_id: userId, _role: "admin" }),
    supabase.rpc("has_role", { _user_id: userId, _role: "moderator" }),
  ]);
  if (!admin && !moderator) throw new Error("هذه الصفحة للمشرفين فقط");
}

export const getReviewQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireReviewer(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("speedruns")
      .select(
        "id, user_id, total_frames, deaths, video_path, submitted_at, profiles!speedruns_user_id_fkey!inner(display_name), run_segments(level_index, level_id, finish_frame, deaths, loadout)",
      )
      .eq("status", "pending")
      .order("submitted_at", { ascending: true })
      .limit(100);
    if (error) throw new Error("تعذر تحميل طلبات المراجعة");
    return data;
  });

export const getReviewVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireReviewer(context.supabase, context.userId);
    const { data: run, error } = await context.supabase
      .from("speedruns")
      .select("video_path")
      .eq("id", data.runId)
      .single();
    if (error || !run?.video_path) throw new Error("الفيديو غير متاح");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error: signError } = await supabaseAdmin.storage
      .from("run-videos")
      .createSignedUrl(run.video_path, 900);
    if (signError || !signed) throw new Error("تعذر فتح الفيديو");
    return { url: signed.signedUrl };
  });

export const reviewSpeedrun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      runId: z.string().uuid(),
      action: z.enum(["approved", "rejected"]),
      note: z.string().trim().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireReviewer(context.supabase, context.userId);
    const { error } = await context.supabase.rpc("review_speedrun", {
      _run_id: data.runId,
      _action: data.action,
      ...(data.note !== undefined ? { _note: data.note } : {}),
    });
    if (error) {
      if (error.message.includes("faster approved"))
        throw new Error("للاعب نتيجة معتمدة أسرع؛ ارفض هذه الجولة أو أبقِ السابقة");
      if (error.message.includes("not pending")) throw new Error("تمت مراجعة هذه الجولة مسبقًا");
      throw new Error("تعذر حفظ قرار المراجعة");
    }
    return { ok: true, action: data.action };
  });
