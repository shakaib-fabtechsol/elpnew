import { useEffect, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import {
  answerLeaving,
  askBeforeLeaving,
  hasUnsavedChanges,
  pendingQuestion,
  subscribeUnsaved,
} from "@/lib/unsavedChanges";
import UnsavedChangesDialog from "./UnsavedChangesDialog";

/**
 * Asks before unsaved entries are lost by leaving the page (Part I 6.3):
 *
 *   refreshing or closing the tab   the browser's own warning (it allows no other)
 *   the browser's Back              SADEED's question; Keep Editing stays put
 *   a link to another page          SADEED's question; Discard & Leave follows it
 *
 * Mounted once, in the main layout. Forms say they hold unsaved entries with
 * useUnsavedChanges.
 */
export default function UnsavedChangesGuard() {
  const navigate = useNavigate();
  const question = useSyncExternalStore(subscribeUnsaved, pendingQuestion);
  const guarding = useSyncExternalStore(subscribeUnsaved, hasUnsavedChanges);

  useEffect(() => {
    if (!guarding) return undefined;

    const warn = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };

    // A link inside SADEED: asked first, followed only if discarded.
    const onClick = (event) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target.closest?.("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname + url.search === window.location.pathname + window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      askBeforeLeaving(() => navigate(url.pathname + url.search + url.hash));
    };

    // The browser's Back: one extra step is kept in the history while
    // something is unsaved, so Back lands on it and can be asked about.
    const mark = () => window.history.pushState({ ...window.history.state, unsavedGuard: true }, "");
    if (!window.history.state?.unsavedGuard) mark();
    const onPop = () => {
      if (!hasUnsavedChanges()) return;
      askBeforeLeaving(
        () => window.history.back(),
        () => mark()
      );
    };

    window.addEventListener("beforeunload", warn);
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
    };
  }, [guarding, navigate]);

  return (
    <UnsavedChangesDialog
      open={Boolean(question)}
      leaving
      onKeep={() => answerLeaving(false)}
      onDiscard={() => answerLeaving(true)}
    />
  );
}
