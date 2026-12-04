import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";

import { formatTime } from "@/game/sim";
import { supabase } from "@/integrations/supabase/client";
import { getMyProfile, getMyRunVideo, getMyRuns, updateMyProfile } from "@/lib/profile.functions";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({
    meta: [
      { title: "حسابي وجولاتي — اكس دريم مومب" },
      { name: "description", content: "غيّر اسمك وصورتك وتابع حالة جولات السبيد رن وفيديوهاتها." },
      { property: "og:title", content: "حسابي وجولاتي — اكس دريم مومب" },
      { property: "og:description", content: "ملف اللاعب وسجل نتائج السبيد رن." },
      { property: "og:type", content: "profile" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProfilePage,
});

const STATUS: Record<string, string> = {
  pending: "بانتظار المشرف",
  approved: "مقبولة وظاهرة للكل",
  rejected: "مرفوضة",
  superseded: "استُبدلت بوقت أسرع",
};

function ProfilePage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const getProfileFn = useServerFn(getMyProfile);
  const getRunsFn = useServerFn(getMyRuns);
  const updateProfileFn = useServerFn(updateMyProfile);
  const getVideoFn = useServerFn(getMyRunVideo);
  const profileQuery = useQuery({ queryKey: ["my-profile"], queryFn: () => getProfileFn() });
  const runsQuery = useQuery({ queryKey: ["my-runs"], queryFn: () => getRunsFn() });
  const [name, setName] = useState("");
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [video, setVideo] = useState<{ id: string; url: string } | null>(null);

  useEffect(() => {
    if (profileQuery.data) {
      setName(profileQuery.data.displayName);
      setAvatarPath(profileQuery.data.avatarPath);
    }
  }, [profileQuery.data]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await updateProfileFn({ data: { displayName: name, avatarPath } });
      await queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      setMessage("تم حفظ ملفك الشخصي.");
    } catch {
      setMessage("تعذر الحفظ. تأكد أن الاسم بين 2 و24 حرفًا.");
    } finally {
      setBusy(false);
    }
  };

  const uploadAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    const userId = profileQuery.data?.id;
    if (!file || !userId) return;
    if (
      file.size > 2 * 1024 * 1024 ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    ) {
      setMessage("اختر صورة PNG أو JPG أو WebP بحجم أقل من 2MB.");
      return;
    }
    setBusy(true);
    const extension =
      file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/${crypto.randomUUID()}.${extension}`;
    const { error } = await supabase.storage
      .from("avatars")
      .upload(path, file, { contentType: file.type });
    if (error) {
      setMessage("تعذر رفع الصورة. حاول مرة ثانية.");
    } else {
      setAvatarPath(path);
      await updateProfileFn({ data: { displayName: name, avatarPath: path } });
      await queryClient.invalidateQueries({ queryKey: ["my-profile"] });
      setMessage("تم تحديث صورتك.");
    }
    setBusy(false);
  };

  const watch = async (id: string) => {
    setMessage("");
    try {
      const result = await getVideoFn({ data: { runId: id } });
      setVideo({ id, url: result.url });
    } catch {
      setMessage("تعذر فتح فيديو الجولة.");
    }
  };

  return (
    <main className="min-h-dvh bg-background p-4 text-foreground md:p-8">
      <div className="mx-auto max-w-3xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link to="/" className="font-bold text-accent">
            ← رجوع للعبة
          </Link>
          <div className="flex gap-3">
            {profileQuery.data?.isReviewer && (
              <Link
                to="/admin"
                className="rounded-lg bg-primary px-4 py-2 text-sm font-black text-primary-foreground"
              >
                مراجعة الجولات
              </Link>
            )}
            <button
              onClick={() => void supabase.auth.signOut().then(() => navigate({ to: "/" }))}
              className="rounded-lg border px-4 py-2 text-sm font-bold"
            >
              تسجيل خروج
            </button>
          </div>
        </div>
        {profileQuery.isLoading ? (
          <p className="mt-10 text-center">جارٍ تحميل حسابك...</p>
        ) : profileQuery.isError ? (
          <p className="mt-10 text-center text-destructive">تعذر تحميل الحساب.</p>
        ) : (
          <form onSubmit={save} className="mt-6 rounded-2xl border-2 border-primary/40 bg-card p-5">
            <div className="flex items-center gap-4">
              {profileQuery.data?.avatarUrl ? (
                <img
                  src={profileQuery.data.avatarUrl}
                  alt="صورتك الرمزية"
                  className="h-20 w-20 rounded-2xl border-2 border-primary object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-primary text-3xl font-black text-primary-foreground">
                  {name.slice(0, 1)}
                </div>
              )}
              <label className="cursor-pointer rounded-lg border border-primary/50 px-4 py-2 text-sm font-bold text-primary">
                غيّر الصورة
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={uploadAvatar}
                  disabled={busy}
                  className="sr-only"
                />
              </label>
            </div>
            <label className="mt-5 block text-sm font-bold">
              اسم العرض
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={2}
                maxLength={24}
                required
                className="mt-1 w-full rounded-lg border bg-background px-3 py-2"
              />
            </label>
            <button
              disabled={busy}
              className="mt-4 rounded-xl bg-primary px-6 py-2 font-black text-primary-foreground disabled:opacity-50"
            >
              احفظ
            </button>
            {message && (
              <p role="status" className="mt-3 text-sm font-bold text-accent">
                {message}
              </p>
            )}
          </form>
        )}
        <section className="mt-6 rounded-2xl border bg-card p-5">
          <h2 className="text-2xl font-black text-primary">جولاتي</h2>
          <p className="text-sm text-muted-foreground">
            الجولة تظهر في قائمة الجميع فقط بعد قبول مشرف.
          </p>
          <div className="mt-4 space-y-3">
            {runsQuery.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">
                ما أرسلت سبيد رن إلى الحين. خلّص المراحل الخمس وبتنرفع جولتك تلقائيًا.
              </p>
            )}
            {runsQuery.data?.map((run) => (
              <article key={run.id} className="rounded-xl border bg-background p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong dir="ltr" className="text-xl text-accent">
                    {run.total_frames !== null ? formatTime(run.total_frames) : "--"}
                  </strong>
                  <span className="rounded-full bg-muted px-3 py-1 text-xs font-bold">
                    {STATUS[run.status] ?? run.status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-muted-foreground">الطيحات: {run.deaths ?? 0}</p>
                {run.review_note && (
                  <p className="mt-2 text-sm">ملاحظة المشرف: {run.review_note}</p>
                )}
                {run.video_path && (
                  <button
                    onClick={() => void watch(run.id)}
                    className="mt-3 rounded-lg border border-primary px-4 py-1.5 text-sm font-bold text-primary"
                  >
                    شاهد الفيديو
                  </button>
                )}
                {video?.id === run.id && (
                  <video
                    src={video.url}
                    controls
                    autoPlay
                    className="mt-3 w-full rounded-lg bg-black"
                  />
                )}
              </article>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
