"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { LayoutGroup } from "motion/react";
import { Menu, PanelLeftClose, PanelLeftOpen, Plus, Search } from "lucide-react";
import { Brand } from "@/components/brand";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AddSkillDialog } from "@/components/dashboard/skillcardComponents/add-skill-dialog";
import { useHydrated } from "@/hooks/useHydrated";
import { useLocalStorageBoolean } from "@/hooks/useLocalStorageState";
import { useSandboxes } from "@/hooks/useSandbox";
import { useSkillCards } from "@/hooks/useSkills";
import { useTodayOpenTasks } from "@/hooks/useTracker";
import { formatHours } from "@/lib/insights";
import { ADD_TASK_INPUT_ID } from "@/components/dashboard/tracker/TaskTable";
import { CommandPalette } from "./CommandPalette";
import SidebarSection from "./sidebar-section";
import SidebarItem from "./sidebar-item";
import UserProfile from "./user-profile";
import { isNavActive, mainNav, type NavKey } from "./nav-config";

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

function isTyping(el: EventTarget | null) {
  const node = el as HTMLElement | null;
  return !!node && (node.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(node.tagName));
}

function SidebarBrand({ isCollapsed = false }: { isCollapsed?: boolean }) {
  return (
    <Link href="/dashboard" className="rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
      <Brand hideName={isCollapsed} />
    </Link>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-md border border-sidebar-border px-1.5 py-px font-sans text-[11px] text-subtle-foreground">
      {children}
    </kbd>
  );
}

function NavContent({
  isCollapsed = false,
  layoutGroup,
  onNavigate,
  onSearch,
  onAddSkill,
}: {
  isCollapsed?: boolean;
  layoutGroup: string;
  onNavigate?: () => void;
  onSearch: () => void;
  onAddSkill: () => void;
}) {
  const pathname = usePathname();
  const skills = useSkillCards().data ?? [];
  const navProps = { isCollapsed, layoutGroup, onNavigate };

  return (
    <LayoutGroup id={layoutGroup}>
      <div className="flex-1 overflow-x-hidden overflow-y-auto scrollbar-hide px-3">
        <SearchButton isCollapsed={isCollapsed} onClick={onSearch} />

        {/* useSearchParams needs a Suspense boundary; until it resolves, Today/History use "no tab". */}
        <Suspense fallback={<MainNav {...navProps} tab={null} />}>
          <MainNavWithTab {...navProps} />
        </Suspense>

        {skills.length > 0 && (
          <SidebarSection
            title="Skills"
            isCollapsed={isCollapsed}
            action={
              <button
                type="button"
                onClick={onAddSkill}
                aria-label="New skill"
                className="flex size-5 items-center justify-center rounded-md text-subtle-foreground outline-none hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring"
              >
                <Plus className="size-3.5" />
              </button>
            }
          >
            {skills.map((s) => {
              const href = `/dashboard/skills/${s.slug}`;
              return (
                <SidebarItem
                  key={s.id}
                  href={href}
                  title={s.skillName}
                  leading={
                    <span
                      className={cn("size-2.5 rounded-full", isCollapsed && "size-3")}
                      style={{ background: s.skillColor }}
                      aria-hidden
                    />
                  }
                  trailing={formatHours(s.currentHours * 60)}
                  isActive={pathname === href}
                  isCollapsed={isCollapsed}
                  layoutGroup={layoutGroup}
                  onNavigate={onNavigate}
                />
              );
            })}
          </SidebarSection>
        )}
      </div>
    </LayoutGroup>
  );
}

type MainNavProps = { isCollapsed: boolean; layoutGroup: string; onNavigate?: () => void };

function MainNavWithTab(props: MainNavProps) {
  return <MainNav {...props} tab={useSearchParams().get("tab")} />;
}

/** Today / Overview / History / Sandboxes. `tab` is the tracker's ?tab= (History lives there). */
function MainNav({ isCollapsed, layoutGroup, onNavigate, tab }: MainNavProps & { tab: string | null }) {
  const pathname = usePathname();
  const openTasks = useTodayOpenTasks();
  const sandboxCount = useSandboxes().data?.sandboxes.length;
  const trailing: Partial<Record<NavKey, React.ReactNode>> = {
    today: openTasks ? <span className="text-warning">{openTasks} left</span> : undefined,
    sandboxes: sandboxCount || undefined,
  };

  return (
    <nav aria-label="Main" className="mt-2 space-y-0.5">
      {mainNav.map((item) => (
        <SidebarItem
          key={item.key}
          href={item.href}
          title={item.title}
          leading={<item.icon strokeWidth={1.9} />}
          trailing={trailing[item.key]}
          isActive={isNavActive(pathname, tab, item.key)}
          isCollapsed={isCollapsed}
          layoutGroup={layoutGroup}
          onNavigate={onNavigate}
        />
      ))}
    </nav>
  );
}

function SearchButton({ isCollapsed, onClick }: { isCollapsed: boolean; onClick: () => void }) {
  // The server can't know the platform; show Ctrl until hydrated.
  const mac = useHydrated() && isMac();
  const button = (
    <button
      type="button"
      onClick={onClick}
      aria-label="Search"
      aria-keyshortcuts="Control+K Meta+K"
      className={cn(
        "flex h-9 w-full items-center gap-2 rounded-lg border border-sidebar-border bg-background/60 px-2.5 text-[13px] text-subtle-foreground outline-none transition-colors hover:border-border-strong hover:text-muted-foreground focus-visible:ring-[3px] focus-visible:ring-ring",
        isCollapsed && "justify-center px-0"
      )}
    >
      <Search className="size-4 shrink-0" aria-hidden />
      {!isCollapsed && (
        <>
          <span className="flex-1 text-left">Search…</span>
          <Kbd>{mac ? "⌘K" : "Ctrl K"}</Kbd>
        </>
      )}
    </button>
  );
  if (!isCollapsed) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right">Search</TooltipContent>
    </Tooltip>
  );
}

function AddTaskLink({ isCollapsed, onNavigate }: { isCollapsed?: boolean; onNavigate?: () => void }) {
  const link = (
    <Link
      href="/dashboard/tracker?add=1"
      onClick={onNavigate}
      aria-keyshortcuts="N"
      className={cn(
        "flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-sidebar-foreground outline-none transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring",
        isCollapsed && "justify-center px-0"
      )}
    >
      <Plus className="size-4 shrink-0" strokeWidth={1.9} aria-hidden />
      {!isCollapsed && (
        <>
          <span className="flex-1">Add a task</span>
          <Kbd>N</Kbd>
        </>
      )}
    </Link>
  );
  if (!isCollapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">Add a task (N)</TooltipContent>
    </Tooltip>
  );
}

export default function Sidebar() {
  const router = useRouter();
  const [isCollapsed, setIsCollapsed] = useLocalStorageBoolean("sidebar-collapsed", false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [addingSkill, setAddingSkill] = useState(false);
  const skills = useSkillCards().data ?? [];
  const sandboxes = useSandboxes().data?.sandboxes ?? [];
  const ToggleIcon = isCollapsed ? PanelLeftOpen : PanelLeftClose;

  // Ctrl/⌘ K opens search anywhere; N adds a task (when not typing).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((o) => !o);
        return;
      }
      if (e.key.toLowerCase() !== "n" || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      if (document.querySelector('[role="dialog"]')) return;
      e.preventDefault();
      const input = document.getElementById(ADD_TASK_INPUT_ID);
      if (input) input.focus();
      else router.push("/dashboard/tracker?add=1");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  const categories = [...new Set(skills.map((s) => s.category))];
  const footer = (collapsed: boolean, onNavigate?: () => void) => (
    <div className="space-y-1 border-t border-sidebar-border p-3">
      <AddTaskLink isCollapsed={collapsed} onNavigate={onNavigate} />
      <UserProfile isCollapsed={collapsed} />
    </div>
  );

  return (
    <TooltipProvider>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-300 ease-[var(--ease-out-soft)] md:flex",
          isCollapsed ? "w-[68px]" : "w-64"
        )}
      >
        <div className={cn("flex h-14 items-center px-4", isCollapsed ? "justify-center" : "justify-between")}>
          {!isCollapsed && <SidebarBrand />}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setIsCollapsed(!isCollapsed)}
                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!isCollapsed}
              >
                <ToggleIcon />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">{isCollapsed ? "Expand" : "Collapse"}</TooltipContent>
          </Tooltip>
        </div>

        <NavContent
          isCollapsed={isCollapsed}
          layoutGroup="sidebar-desktop"
          onSearch={() => setSearchOpen(true)}
          onAddSkill={() => setAddingSkill(true)}
        />
        {footer(isCollapsed)}
      </aside>

      {/* Mobile top bar + drawer */}
      <div className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b border-sidebar-border bg-sidebar/90 px-4 backdrop-blur md:hidden">
        <SidebarBrand />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" onClick={() => setSearchOpen(true)} aria-label="Search">
            <Search />
          </Button>
          <Button variant="ghost" size="icon-sm" onClick={() => setMobileOpen(true)} aria-label="Open menu">
            <Menu />
          </Button>
        </div>
      </div>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 gap-0 bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-14 items-center px-4">
            <SidebarBrand />
          </div>
          <NavContent
            layoutGroup="sidebar-mobile"
            onNavigate={() => setMobileOpen(false)}
            onSearch={() => {
              setMobileOpen(false);
              setSearchOpen(true);
            }}
            onAddSkill={() => {
              setMobileOpen(false);
              setAddingSkill(true);
            }}
          />
          {footer(false, () => setMobileOpen(false))}
        </SheetContent>
      </Sheet>

      {searchOpen && (
        <CommandPalette onClose={() => setSearchOpen(false)} skills={skills} sandboxes={sandboxes} />
      )}
      <AddSkillDialog open={addingSkill} onOpenChange={setAddingSkill} categories={categories} />
    </TooltipProvider>
  );
}
