import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import EmptyState from "@/components/shared/EmptyState";
import ProfileSection from "@/components/shared/ProfileSection";
import { Bone, LoadError } from "@/components/shared/TableStates";
import { api } from "@/lib/api/client";
import { cn } from "@/lib/utils";

const when = (iso) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const WARN = new Set([
  "sign_in_failed",
  "sign_in_restricted",
  "recovery_requested",
]);

/**
 * My Profile > Security (Part VI 21.3): the person's own sign-ins, failed
 * attempts, temporary restrictions and recovery requests - when, from which
 * network and on what device - newest first.
 */
export default function SecurityLog() {
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    api("auth/security-events")
      .then((json) => live && setRows(json.data || []))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [attempt]);

  return (
    <ProfileSection
      icon={ShieldCheck}
      title="Security"
      note="Your sign-ins and failed attempts, newest first. If something here was not you, ask the administration to reset your password."
      id="security-heading"
    >
      {!rows && !failed && <Bone className="h-24 w-full rounded-lg" />}
      {failed && (
        <LoadError
          label="security log"
          onRetry={() => {
            setRows(null);
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        />
      )}
      {rows && rows.length === 0 && <EmptyState label="security events" />}
      {rows && rows.length > 0 && (
        <ol className="divide-y divide-container-border rounded-lg border border-container-border">
          {rows.map((event) => (
            <li
              key={event.id}
              className="grid gap-1 px-4 py-3 text-sm sm:grid-cols-[220px_1fr]"
            >
              <span
                className={cn(
                  "font-semibold",
                  WARN.has(event.event) ? "text-amber-700" : "text-primary",
                )}
              >
                {event.label}
              </span>
              <span className="text-primary/80">
                {[
                  when(event.at),
                  event.device,
                  event.ip && "network " + event.ip,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                {event.detail && (
                  <span className="block text-xs text-primary/60">
                    {event.detail}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ol>
      )}
    </ProfileSection>
  );
}
