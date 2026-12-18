import type { ReactNode } from "react";

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 py-12 text-center">
      <span aria-hidden className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-4">
        {icon}
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-sm text-foreground/90">{title}</p>
        <p className="max-w-[30ch] text-xs leading-relaxed text-muted-foreground">{children}</p>
      </div>
    </div>
  );
}
