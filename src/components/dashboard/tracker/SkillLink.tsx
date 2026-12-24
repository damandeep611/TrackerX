"use client";

import { createContext, createElement, useContext, type ReactNode } from "react";
import { Check, Target } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { resolveItemIcon } from "@/lib/item-icons";
import { cn } from "@/lib/utils";
import type { SkillLink, SkillOption } from "@/types/tracker";

/** The user's skills, for every chip and picker on the Today page. */
const SkillOptionsContext = createContext<SkillOption[]>([]);

export function SkillOptionsProvider({ skills, children }: { skills: SkillOption[]; children: ReactNode }) {
  return <SkillOptionsContext.Provider value={skills}>{children}</SkillOptionsContext.Provider>;
}

export const useSkillOptions = () => useContext(SkillOptionsContext);

/** A skill's icon in its own colour (stored data, not a theme token). */
function SkillIcon({ skill, className }: { skill: SkillOption; className?: string }) {
  return (
    <span aria-hidden className="inline-flex shrink-0" style={{ color: skill.color }}>
      {createElement(resolveItemIcon(skill.icon, skill.name, skill.category), {
        className: cn("size-3.5 text-current!", className),
        strokeWidth: 2.2,
      })}
    </span>
  );
}

/** Menu items: every skill; one with tags opens a second list to pick a tag (or none). */
export function SkillLinkItems({ value, onChange }: { value: SkillLink; onChange: (link: SkillLink) => void }) {
  const skills = useSkillOptions();
  return (
    <>
      {skills.map((s) => {
        const on = value.skillId === s.id;
        const label = (
          <>
            <SkillIcon skill={s} />
            <span className="min-w-0 flex-1 truncate">{s.name}</span>
            {on && <Check className="text-brand" aria-label="Linked" />}
          </>
        );
        if (s.tags.length === 0) {
          return (
            <DropdownMenuItem key={s.id} onSelect={() => onChange({ skillId: s.id, skillTag: null })}>
              {label}
            </DropdownMenuItem>
          );
        }
        return (
          <DropdownMenuSub key={s.id}>
            <DropdownMenuSubTrigger className="gap-2">{label}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-80 w-48 overflow-y-auto">
              <DropdownMenuItem onSelect={() => onChange({ skillId: s.id, skillTag: null })}>
                <span className="flex-1">No tag</span>
                {on && !value.skillTag && <Check className="text-brand" aria-label="Chosen" />}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {s.tags.map((tag) => (
                <DropdownMenuItem key={tag} onSelect={() => onChange({ skillId: s.id, skillTag: tag })}>
                  <span className="min-w-0 flex-1 truncate">{tag}</span>
                  {on && value.skillTag === tag && <Check className="text-brand" aria-label="Chosen" />}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        );
      })}
      {value.skillId && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onChange({ skillId: null, skillTag: null })}>Remove link</DropdownMenuItem>
        </>
      )}
    </>
  );
}

/**
 * The skill a task counts toward, as a chip ("Rust · Reading") that opens the
 * picker. Without a link it is a small button, shown only when `showEmpty`.
 */
export function SkillChip({
  value,
  onChange,
  readOnly,
  showEmpty = false,
  title,
  className,
  emptyClassName,
}: {
  value: SkillLink;
  onChange: (link: SkillLink) => void;
  readOnly?: boolean;
  showEmpty?: boolean;
  /** The task's title, for the button's label. */
  title: string;
  className?: string;
  /** Extra classes for the "not linked yet" button (rows reveal it on hover). */
  emptyClassName?: string;
}) {
  const skills = useSkillOptions();
  const skill = skills.find((s) => s.id === value.skillId);
  if (!skill && (!showEmpty || readOnly || skills.length === 0)) return null;

  const chip = cn(
    "inline-flex h-5 max-w-40 shrink-0 items-center gap-1 rounded-full bg-surface-3 px-1.5 text-[11px] text-muted-foreground",
    className
  );
  const content = skill && (
    <>
      <SkillIcon skill={skill} className="size-3" />
      <span className="truncate">
        {skill.name}
        {value.skillTag && <span className="text-subtle-foreground"> · {value.skillTag}</span>}
      </span>
    </>
  );
  const full = skill ? `${skill.name}${value.skillTag ? ` · ${value.skillTag}` : ""}` : "";

  if (readOnly) {
    return (
      <span className={chip} title={`Counts toward ${full}`}>
        {content}
      </span>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={skill ? `Counts toward ${full}` : "Link to a skill"}
          aria-label={skill ? `${title} counts toward ${full}. Change` : `Link ${title} to a skill`}
          className={cn(
            "outline-none transition-colors hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring",
            skill
              ? chip
              : cn(
                  "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-subtle-foreground hover:bg-surface-3",
                  className,
                  emptyClassName
                )
          )}
        >
          {content ?? <Target className="size-3.5" aria-hidden />}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="max-h-80 w-52">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Counts toward</DropdownMenuLabel>
        <SkillLinkItems value={value} onChange={onChange} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
