"use client";

import { toast } from "react-hot-toast";
import { cn } from "@/lib/utils";

/** A toast with an Undo action, used instead of confirmation dialogs for reversible actions. */
export function undoToast(
  message: string,
  onUndo: () => void,
  { duration = 6000, className }: { duration?: number; /** e.g. a `tone-*` class: toasts render outside the page. */ className?: string } = {}
) {
  toast(
    (t) => (
      <span className={cn("flex items-center gap-3 text-sm", className)}>
        {message}
        <button
          type="button"
          onClick={() => {
            toast.dismiss(t.id);
            onUndo();
          }}
          className="rounded-md px-2 py-1 text-xs font-medium text-brand hover:bg-brand-soft outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
        >
          Undo
        </button>
      </span>
    ),
    { duration }
  );
}
