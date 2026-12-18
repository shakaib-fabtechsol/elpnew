import { AlertTriangle, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Possible duplicates (Part II 7), drawn one way on Add Client, Add Employee
 * and Add Business Partner: an amber notice listing the records already on
 * file like the one being added - why each matched, and a link opening it in
 * a new tab so the form is not lost.
 *
 * A match the server marks `blocking` is one saving will refuse (a Civil ID,
 * work email, CR or VAT number already taken): it says so. Any other match
 * is a warning; `children` is where the form puts its "Save anyway" step.
 */
export default function DuplicateNotice({ matches, title = "Possible duplicate", note, className, children }) {
  if (!matches?.length) return null;
  const blocking = matches.some((one) => one.blocking);
  return (
    <div role="alert" className={cn("space-y-2 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900", className)}>
      <p className="flex items-center gap-2 font-bold">
        <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
        {title}
      </p>
      <p>
        {note ||
          (blocking
            ? "A record on file already holds an identifier that must be unique. Change it before saving."
            : "Records already on file look like this one. Check them before saving.")}
      </p>
      <ul className="space-y-1.5">
        {matches.map((one) => (
          <li key={one.kind + one.id + one.name} className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <a
              href={one.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#0B3B82] underline-offset-2 hover:text-[#0756B7] hover:underline"
            >
              {one.number ? one.number + " - " : ""}
              {one.name}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
            {one.nameAr && one.nameAr !== one.name && (
              <span dir="rtl" className="text-amber-900/80">
                {one.nameAr}
              </span>
            )}
            <span className="text-xs text-amber-900/80">
              {[one.status, (one.reasons || []).join(", ")].filter(Boolean).join(" · ")}
            </span>
            {one.blocking && <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold text-red-700">Must be unique</span>}
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}
