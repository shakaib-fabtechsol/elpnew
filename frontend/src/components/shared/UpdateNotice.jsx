import { useEffect, useRef, useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { subscribeUpdate, updateNeededNow, updateWaiting, watchForUpdates } from "@/lib/appUpdate";
import { hasUnsavedChanges, subscribeUnsaved } from "@/lib/unsavedChanges";

/**
 * A newer SADEED is out (Part VI 20.2). It is applied at a safe moment - the
 * next page change, or at once if part of the app is missing - and never
 * while a form holds unsaved entries: then a slim bar says so, and its
 * Reload waits until the work is saved or closed.
 *
 * Mounted once, in the main layout.
 */
export default function UpdateNotice() {
  const waiting = useSyncExternalStore(subscribeUpdate, updateWaiting);
  const urgent = useSyncExternalStore(subscribeUpdate, updateNeededNow);
  const unsaved = useSyncExternalStore(subscribeUnsaved, hasUnsavedChanges);
  const { pathname } = useLocation();
  const shownPath = useRef(pathname);

  useEffect(() => {
    watchForUpdates();
  }, []);

  // A page change with nothing unsaved is the moment to take the update -
  // or straight away, if the page asked for could not be loaded.
  useEffect(() => {
    const moved = shownPath.current !== pathname;
    shownPath.current = pathname;
    if (waiting && !unsaved && (moved || urgent)) window.location.reload();
  }, [pathname, waiting, unsaved, urgent]);

  if (!waiting) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-4 z-[100] mx-auto flex w-fit max-w-[calc(100%-2rem)] flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-white px-4 py-2.5 text-sm text-primary shadow-lg"
    >
      <RefreshCw className="size-4 text-blue-600" aria-hidden="true" />
      <span>
        A new version of SADEED is available.
        {unsaved ? " Save or close the form you are working on, then reload." : ""}
      </span>
      <Button type="button" size="sm" disabled={unsaved} onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  );
}
