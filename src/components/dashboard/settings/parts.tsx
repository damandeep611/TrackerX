import { useId, type ReactNode } from "react";
import { Card, CardHeader, CardTitle, Well } from "@/components/ui/card";

/** One card of settings: a title over rows. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <Well className="divide-y divide-border/70 px-4 py-0">{children}</Well>
    </Card>
  );
}

export function Row({
  title,
  text,
  control,
  children,
}: {
  title: string;
  text?: string;
  /** Gets the title's id, to label the control with it. */
  control?: (labelId: string) => ReactNode;
  /** Under the title and control, full width. */
  children?: ReactNode | ((labelId: string) => ReactNode);
}) {
  const id = useId();
  return (
    <div className="py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5">
        <div className="min-w-0 flex-1 basis-52">
          <h2 id={id} className="text-sm font-medium text-foreground">
            {title}
          </h2>
          {text && <p className="mt-0.5 max-w-prose text-[13px] text-muted-foreground">{text}</p>}
        </div>
        {control?.(id)}
      </div>
      {typeof children === "function" ? children(id) : children}
    </div>
  );
}
