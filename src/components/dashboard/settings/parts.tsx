import { useId, type ReactNode } from "react";
import { Card } from "@/components/ui/card";

/** One named group of settings. The list beside it scrolls here and moves focus to it. */
export function Section({ id, title, text, children }: { id: string; title: string; text: string; children: ReactNode }) {
  return (
    <section id={id} tabIndex={-1} aria-labelledby={`${id}-title`} className="scroll-mt-8 outline-none">
      <div className="px-1 pb-3">
        <h2 id={`${id}-title`} className="text-lg font-semibold tracking-tight text-foreground">
          {title}
        </h2>
        <p className="text-[13px] text-muted-foreground">{text}</p>
      </div>
      <Card className="divide-y divide-border px-4">{children}</Card>
    </section>
  );
}

export function Row({
  title,
  text,
  control,
  children,
}: {
  title: string;
  text?: ReactNode;
  /** Gets the title's id, to label the control with it. */
  control: (labelId: string) => ReactNode;
  /** Under the title and control, full width. */
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <div className="py-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
        <div className="min-w-0 flex-1 basis-40">
          <h3 id={id} className="text-sm font-medium text-foreground">
            {title}
          </h3>
          {text && <p className="mt-0.5 max-w-[54ch] text-[13px] text-muted-foreground">{text}</p>}
        </div>
        {control(id)}
      </div>
      {children}
    </div>
  );
}
