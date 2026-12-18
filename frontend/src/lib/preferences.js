import { useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api/client";

/**
 * What a person keeps for themselves - a table's columns, order, filters and
 * rows per page, a sidebar folded or open - kept on the server under their
 * account, so it follows them to any device (SADEED Design System, Part I
 * 3.2 and 5.2).
 *
 * They arrive with the profile at sign-in, so every screen reads them at
 * once, without waiting. A change shows at once too and is sent to the
 * server a moment later; a few changes in a row are sent as one.
 */
let kept = {};
const listeners = new Set();
const timers = new Map();

const notify = () => listeners.forEach((listener) => listener());

/** Filled by sign-in (lib/api/session.js) with what the server keeps. */
export function loadPreferences(values) {
  kept = values && typeof values === "object" && !Array.isArray(values) ? { ...values } : {};
  notify();
}

export const getPreference = (key, fallback = undefined) => (key in kept ? kept[key] : fallback);

/** Keeps a value (null or {} forgets it) - on screen now, on the server shortly. */
export function setPreference(key, value) {
  const empty = value == null || (typeof value === "object" && !Array.isArray(value) && !Object.keys(value).length);
  if (empty) delete kept[key];
  else kept = { ...kept, [key]: value };
  notify();

  clearTimeout(timers.get(key));
  timers.set(
    key,
    setTimeout(() => {
      timers.delete(key);
      api("preferences", { method: "PUT", body: { key, value: empty ? null : value } }).catch(() => {
        // Not saved this time (offline, signed out): it still holds on this
        // page, and the next change sends it again.
      });
    }, 600)
  );
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * A preference as React state: [value, set]. `legacyKey` reads what this
 * browser kept before preferences moved to the server, once, and moves it up.
 */
export function usePreference(key, fallback, legacyKey) {
  const value = useSyncExternalStore(subscribe, () => kept[key]);
  if (value === undefined && legacyKey) {
    const old = readLegacy(legacyKey);
    if (old !== undefined) {
      queueMicrotask(() => setPreference(key, old));
      return [old, (next) => setPreference(key, next)];
    }
  }
  return [value === undefined ? fallback : value, (next) => setPreference(key, next)];
}

const moved = new Set();
function readLegacy(legacyKey) {
  if (moved.has(legacyKey)) return undefined;
  moved.add(legacyKey);
  try {
    const raw = localStorage.getItem(legacyKey);
    if (raw == null) return undefined;
    localStorage.removeItem(legacyKey);
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/**
 * A list's filters as the person last left them (Part I 3.2): the same as
 * useState, but kept on the server for this page and list, so the list opens
 * narrowed the same way on any device. Clear all goes back to `initial`.
 */
export function useSavedFilters(name, initial = {}) {
  const [key] = useState(() => "filters:" + window.location.pathname.replace(/\/\d+(?=\/|$)/g, "/:id") + "#" + name);
  // Kept as { filters }, so a list cleared on purpose stays cleared rather
  // than going back to the page's opening filters.
  const [value, set] = usePreference(key, null);
  // An empty set comes back from the server as [], which is still "none".
  const saved = value && typeof value.filters === "object" ? value.filters : null;
  const filters = saved ? (Array.isArray(saved) ? {} : saved) : initial;
  return [filters, (next) => set({ filters: (typeof next === "function" ? next(filters) : next) || {} })];
}
