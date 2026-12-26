import { useSyncExternalStore } from "react";

/**
 * Where a page's own create button goes (Global Header 6): at the far end of
 * its table's toolbar - "+ Register Case" opposite Search, Filters, Columns,
 * Rows per Page and Excel. The page's main table offers the spot; the page
 * header puts its button there, and keeps it on its own row only where the
 * page has no table.
 */
let slots = [];
const listeners = new Set();
const emit = () => listeners.forEach((listener) => listener());

export function offerActionSlot(element) {
  if (!element || element.closest('[role="dialog"]')) return () => {};
  slots = [...slots, element];
  emit();
  return () => {
    slots = slots.filter((one) => one !== element);
    emit();
  };
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The first table toolbar on the page, in reading order. */
export function useActionSlot() {
  return useSyncExternalStore(subscribe, () => {
    if (!slots.length) return null;
    return [...slots].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))[0];
  });
}
