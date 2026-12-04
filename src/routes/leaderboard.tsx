import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";

import { formatTime } from "@/game/sim";
import { getLeaderboard, getPublicRunVideo } from "@/lib/runs.functions";

export const Route = createFileRoute("/leaderboard")({
  head: () => ({
    meta: [
      { title: "قائمة كل اللاعبين — اكس دريم مومب" },
      {
        name: "description",
        content: "شاهد كل نتائج السبيد رن المعتمدة من المشرفين، ورتّب الأوقات وشغّل فيديو كل جولة.",
      },
      { property: "og:title", content: "قائمة كل اللاعبين — اكس دريم مومب" },
      {
        property: "og:description",
        content: "أفضل الأوقات المعتمدة وفيديوهات الجولات في اكس دريم مومب.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LeaderboardPage,
});

function LeaderboardPage() {
  const [page, setPage] = useState(0);
  const getLeaderboardFn = useServerFn(getLeaderboard);
  const getVideoFn = useServerFn(getPublicRunVideo);
  const query = useQuery({
    queryKey: ["leaderboard", page],
    queryFn: () => getLeaderboardFn({ data: { page } }),
  });
  const [video, setVideo] = useState<{ id: string; url: string } | null>(null);
  const [message, setMessage] = useState("");

  const watch = async (id: string) => {
    setMessage("");
    try {
      const result = await getVideoFn({ data: { runId: id } });
      setVideo({ id, url: result.url });
    } catch {
      setMessage("تعذر فتح الفيديو. حاول مرة ثانية.");
    }
  };

  const total = query.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / (query.data?.pageSize ?? 50)));

  return (
    <main className="min-h-dvh bg-background p-4 text-foreground md:p-8">
      <div className="mx-auto max-w-4xl">
        <div className="flex items-center justify-between gap-3">
          <Link to="/" className="font-bold text-accent">
            ← رجوع للعبة
          </Link>
          <Link
            to="/profile"
            className="rounded-lg border border-primary/50 px-4 py-2 text-sm font-bold text-primary"
          >
            حسابي
          </Link>
        </div>
        <header className="mt-5 text-center">
          <h1 className="text-4xl font-black text-primary">🏆 قائمة اللاعبين</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            كل اللاعبين المعتمدين، مرتبين من الأسرع. أفضل نتيجة مقبولة فقط لكل لاعب.
          </p>
          <p className="mt-1 text-sm font-bold text-accent">{total} لاعب معتمد</p>
        </header>
        {query.isLoading ? (
          <p className="mt-10 text-center">جارٍ تحميل النتائج...</p>
        ) : query.isError ? (
          <p className="mt-10 text-center text-destructive">تعذر تحميل القائمة.</p>
        ) : (
          <div className="mt-6 space-y-3">
            {query.data?.entries.length === 0 && (
              <div className="rounded-2xl border bg-card p-8 text-center">
                <p className="font-bold">القائمة تنتظر أول نتيجة يقبلها المشرف.</p>
                <Link
                  to="/"
                  className="mt-4 inline-block rounded-xl bg-primary px-5 py-2 font-black text-primary-foreground"
                >
                  ابدأ سبيد رن
                </Link>
              </div>
            )}
            {query.data?.entries.map((entry) => (
              <article
                key={entry.id}
                className="rounded-2xl border-2 border-primary/25 bg-card p-4"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="w-9 text-center text-xl font-black text-accent">
                    #{entry.rank}
                  </span>
                  {entry.avatarUrl ? (
                    <img
                      src={entry.avatarUrl}
                      alt=""
                      className="h-11 w-11 rounded-xl object-cover"
                    />
                  ) : (
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary font-black text-primary-foreground">
                      {entry.displayName.slice(0, 1)}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-black">{entry.displayName}</h2>
                    <p className="text-xs text-muted-foreground">الطيحات: {entry.deaths}</p>
                  </div>
                  <strong dir="ltr" className="text-xl tabular-nums text-primary">
                    {formatTime(entry.totalFrames)}
                  </strong>
                  <button
                    onClick={() => void watch(entry.id)}
                    className="rounded-lg border border-primary px-3 py-2 text-sm font-bold text-primary"
                  >
                    ▶ الفيديو
                  </button>
                </div>
                {video?.id === entry.id && (
                  <video
                    src={video.url}
                    controls
                    autoPlay
                    className="mt-4 aspect-video w-full rounded-xl bg-black"
                  />
                )}
              </article>
            ))}
          </div>
        )}
        {message && (
          <p role="alert" className="mt-4 text-center text-sm font-bold text-destructive">
            {message}
          </p>
        )}
        {pages > 1 && (
          <nav className="mt-6 flex items-center justify-center gap-3" aria-label="صفحات النتائج">
            <button
              disabled={page === 0}
              onClick={() => {
                setPage(page - 1);
                setVideo(null);
              }}
              className="rounded-lg border px-4 py-2 disabled:opacity-40"
            >
              السابق
            </button>
            <span className="text-sm font-bold">
              {page + 1} / {pages}
            </span>
            <button
              disabled={page + 1 >= pages}
              onClick={() => {
                setPage(page + 1);
                setVideo(null);
              }}
              className="rounded-lg border px-4 py-2 disabled:opacity-40"
            >
              التالي
            </button>
          </nav>
        )}
      </div>
    </main>
  );
}
