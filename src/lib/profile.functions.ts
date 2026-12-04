import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getMyProfile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [{ data: profile, error }, { data: roles, error: rolesError }] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("id, display_name, avatar_path")
        .eq("id", context.userId)
        .single(),
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
    ]);
    if (error || !profile) throw new Error("تعذر تحميل الملف الشخصي");
    if (rolesError) throw new Error("تعذر تحميل صلاحيات الحساب");
    let avatarUrl: string | null = null;
    if (profile.avatar_path) {
      const { data } = await context.supabase.storage
        .from("avatars")
        .createSignedUrl(profile.avatar_path, 600);
      avatarUrl = data?.signedUrl ?? null;
    }
    return {
      id: profile.id,
      displayName: profile.display_name,
      avatarPath: profile.avatar_path,
      avatarUrl,
      isReviewer: (roles ?? []).some((row) => row.role === "admin" || row.role === "moderator"),
    };
  });

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      displayName: z.string().trim().min(2).max(24),
      avatarPath: z.string().max(300).nullable().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    if (data.avatarPath && !data.avatarPath.startsWith(`${context.userId}/`)) {
      throw new Error("مسار الصورة غير صالح");
    }
    const update: { display_name: string; updated_at: string; avatar_path?: string | null } = {
      display_name: data.displayName,
      updated_at: new Date().toISOString(),
    };
    if (data.avatarPath !== undefined) update.avatar_path = data.avatarPath;
    const { error } = await context.supabase
      .from("profiles")
      .update(update)
      .eq("id", context.userId);
    if (error) throw new Error("تعذر حفظ الملف الشخصي");
    return { ok: true };
  });

export const getMyRuns = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("speedruns")
      .select("id, status, total_frames, deaths, video_path, submitted_at, review_note")
      .eq("user_id", context.userId)
      .neq("status", "recording")
      .order("submitted_at", { ascending: false })
      .limit(30);
    if (error) throw new Error("تعذر تحميل جولاتك");
    return data;
  });

export const getMyRunVideo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: run, error } = await context.supabase
      .from("speedruns")
      .select("video_path")
      .eq("id", data.runId)
      .eq("user_id", context.userId)
      .single();
    if (error || !run?.video_path) throw new Error("الفيديو غير متاح");
    const { data: signed, error: signError } = await context.supabase.storage
      .from("run-videos")
      .createSignedUrl(run.video_path, 900);
    if (signError || !signed) throw new Error("تعذر فتح الفيديو");
    return { url: signed.signedUrl };
  });
