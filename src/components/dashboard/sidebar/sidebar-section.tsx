import { ReactNode } from "react";

interface SidebarSectionProps {
  title: string;
  children: ReactNode;
  isCollapsed?: boolean;
  /** e.g. a "+" button next to the title. */
  action?: ReactNode;
}

export default function SidebarSection({ title, children, isCollapsed, action }: SidebarSectionProps) {
  return (
    <div className="space-y-0.5">
      {isCollapsed ? (
        <div className="mx-auto my-3 h-px w-6 bg-sidebar-border" aria-hidden />
      ) : (
        <div className="flex items-center justify-between px-2.5 pt-5 pb-1">
          <h3 className="text-[11px] font-medium text-subtle-foreground">{title}</h3>
          {action}
        </div>
      )}
      <nav aria-label={title} className="space-y-0.5">
        {children}
      </nav>
    </div>
  );
}
