import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import { paperImageUrl } from "@/lib/api/modules/documents";
import { documentsFor } from "./employeeData";

/**
 * An employee's photo, wherever the employee is shown: the latest paper filed
 * as their Employee Photo, and their initials where there is none.
 *
 * The copy is not public, so it is fetched with the signed-in user's token
 * (paperImageUrl) - once per paper, however many places show it, and kept
 * for the session.
 */

const fetched = new Map();

/** The employee's latest Employee Photo on file, or null. */
export const photoPaperOf = (employeeId, papers = documentsFor(employeeId)) =>
  [...(papers || [])]
    .filter((doc) => doc.type === "Employee Photo" && (doc.fileUrl || doc.downloadPath))
    .sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)) || b.id - a.id)[0] || null;

/** The address an <img> can show for that paper, "" until it is had. */
/**
 * Whether a picture on file is of a person (a profile or employee photo), not a
 * logo: a person's photo fills its circle, a logo is shown whole inside it.
 */
export const isPersonPhoto = (paper) => /photo/i.test(paper?.type || "");

export function usePaperPhoto(paper) {
  const key = paper ? paper.id + ":" + (paper.fileUrl || paper.downloadPath) : "";
  const [url, setUrl] = useState(() => (key && typeof fetched.get(key) === "string" ? fetched.get(key) : ""));
  useEffect(() => {
    if (!key) {
      setUrl("");
      return undefined;
    }
    let live = true;
    const known = fetched.get(key);
    if (typeof known === "string") {
      setUrl(known);
      return undefined;
    }
    const pending = known || paperImageUrl(paper);
    fetched.set(key, pending);
    pending.then((made) => {
      fetched.set(key, made);
      if (live) setUrl(made);
    });
    return () => {
      live = false;
    };
    // The paper's id and copy are what decide it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return url;
}

/** "Mohammed Al Yahyaei" -> "MY": the mark where a photo would be. */
export const initialsOf = (name) =>
  String(name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .filter((_, index, all) => index === 0 || index === all.length - 1)
    .join("")
    .toUpperCase();

/**
 * A round photo of the employee, or their initials.
 *
 *   employee  the record (its id and name)
 *   papers    their papers, where the caller already holds them
 *   photo     an address to show instead (a photo just chosen, not yet filed)
 */
export default function EmployeeAvatar({ employee, papers, photo, className, fallback }) {
  const paper = photo ? null : photoPaperOf(employee?.id, papers);
  const url = usePaperPhoto(paper);
  const shown = photo || url;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 font-semibold text-primary",
        className
      )}
    >
      {shown ? (
        <img src={shown} alt="" className="size-full object-cover" />
      ) : (
        fallback || initialsOf(employee?.name)
      )}
    </span>
  );
}
