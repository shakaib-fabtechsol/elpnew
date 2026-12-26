import { getPreference } from "@/lib/preferences";

/**
 * Which notifications a person may turn off (Global Header 2.8): the
 * non-critical ones only. Legal alerts - papers and deadlines running out,
 * conflict reviews - and security alerts are mandatory and are always shown;
 * no setting reaches them (acceptance criterion 19).
 */
export const OPTIONAL_CATEGORIES = [
  { key: "payroll", label: "Payroll updates", note: "Payroll sent for approval, approved, returned or paid; salaries deposited." },
  { key: "tasks", label: "Tasks assigned to me", note: "A task or follow-up someone else gave you." },
  { key: "timer", label: "Timekeeper reminders", note: "A timer left running for an unusually long time." },
  { key: "requests", label: "Request decisions", note: "Decisions on requests you raised, such as a conflict check you asked for." },
];

export const MANDATORY_NOTE = "Legal alerts, document and deadline expiries, conflict reviews and security alerts are always shown and cannot be turned off.";

export const MUTED_KEY = "notifications.muted";

/** The category of a notice from the server, or null when it is mandatory. */
export function categoryOf(kind = "") {
  if (kind.startsWith("payroll") || kind.startsWith("salary")) return "payroll";
  if (kind === "task-assigned") return "tasks";
  if (kind.startsWith("timer")) return "timer";
  if (kind === "client-conflict-decided") return "requests";
  return null;
}

/** Whether this person chose not to be shown a notice of this kind. */
export function isMuted(kind, muted = getPreference(MUTED_KEY, [])) {
  const category = categoryOf(kind);
  return Boolean(category && Array.isArray(muted) && muted.includes(category));
}
