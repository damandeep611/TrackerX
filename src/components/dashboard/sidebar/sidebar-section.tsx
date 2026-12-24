import { ReactNode } from "react";

interface SidebarSectionProps {
  title: string;
  children: ReactNode;
  isCollapsed?: boolean;
}

export default function SidebarSection({ title, children, isCollapsed }: SidebarSectionProps) {
  return (
    <div>
      {isCollapsed ? (
        <div className="h-4" aria-hidden />
      ) : (
        <h3 className="px-2 pt-4 pb-1 text-[11px] text-subtle-foreground dark:text-muted-foreground">{title}</h3>
      )}
      <nav aria-label={title} className="space-y-px">
        {children}
      </nav>
    </div>
  );
}
