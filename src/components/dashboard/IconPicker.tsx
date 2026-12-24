"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { IconBadge } from "@/components/ui/icon-badge";
import { cn } from "@/lib/utils";
import { ITEM_ICONS, ITEM_ICON_KEYS, type ItemIconKey } from "@/lib/item-icons";
import { SKILL_COLORS } from "@/lib/skill-colors";

/** Grid of icons; the picked one is ringed in the item's color. */
export function IconPicker({
  value,
  onChange,
  color,
}: {
  value: ItemIconKey;
  onChange: (key: ItemIconKey) => void;
  /** Accent for the selected ring; brand when omitted. */
  color?: string;
}) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Icon</legend>
      <div role="radiogroup" aria-label="Icon" className="grid grid-cols-6 gap-1.5 sm:grid-cols-9">
        {ITEM_ICON_KEYS.map((key) => {
          const { icon: Icon, label } = ITEM_ICONS[key];
          const selected = value === key;
          return (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={label}
              title={label}
              onClick={() => onChange(key)}
              className={cn(
                "flex size-10 items-center justify-center rounded-lg border bg-surface-2 text-muted-foreground transition-colors outline-none hover:bg-surface-3 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring",
                selected ? "border-transparent text-foreground ring-2" : "border-border"
              )}
              style={selected ? ({ "--tw-ring-color": color ?? "var(--brand)" } as React.CSSProperties) : undefined}
            >
              <Icon className="size-[18px]" />
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The preset skill colors as round swatches. */
export function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-2 text-sm font-medium">Color</legend>
      <div className="flex flex-wrap gap-2">
        {SKILL_COLORS.map((c) => {
          const selected = value === c.value;
          return (
            <button
              key={c.value}
              type="button"
              aria-label={c.name}
              aria-pressed={selected}
              onClick={() => onChange(c.value)}
              className={cn(
                "flex size-7 items-center justify-center rounded-full ring-offset-2 ring-offset-popover transition-shadow outline-none focus-visible:ring-[3px] focus-visible:ring-ring",
                selected && "ring-2 ring-foreground/60"
              )}
              style={{ background: c.value }}
            >
              {selected && <Check className="size-3.5 text-white" aria-hidden />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/**
 * Change an item's icon (and color, when `initialColor` is given).
 * Mount it only while open so it starts from the item's current values.
 */
export function AppearanceDialog({
  onOpenChange,
  title,
  initialIcon,
  initialColor,
  onSave,
  className,
}: {
  onOpenChange: (open: boolean) => void;
  title: string;
  initialIcon: ItemIconKey;
  initialColor?: string;
  onSave: (value: { icon: ItemIconKey; color?: string }) => Promise<void>;
  className?: string;
}) {
  const [icon, setIcon] = useState<ItemIconKey>(initialIcon);
  const [color, setColor] = useState(initialColor);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await onSave({ icon, color });
      onOpenChange(false);
    } catch {
      // onSave reports the failure; keep the dialog open so the user can retry.
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className={className}>
        <DialogHeader className="flex-row items-center gap-3 text-left">
          <IconBadge icon={icon} color={color} size="lg" />
          <div className="grid gap-1">
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>Shown on its card and page.</DialogDescription>
          </div>
        </DialogHeader>
        <IconPicker value={icon} onChange={setIcon} color={color} />
        {color !== undefined && <ColorPicker value={color} onChange={setColor} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" variant="brand" onClick={save} disabled={saving}>
            {saving && <Loader2 className="animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
