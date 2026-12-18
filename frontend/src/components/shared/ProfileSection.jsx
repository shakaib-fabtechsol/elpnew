import { cn } from "@/lib/utils";

/**
 * One section of a profile page (Employee, Client, Business Partner, Firm):
 * a white panel headed by the section's icon and title, with one line under
 * it saying what the section holds, and an action (Save, Add) at the end of
 * the heading where it has one. Every profile section opens the same way,
 * so moving from one to the next never changes how a page begins.
 */
export default function ProfileSection({ icon: Icon, title, note, action, id, className, children }) {
  const headingId = id || (typeof title === "string" ? title.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-heading" : undefined);
  return (
    <section aria-labelledby={headingId} className={cn("space-y-4 rounded-[10px] border border-container-border bg-white p-4 sm:p-6", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id={headingId} className="flex items-center gap-2 text-xl font-bold text-primary">
            {Icon && <Icon className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />}
            {title}
          </h2>
          {note && <p className="text-[15px] text-muted-foreground">{note}</p>}
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
      </header>
      {children}
    </section>
  );
}
