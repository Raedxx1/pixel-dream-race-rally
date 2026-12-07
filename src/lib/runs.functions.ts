import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { GAME_VERSION, assertCurrentGameVersion, verifySpeedrun } from "@/game/run";
import { cardSeedForRun } from "@/game/cards";
import { CAMPAIGN_LEVELS } from "@/game/level";

const PAGE_SIZE = 50;

const segmentSchema = z.object({
  levelId: z.string().max(20),
  inputRle: z.array(z.number().int().nonnegative()).max(200_000),
  finalHash: z.string().min(1).max(2000),
  picks: z.array(z.array(z.number().int().min(0).max(4)).max(2)).max(8),
  exitPick: z.array(z.number().int().min(0).max(4)).max(2),
});

function publicClient(url: string, key: string) {
  return createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export const beginSpeedrun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: cleanupError } = await supabaseAdmin
      .from("speedruns")
      .delete()
      .eq("user_id", context.userId)
      .eq("status", "recording");
    if (cleanupError) throw new Error("تعذر تجهيز الجولة");
    const { data, error } = await supabaseAdmin
      .from("speedruns")
      .insert({ user_id: context.userId, status: "recording", game_version: GAME_VERSION })
      .select("id")
      .single();
    if (error || !data) throw new Error("تعذر بدء تسجيل الجولة");
    return { runId: data.id };
  });

export const cancelSpeedrun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ runId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: run } = await context.supabase
      .from("speedruns")
      .select("status")
      .eq("id", data.runId)
      .eq("user_id", context.userId)
      .single();
    if (run?.status === "recording") {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin
        .from("speedruns")
        .delete()
        .eq("id", data.runId)
        .eq("user_id", context.userId)
        .eq("status", "recording");
    }
    return { ok: true };
  });

export const submitSpeedrun = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      runId: z.string().uuid(),
      videoPath: z.string().min(10).max(300),
      segments: z.array(segmentSchema).length(CAMPAIGN_LEVELS.length),
    }),
  )
  .handler(async ({ data, context }) => {
    const { data: run, error: runError } = await context.supabase
      .from("speedruns")
      .select("id, status, user_id, game_version")
      .eq("id", data.runId)
      .eq("user_id", context.userId)
      .single();
    if (runError || !run || run.status !== "recording")
      throw new Error("هذه الجولة لا تنتظر الإرسال");
    assertCurrentGameVersion(run.game_version);
    const expectedPrefix = `${context.userId}/${data.runId}/run.`;
    if (!data.videoPath.startsWith(expectedPrefix) || !/\.(webm|mp4)$/.test(data.videoPath)) {
      throw new Error("مسار الفيديو غير صالح");
    }
    const verified = verifySpeedrun(data.segments, cardSeedForRun(run.id));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const folder = `${context.userId}/${data.runId}`;
    const fileName = data.videoPath.slice(folder.length + 1);
    const { data: files, error: fileError } = await supabaseAdmin.storage
      .from("run-videos")
      .list(folder, { limit: 10 });
    if (fileError || !files?.some((file) => file.name === fileName))
      throw new Error("فيديو الجولة لم يكتمل رفعه");
    const { error: segmentsError } = await supabaseAdmin.from("run_segments").upsert(
      verified.segments.map((segment) => ({
        run_id: data.runId,
        level_index: segment.levelIndex,
        level_id: segment.levelId,
        input_rle: segment.inputRle,
        finish_frame: segment.finishFrame,
        deaths: segment.deaths,
        final_hash: segment.finalHash,
        loadout: segment.loadout,
        picks: segment.picks,
        exit_pick: segment.exitPick,
      })),
    );
    if (segmentsError) throw new Error("تعذر حفظ سجل التحقق");
    const { data: saved, error: saveError } = await supabaseAdmin
      .from("speedruns")
      .update({
        status: "pending",
        total_frames: verified.totalFrames,
        deaths: verified.deaths,
        video_path: data.videoPath,
        submitted_at: new Date().toISOString(),
      })
      .eq("id", data.runId)
      .eq("user_id", context.userId)
      .eq("status", "recording")
      .select("id")
      .single();
    if (saveError || !saved) throw new Error("تعذر إرسال الجولة للمراجعة");
    return { status: "pending" as const, totalFrames: verified.totalFrames };
  });

export const getLeaderboard = createServerFn({ method: "GET" })
  .inputValidator(z.object({ page: z.number().int().min(0).max(10_000) }))
  .handler(async ({ data }) => {
    const supabase = publicClient(
      process.env["SUPABASE_URL"]!,
      process.env["SUPABASE_PUBLISHABLE_KEY"]!,
    );
    const from = data.page * PAGE_SIZE;
    const [{ data: rows, error }, { count, error: countError }] = await Promise.all([
      supabase
        .from("speedruns")
        .select("id, total_frames, deaths, submitted_at, profiles!speedruns_user_id_fkey!inner(display_name, avatar_path)")
        .eq("status", "approved")
        .order("total_frames", { ascending: true })
        .range(from, from + PAGE_SIZE - 1),
      supabase
        .from("speedruns")
        .select("id", { count: "exact", head: true })
        .eq("status", "approved"),
    ]);
    if (error || countError) throw new Error("تعذر تحميل قائمة اللاعبين");
    const typedRows = (rows ?? []) as unknown as Array<{
      id: string;
      total_frames: number;
      deaths: number;
      submitted_at: string;
      profiles:
        | { display_name: string; avatar_path: string | null }
        | Array<{ display_name: string; avatar_path: string | null }>;
    }>;
    const paths = [
      ...new Set(
        typedRows
          .map((row) =>
            Array.isArray(row.profiles) ? row.profiles[0]?.avatar_path : row.profiles.avatar_path,
          )
          .filter((path): path is string => Boolean(path)),
      ),
    ];
    const avatarUrls = new Map<string, string>();
    if (paths.length > 0) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await Promise.all(
        paths.map(async (path) => {
          const { data: signed } = await supabaseAdmin.storage
            .from("avatars")
            .createSignedUrl(path, 600);
          if (signed) avatarUrls.set(path, signed.signedUrl);
        }),
      );
    }
    return {
      page: data.page,
      pageSize: PAGE_SIZE,
      total: count ?? 0,
      entries: typedRows.map((row, index) => {
        const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
        return {
          id: row.id,
          rank: from + index + 1,
          displayName: profile?.display_name ?? "لاعب",
          avatarUrl: profile?.avatar_path ? (avatarUrls.get(profile.avatar_path) ?? null) : null,
          totalFrames: row.total_frames,
          deaths: row.deaths,
          submittedAt: row.submitted_at,
        };
      }),
    };
  });

export const getPublicRunVideo = createServerFn({ method: "POST" })
  .inputValidator(z.object({ runId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const supabase = publicClient(
      process.env["SUPABASE_URL"]!,
      process.env["SUPABASE_PUBLISHABLE_KEY"]!,
    );
    const { data: run, error } = await supabase
      .from("speedruns")
      .select("video_path")
      .eq("id", data.runId)
      .eq("status", "approved")
      .single();
    if (error || !run?.video_path) throw new Error("الفيديو غير متاح");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: signed, error: signError } = await supabaseAdmin.storage
      .from("run-videos")
      .createSignedUrl(run.video_path, 900);
    if (signError || !signed) throw new Error("تعذر فتح الفيديو");
    return { url: signed.signedUrl };
  });
