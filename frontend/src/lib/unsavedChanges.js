import { useEffect, useRef } from "react";

/**
 * Unsaved entries, guarded everywhere they can be lost (SADEED Design System,
 * Part I 6.3): closing the window that holds them, refreshing the browser,
 * the browser's Back, or a link to another page. A form says it holds
 * something not saved with useUnsavedChanges; <UnsavedChangesGuard /> (in
 * the main layout) does the asking.
 *
 * Nothing is saved behind anybody's back: the way to keep the entries is the
 * form's own Save Draft, on purpose.
 */
const guards = new Set();
const listeners = new Set();
let question = null; // { proceed, stay }

const emit = () => listeners.forEach((listener) => listener());

export const hasUnsavedChanges = () => guards.size > 0;

export function subscribeUnsaved(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const pendingQuestion = () => question;

/**
 * Says this form holds entries not saved, for as long as `dirty` is true.
 * `onDiscard` is called when the person chooses to leave without them: it
 * should clear the entries completely (Part I 6.1).
 */
export function useUnsavedChanges(dirty, onDiscard) {
  const discard = useRef(onDiscard);
  useEffect(() => {
    discard.current = onDiscard;
  });
  useEffect(() => {
    if (!dirty) return undefined;
    const guard = { discard: () => discard.current?.() };
    guards.add(guard);
    emit();
    return () => {
      guards.delete(guard);
      emit();
    };
  }, [dirty]);
}

/** Asks before leaving; `proceed` runs if the person discards, `stay` if not. */
export function askBeforeLeaving(proceed, stay) {
  question = { proceed, stay };
  emit();
}

/** The person's answer: leave (every unsaved form cleared first) or stay. */
export function answerLeaving(leave) {
  const asked = question;
  question = null;
  if (leave) {
    [...guards].forEach((guard) => guard.discard());
    guards.clear();
    asked?.proceed?.();
  } else {
    asked?.stay?.();
  }
  emit();
}
