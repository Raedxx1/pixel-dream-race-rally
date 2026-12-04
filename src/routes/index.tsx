import { createFileRoute } from "@tanstack/react-router";

import { GameCanvas } from "@/components/game/GameCanvas";
import { AR } from "@/game/strings.ar";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "اكس دريم مومب — غرفة التجربة" },
      { name: "description", content: "لعبة سباق منصات بالبكسل آرت بطلها قنبلة دريم. جرّب كل الحركات في غرفة التجربة." },
      { property: "og:title", content: "اكس دريم مومب — غرفة التجربة" },
      { property: "og:description", content: "لعبة سباق منصات بالبكسل آرت بطلها قنبلة دريم." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen flex-col items-center gap-4 bg-background px-3 py-6 text-foreground">
      <header className="text-center">
        <h1 className="text-4xl font-black tracking-tight text-primary md:text-5xl">{AR.title}</h1>
        <p className="mt-1 text-muted-foreground">{AR.subtitle}</p>
      </header>
      <GameCanvas />
    </main>
  );
}
