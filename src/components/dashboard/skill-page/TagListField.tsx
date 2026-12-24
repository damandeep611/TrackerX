"use client";

import { useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { MAX_SKILL_TAGS, MAX_TAG_LENGTH } from "@/types/skillDashboardTypes";

/** New tags from typed text: split on commas and line breaks, trimmed, without repeats of `existing`. */
export function parseTags(text: string, existing: string[]): string[] {
  const seen = new Set(existing.map((t) => t.toLowerCase()));
  const out: string[] = [];
  for (const part of text.split(/[,\n]/)) {
    const t = part.trim().slice(0, MAX_TAG_LENGTH);
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
  }
  return out;
}

/**
 * A new skill's tag list: Enter or a comma adds a tag, a pasted "a, b, c" adds
 * them all, Backspace on empty takes the last one back.
 */
export function TagListField({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
}) {
  const [text, setText] = useState("");
  const full = value.length >= MAX_SKILL_TAGS;

  const add = (raw: string) => {
    onChange([...value, ...parseTags(raw, value)].slice(0, MAX_SKILL_TAGS));
    setText("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && text.trim()) {
      e.preventDefault(); // Enter on an empty field still submits the form
      add(text);
    } else if (e.key === "Backspace" && !text && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div className="grid gap-1.5">
      <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-input bg-card px-2 py-1.5 focus-within:border-border-strong focus-within:ring-[3px] focus-within:ring-ring/40">
        {value.map((tag) => (
          <span key={tag} className="inline-flex h-6 items-center gap-1 rounded-full bg-brand-soft pr-1 pl-2.5 text-xs text-brand">
            {tag}
            <button
              type="button"
              onClick={() => onChange(value.filter((t) => t !== tag))}
              className="rounded-full p-0.5 outline-none hover:bg-brand/15 focus-visible:ring-[3px] focus-visible:ring-ring"
              aria-label={`Remove tag ${tag}`}
            >
              <X className="size-3" />
            </button>
          </span>
        ))}
        {!full && (
          <input
            id={id}
            value={text}
            onChange={(e) => (/[,\n]/.test(e.target.value) ? add(e.target.value) : setText(e.target.value))}
            onKeyDown={onKeyDown}
            // A tag typed but not entered would be lost on submit.
            onBlur={() => text.trim() && add(text)}
            placeholder={value.length ? "Add another…" : "e.g. Reading, Practice, Projects"}
            className="h-6 min-w-28 flex-1 bg-transparent text-sm outline-none placeholder:text-subtle-foreground"
          />
        )}
      </div>
      <p className="text-xs text-subtle-foreground">
        <span className="tabular">
          {value.length} of {MAX_SKILL_TAGS}
        </span>
        . Tasks in this skill pick from this list.
      </p>
    </div>
  );
}
