import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { formatTime } from "@/game/sim";
import { getReviewQueue, getReviewVideo, reviewSpeedrun } from "@/lib/admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "مراجعة الجولات — اكس دريم مومب" },
      {
        name: "description",
        content: "لوحة مشرفين اكس دريم مومب لمشاهدة فيديوهات السبيد رن وقبول النتائج أو رفضها.",
      },
      { property: "og:title", content: "مراجعة الجولات — اكس دريم مومب" },
      { property: "og:description", content: "إدارة نتائج المسابقة ومراجعة الفيديو." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AdminPage,
});

type Queue = Awaited<ReturnType<typeof getReviewQueue>>;
type QueueRun = Queue[number];

function AdminPage() {
  const queryClient = useQueryClient();
  const getQueueFn = useServerFn(getReviewQueue);
  const getVideoFn = useServerFn(getReviewVideo);
  const reviewFn = useServerFn(reviewSpeedrun);
  const query = useQuery({ queryKey: ["review-queue"], queryFn: () => getQueueFn(), retry: false });
  const [videos, setVideos] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  const watch = async (runId: string) => {
    try {
      const result = await getVideoFn({ data: { runId } });
      setVideos((current) => ({ ...current, [runId]: result.url }));
    } catch {
      setMessage("تعذر فتح الفيديو.");
    }
  };

  const decide = async (run: QueueRun, action: "approved" | "rejected") => {
    setBusy(run.id);
    setMessage("");
    try {
      await reviewFn({ data: { runId: run.id, action, note: notes[run.id] } });
      await queryClient.invalidateQueries({ queryKey: ["review-queue"] });
      setMessage(
        action === "approved"
          ? "تم قبول الجولة وظهرت في قائمة اللاعبين."
          : "تم رفض الجولة وإبلاغ اللاعب بالملاحظة.",
      );
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "تعذر حفظ القرار.");
    } finally {
      setBusy("");
    }
  };

  return (
    <main className="min-h-dvh bg-background p-4 text-foreground md:p-8">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between">
          <Link to="/profile" className="font-bold text-accent">
            ← حسابي
          </Link>
          <Link to="/leaderboard" className="font-bold text-primary">
            قائمة اللاعبين
          </Link>
        </div>
        <h1 className="mt-5 text-3xl font-black text-primary">مراجعة السبيد رن</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          شاهد الفيديو كاملًا، ثم اقبل أو ارفض. النتيجة لا تظهر للزوار قبل القبول.
        </p>
        {query.isLoading && <p className="mt-10 text-center">جارٍ تحميل الطلبات...</p>}
        {query.isError && (
          <div className="mt-10 rounded-2xl border border-destructive bg-card p-6 text-center">
            <p className="font-bold text-destructive">{query.error instanceof Error ? query.error.message : "تعذر تحميل الطلبات"}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              إذا كان حسابك مشرفًا، اطلب من مالك المشروع إضافة الصلاحية لحسابك.
            </p>
          </div>
        )}
        <div className="mt-6 space-y-4">
          {query.data?.length === 0 && (
            <p className="rounded-2xl border bg-card p-8 text-center font-bold">
              ما فيه جولات تنتظر المراجعة.
            </p>
          )}
          {query.data?.map((run) => {
            const profile = Array.isArray(run.profiles) ? run.profiles[0] : run.profiles;
            return (
              <article key={run.id} className="rounded-2xl border-2 border-primary/30 bg-card p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-black">{profile?.display_name ?? "لاعب"}</h2>
                    <p className="text-sm text-muted-foreground">الطيحات: {run.deaths ?? 0}</p>
                  </div>
                  <strong dir="ltr" className="text-2xl text-accent">
                    {run.total_frames !== null ? formatTime(run.total_frames) : "--"}
                  </strong>
                </div>
                <button
                  onClick={() => void watch(run.id)}
                  className="mt-3 rounded-lg border border-primary px-4 py-2 text-sm font-bold text-primary"
                >
                  ▶ شغّل فيديو المراجعة
                </button>
                {videos[run.id] && (
                  <video
                    src={videos[run.id]}
                    controls
                    className="mt-3 aspect-video w-full rounded-xl bg-black"
                  />
                )}
                <label className="mt-4 block text-sm font-bold">
                  ملاحظة للاعب (اختياري)
                  <textarea
                    value={notes[run.id] ?? ""}
                    onChange={(e) =>
                      setNotes((current) => ({ ...current, [run.id]: e.target.value }))
                    }
                    maxLength={500}
                    className="mt-1 w-full rounded-lg border bg-background p-3"
                    rows={2}
                    placeholder="مثال: الجولة سليمة، أو سبب الرفض"
                  />
                </label>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button
                    disabled={busy === run.id}
                    onClick={() => void decide(run, "approved")}
                    className="rounded-xl bg-accent px-5 py-2 font-black text-accent-foreground disabled:opacity-50"
                  >
                    قبول ونشر
                  </button>
                  <button
                    disabled={busy === run.id}
                    onClick={() => void decide(run, "rejected")}
                    className="rounded-xl bg-destructive px-5 py-2 font-black text-destructive-foreground disabled:opacity-50"
                  >
                    رفض
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        {message && (
          <p role="status" className="mt-5 rounded-lg bg-muted p-3 text-center text-sm font-bold">
            {message}
          </p>
        )}
      </div>
    </main>
  );
}
