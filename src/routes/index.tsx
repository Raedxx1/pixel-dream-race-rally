import { createFileRoute } from "@tanstack/react-router";

import { GameCanvas } from "@/components/game/GameCanvas";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "اكس دريم مومب — سبيد رن وتدريب" },
      {
        name: "description",
        content:
          "لعبة منصات بالبكسل آرت: خمسة عوالم، سبيد رن بفيديو تلقائي، تدريب حر، وقائمة نتائج يراجعها المشرفون.",
      },
      { property: "og:title", content: "اكس دريم مومب — سبيد رن وتدريب" },
      {
        property: "og:description",
        content: "خلّص العوالم الخمسة، سجّل جولتك بالفيديو، ونافس على أسرع وقت معتمد.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden bg-background p-2 text-foreground">
      <GameCanvas />
    </main>
  );
}
