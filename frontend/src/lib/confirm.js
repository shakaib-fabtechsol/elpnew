/**
 * The one confirmation SADEED asks before something cannot be taken back
 * (Part I 10): shown by <ConfirmDialog /> over the page. Kept outside React,
 * as notify() is, so any handler can ask and wait for the answer:
 *
 *   if (!(await confirmAction({ title: "Delete this document?", message: "...", confirmLabel: "Delete" }))) return;
 *
 * Resolves true on the confirming button, false on Cancel, Esc or a click outside.
 */

const listeners = new Set();

export function subscribeConfirm(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function confirmAction({ title, message = "", confirmLabel = "Confirm", destructive = true } = {}) {
  // Nothing mounted to ask (a test, or before sign-in): the action goes ahead as before.
  if (!listeners.size) return Promise.resolve(true);
  return new Promise((resolve) => {
    listeners.forEach((listener) => listener({ title, message, confirmLabel, destructive, resolve }));
  });
}
