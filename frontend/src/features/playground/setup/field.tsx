import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A titled group of settings. */
export function SetupSection({
  title,
  children,
  aside,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 border-t border-border px-5 py-5 first:border-t-0">
      <header className="flex items-center justify-between gap-3">
        <h3 className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">
          {title}
        </h3>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function Field({ label, hint, error, children, htmlFor }: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="text-[13px] text-foreground/85">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function Textarea({ className, invalid, ...props }: ComponentProps<"textarea"> & { invalid?: boolean }) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={cn(
        "w-full resize-y rounded-field border border-border bg-card px-3 py-2.5 text-[13px] leading-relaxed text-foreground",
        "placeholder:text-muted-foreground/70 transition-[border-color] duration-[120ms]",
        "hover:border-foreground/15 focus-visible:border-accent/60 focus-visible:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-50",
        invalid && "border-destructive/60 hover:border-destructive/60",
        className,
      )}
      {...props}
    />
  );
}

/** A label + description row with a trailing control, for switches. */
export function ToggleRow({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-col gap-0.5">
        <span className="text-[13px] text-foreground/85">{title}</span>
        <span className="text-xs leading-relaxed text-muted-foreground">{description}</span>
      </div>
      <div className="pt-0.5">{children}</div>
    </div>
  );
}
