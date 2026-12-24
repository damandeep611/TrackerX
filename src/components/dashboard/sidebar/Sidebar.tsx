"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { ChevronDown, ChevronRight, CircleCheck, Menu, Plus, Search, Target, Terminal } from "lucide-react";
import { APP_NAME, Brand } from "@/components/brand";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { IconBadge } from "@/components/ui/icon-badge";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { CreateSandboxDialog } from "@/components/dashboard/sandbox/SandboxDialogs";
import { AddSkillDialog } from "@/components/dashboard/skillcardComponents/add-skill-dialog";
import { useHydrated } from "@/hooks/useHydrated";
import { useLocalStorageBoolean } from "@/hooks/useLocalStorageState";
import { useSandboxes } from "@/hooks/useSandbox";
import { useSettings } from "@/hooks/useSettings";
import { useSkillCards } from "@/hooks/useSkills";
import { useTodayOpenTasks } from "@/hooks/useTracker";
import { formatHours } from "@/lib/insights";
import { duration, ease } from "@/lib/motion";
import { ADD_TASK_INPUT_ID } from "@/components/dashboard/tracker/TaskTable";
import { CommandPalette } from "./CommandPalette";
import { HoverPill } from "./HoverPill";
import SidebarSection from "./sidebar-section";
import SidebarItem, { sidebarRow } from "./sidebar-item";
import UserProfile from "./user-profile";
import { isNavActive, mainNav, sandboxesNav, settingsNav, type NavItem } from "./nav-config";

const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

function isTyping(el: EventTarget | null) {
  const node = el as HTMLElement | null;
  return !!node && (node.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(node.tagName));
}

function SidebarBrand() {
  return (
    <Link href="/dashboard" className="rounded-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring">
      <Brand />
    </Link>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="rounded-md border border-border-strong px-1 py-px font-sans text-[11px] leading-4 text-subtle-foreground transition-colors group-hover:text-foreground dark:text-muted-foreground dark:group-hover:text-foreground">
      {children}
    </kbd>
  );
}

/** Rows shown before "All N skills" / "All N sandboxes". */
const SKILLS_SHOWN = 6;
const SANDBOXES_SHOWN = 3;

const BADGE = "size-5 shadow-none transition-transform duration-200 ease-out group-hover:scale-110 [&_svg]:size-[11px]";

type NavProps = { isCollapsed: boolean; layoutGroup: string; onNavigate?: () => void };

function NavContent({
  isCollapsed = false,
  layoutGroup,
  onNavigate,
  onSearch,
}: Omit<NavProps, "isCollapsed"> & { isCollapsed?: boolean; onSearch: () => void }) {
  const navProps = { isCollapsed, layoutGroup, onNavigate };
  const { showSandboxes } = useSettings();

  return (
    <LayoutGroup id={layoutGroup}>
      {/* No box of its own; the tone reaches the rows here and in the phone drawer. */}
      <div className="tone-green contents">
      <div className="flex-1 overflow-x-hidden overflow-y-auto scrollbar-hide px-2.5 pb-3">
        <HoverPill>
          <SearchButton isCollapsed={isCollapsed} onClick={onSearch} />
          {/* useSearchParams needs a Suspense boundary; until it resolves, Today/History use "no tab". */}
          <Suspense fallback={<MainNav {...navProps} tab={null} />}>
            <MainNavWithTab {...navProps} />
          </Suspense>
          <SkillsNav {...navProps} />
          {showSandboxes && <SandboxesNav {...navProps} />}
        </HoverPill>
      </div>
      <HoverPill className="mx-2.5 mt-2 mb-1">
        <NavLink item={settingsNav} {...navProps} />
      </HoverPill>
      </div>
    </LayoutGroup>
  );
}

function NavLink({ item, tab = null, ...props }: NavProps & { item: NavItem; tab?: string | null; count?: number }) {
  const pathname = usePathname();
  return (
    <SidebarItem
      href={item.href}
      title={item.title}
      leading={<item.icon className={cn("size-4 transition-transform duration-200 ease-out", item.hover)} strokeWidth={1.9} />}
      isActive={isNavActive(pathname, tab, item.key)}
      {...props}
    />
  );
}

function MainNavWithTab(props: NavProps) {
  return <MainNav {...props} tab={useSearchParams().get("tab")} />;
}

/** Today / Overview / History. `tab` is the tracker's ?tab= (History lives there). */
function MainNav({ tab, ...props }: NavProps & { tab: string | null }) {
  const openTasks = useTodayOpenTasks();
  return (
    <nav aria-label="Main" className="mt-px space-y-px">
      {mainNav.map((item) => (
        <NavLink key={item.key} item={item} tab={tab} count={item.key === "today" ? (openTasks ?? 0) : undefined} {...props} />
      ))}
    </nav>
  );
}

function SkillsNav(props: NavProps) {
  const pathname = usePathname();
  const skills = useSkillCards().data ?? [];
  const [all, setAll] = useState(false);
  if (skills.length === 0) return null;
  const hrefOf = (slug: string) => `/dashboard/skills/${slug}`;
  // The open skill is always in the list, even when it's further down.
  const shown = all ? skills : skills.filter((s, i) => i < SKILLS_SHOWN || pathname === hrefOf(s.slug));

  return (
    <SidebarSection title="Skills" isCollapsed={props.isCollapsed}>
      {/* The first ones are just there; the rest unfold one after another. */}
      <AnimatePresence initial={false}>
        {shown.map((s, i) => (
          <motion.div
            key={s.id}
            initial={{ height: 0, opacity: 0, overflow: "hidden" }}
            // Visible again once open, so the current row's edge mark and focus rings aren't cut.
            animate={{ height: "auto", opacity: 1, transitionEnd: { overflow: "visible" } }}
            exit={{ height: 0, opacity: 0, overflow: "hidden" }}
            transition={{ duration: duration.base, ease: ease.out, delay: all ? Math.min(Math.max(0, i - SKILLS_SHOWN), 8) * 0.025 : 0 }}
          >
            <SidebarItem
              href={hrefOf(s.slug)}
              title={s.skillName}
              leading={<IconBadge icon={s.icon} hints={[s.skillName, s.category]} color={s.skillColor} size="sm" soft className={BADGE} />}
              trailing={formatHours(s.currentHours * 60)}
              isActive={pathname === hrefOf(s.slug)}
              {...props}
            />
          </motion.div>
        ))}
      </AnimatePresence>
      {skills.length > SKILLS_SHOWN && !props.isCollapsed && (
        <button
          type="button"
          data-row
          aria-expanded={all}
          onClick={() => setAll((v) => !v)}
          className={cn(sidebarRow, "justify-between text-xs text-muted-foreground")}
        >
          {all ? "Show fewer" : `All ${skills.length} skills`}
          <ChevronRight className={cn("size-3.5 transition-transform duration-200", all ? "-rotate-90" : "group-hover:translate-x-0.5")} aria-hidden />
        </button>
      )}
    </SidebarSection>
  );
}

function SandboxesNav(props: NavProps) {
  const pathname = usePathname();
  const sandboxes = useSandboxes().data?.sandboxes ?? [];
  const hrefOf = (id: string) => `/dashboard/sandbox/${id}`;
  const shown = sandboxes.filter((s, i) => i < SANDBOXES_SHOWN || pathname === hrefOf(s.id));
  const listActive = isNavActive(pathname, null, sandboxesNav.key);

  return (
    <SidebarSection title="Sandboxes" isCollapsed={props.isCollapsed}>
      {shown.map((s) => (
        <SidebarItem
          key={s.id}
          href={hrefOf(s.id)}
          title={s.name}
          leading={<IconBadge icon={s.icon} hints={[s.name]} size="sm" soft className={BADGE} />}
          trailing={formatHours(s.totalMinutes)}
          isActive={pathname === hrefOf(s.id)}
          {...props}
        />
      ))}
      {/* Always there: it's the only way to the Sandboxes page. */}
      <SidebarItem
        href={sandboxesNav.href}
        title={sandboxes.length > 1 ? `All ${sandboxes.length} sandboxes` : "Sandboxes page"}
        leading={
          <sandboxesNav.icon className={cn("size-4 transition-transform duration-200 ease-out", sandboxesNav.hover)} strokeWidth={1.9} />
        }
        isActive={listActive}
        {...props}
      />
    </SidebarSection>
  );
}

function SearchButton({ isCollapsed, onClick }: { isCollapsed: boolean; onClick: () => void }) {
  // The server can't know the platform; show Ctrl until hydrated.
  const mac = useHydrated() && isMac();
  const button = (
    <button
      type="button"
      data-row
      onClick={onClick}
      aria-label="Search"
      aria-keyshortcuts="Control+K Meta+K"
      className={cn(sidebarRow, isCollapsed && "justify-center px-0")}
    >
      <span className="relative flex w-5 shrink-0 justify-center">
        <Search
          className="size-4 text-muted-foreground transition-[color,scale,rotate] duration-200 ease-out group-hover:scale-110 group-hover:-rotate-12 group-hover:text-foreground"
          strokeWidth={1.9}
          aria-hidden
        />
      </span>
      {!isCollapsed && (
        <>
          <span className="flex-1 animate-in transition-transform duration-200 ease-out fade-in group-hover:translate-x-0.5">Search</span>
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

/** One button for everything you can add. */
function NewMenu({
  isCollapsed = false,
  onTask,
  onSkill,
  onSandbox,
}: {
  isCollapsed?: boolean;
  onTask: () => void;
  onSkill: () => void;
  onSandbox: () => void;
}) {
  const { showSandboxes } = useSettings();
  const chose = useRef(false);
  const pick = (run: () => void) => () => {
    chose.current = true;
    run();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="secondary" size="sm" aria-label="New" className={cn(
            "group/new h-8 gap-1.5 bg-surface-3 px-2.5 text-[12.5px] transition-[background-color,scale] hover:bg-border-strong active:scale-95",
            isCollapsed && "w-8 px-0"
          )}>
          <Plus className="transition-transform duration-200 ease-out group-hover/new:rotate-90 group-data-[state=open]/new:rotate-45" />
          {!isCollapsed && (
            <>
              New
              <ChevronDown className="size-3 text-muted-foreground transition-transform duration-200 group-data-[state=open]/new:rotate-180" />
            </>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={isCollapsed ? "start" : "end"}
        className="w-44"
        // A chosen action moves focus itself (task field or dialog); Esc gives it back to the button.
        onCloseAutoFocus={(e) => {
          if (chose.current) e.preventDefault();
          chose.current = false;
        }}
      >
        <DropdownMenuItem onSelect={pick(onTask)}>
          <CircleCheck />
          Task
          <DropdownMenuShortcut>N</DropdownMenuShortcut>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={pick(onSkill)}>
          <Target />
          Skill
        </DropdownMenuItem>
        {showSandboxes && (
          <DropdownMenuItem onSelect={pick(onSandbox)}>
            <Terminal />
            Sandbox
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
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
  const [addingSandbox, setAddingSandbox] = useState(false);
  const { showSandboxes } = useSettings();

  const addTask = useCallback(() => {
    // On a day that's open for changes the field is there already; otherwise go to Today.
    const input = document.getElementById(ADD_TASK_INPUT_ID);
    if (input) input.focus();
    else router.push("/dashboard/tracker?add=1");
  }, [router]);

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
      addTask();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [addTask]);

  const categories = [...new Set(skills.map((s) => s.category))];
  /** The New menu; on phones the drawer closes first. */
  const newMenu = (collapsed: boolean, before?: () => void) => (
    <NewMenu
      isCollapsed={collapsed}
      onTask={() => {
        before?.();
        // After the menu (and drawer) let go of the focus.
        setTimeout(addTask, before ? 250 : 0);
      }}
      onSkill={() => {
        before?.();
        setAddingSkill(true);
      }}
      onSandbox={() => {
        before?.();
        setAddingSandbox(true);
      }}
    />
  );

  return (
    <TooltipProvider>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden h-dvh shrink-0 flex-col bg-sidebar transition-[width] duration-300 ease-[var(--ease-out-soft)] border-r border-border-strong/80 md:flex",
          isCollapsed ? "w-14" : "w-[264px]"
        )}
      >
        <div className={cn("flex shrink-0 items-center gap-1.5 px-2.5", isCollapsed ? "flex-col pt-3 pb-2" : "h-14")}>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="active:scale-90"
                onClick={() => setIsCollapsed(!isCollapsed)}
                aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                aria-expanded={!isCollapsed}
              >
                <Menu className="size-4" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right">{isCollapsed ? "Expand" : "Collapse"}</TooltipContent>
          </Tooltip>
          {!isCollapsed && (
            <Link
              href="/dashboard"
              className="mr-auto animate-in rounded-lg text-sm font-semibold fade-in tracking-tight text-foreground outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
            >
              {APP_NAME}
            </Link>
          )}
          {newMenu(isCollapsed)}
        </div>

        <NavContent isCollapsed={isCollapsed} layoutGroup="sidebar-desktop" onSearch={() => setSearchOpen(true)} />
        <div className="mx-2.5 border-t border-sidebar-border py-2">
          <UserProfile isCollapsed={isCollapsed} />
        </div>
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
          {/* Room on the right for the sheet's close button. */}
          <div className="flex h-16 shrink-0 items-center justify-between gap-2 pr-12 pl-4">
            <SidebarBrand />
            {newMenu(false, () => setMobileOpen(false))}
          </div>
          <NavContent
            layoutGroup="sidebar-mobile"
            onNavigate={() => setMobileOpen(false)}
            onSearch={() => {
              setMobileOpen(false);
              setSearchOpen(true);
            }}
          />
          <div className="mx-2.5 border-t border-sidebar-border py-2">
            <UserProfile />
          </div>
        </SheetContent>
      </Sheet>

      {searchOpen && (
        <CommandPalette onClose={() => setSearchOpen(false)} skills={skills} sandboxes={showSandboxes ? sandboxes : null} />
      )}
      <AddSkillDialog open={addingSkill} onOpenChange={setAddingSkill} categories={categories} />
      <CreateSandboxDialog open={addingSandbox} onOpenChange={setAddingSandbox} />
    </TooltipProvider>
  );
}
