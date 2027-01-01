import type { ReactNode } from "react";

/** A chart's card: its name, and on the right what it says right now. */
export function ChartCard({ title, read, children }: { title: string; read: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className="min-w-0 rounded-2xl border border-border bg-card px-4 py-3.5 shadow-panel sm:px-5 sm:py-4">
      <div className="mb-3.5 flex min-h-6 items-center justify-between gap-4">
        <h2 className="shrink-0 text-[15px] font-semibold text-foreground">{title}</h2>
        <div className="min-w-0 truncate text-right text-[13px] text-muted-foreground">{read}</div>
      </div>
      {children}
    </section>
  );
}
