import { useMemo, useState, useSyncExternalStore } from "react";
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
 * The filters a link carries for this list, read off the query string, or
 * null when it carries none (Part III 10.2: a figure opens its table already
 * narrowed to it).
 *
 * `link` says what the list takes: `keys` its single-choice filters, `lists`
 * the ones that hold several (type=Supplier,Service%20Provider or the key
 * repeated), `dates` the key of its date range, filled from `from` and `to`,
 * and `map` how a value is turned into the one the list filters by (a branch
 * number into its name - see branchByName; `mapDeps` is what the map reads,
 * so it is turned again when that arrives). Without it only the keys of
 * `initial` are taken: a list inside a window (a quick view over Employees)
 * names none, and must not be narrowed by a link meant for the page under it.
 */
function filtersFromLink(search, initial, link) {
  const params = new URLSearchParams(search);
  const lists = new Set([
    ...(link?.lists || []),
    ...Object.keys(initial).filter((key) => Array.isArray(initial[key])),
  ]);
  const accepted = new Set([...Object.keys(initial), ...(link?.keys || []), ...lists]);
  const filters = {};
  const used = [];
  for (const key of new Set(params.keys())) {
    if (link?.dates && (key === "from" || key === "to")) continue;
    if (!accepted.has(key)) continue;
    const given = params.getAll(key);
    const values = (lists.has(key) ? given.flatMap((one) => one.split(",")) : given)
      .map((one) => one.trim())
      .filter(Boolean);
    if (!values.length) continue;
    filters[key] = lists.has(key) || values.length > 1 ? values : values[0];
    used.push(key);
  }
  if (link?.dates) {
    const from = params.get("from") || "";
    const to = params.get("to") || "";
    if (from || to) {
      filters[link.dates] = { ...(from && { from }), ...(to && { to }) };
      used.push("from", "to");
    }
  }
  return used.length ? { filters, used } : null;
}

/** The link's values turned by `link.map` into the ones the list filters by. */
function mapped(found, map) {
  if (!found || !map) return found;
  const turn = (key, value) => (map[key] ? map[key](value) : value);
  const filters = Object.fromEntries(
    Object.entries(found.filters).map(([key, value]) => [
      key,
      Array.isArray(value) ? value.map((one) => turn(key, one)) : typeof value === "string" ? turn(key, value) : value,
    ])
  );
  return { ...found, filters };
}

/**
 * For `link.map`: a branch given by its number, as the dashboard links send
 * it, as the name a list filters its rows by; a name is kept as it is.
 */
export const branchByName = (branches) => (value) =>
  (branches || []).find((branch) => String(branch.id) === String(value))?.name || value;

/**
 * Takes the keys a link brought off the address, leaving the rest (a section,
 * a statement), so a refresh after the person changed the filters does not
 * bring the link's back. The router's own state is kept as it is.
 */
function dropFromAddress(keys) {
  const url = new URL(window.location.href);
  keys.forEach((key) => url.searchParams.delete(key));
  window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
}

/**
 * A list's filters as the person last left them (Part I 3.2): the same as
 * useState, but kept on the server for this page and list, so the list opens
 * narrowed the same way on any device. Clear all goes back to `initial`.
 *
 * Opened from a link that carries filters (Part III 10.2), the list shows
 * those instead, for this visit only: what the person keeps is not touched
 * until they change a filter themselves, and from then on the link's are
 * gone, off the address too. See filtersFromLink for `link`.
 */
export function useSavedFilters(name, initial = {}, link = undefined) {
  const [key] = useState(() => "filters:" + window.location.pathname.replace(/\/\d+(?=\/|$)/g, "/:id") + "#" + name);
  // Kept as { filters }, so a list cleared on purpose stays cleared rather
  // than going back to the page's opening filters.
  const [value, set] = usePreference(key, null);

  // The address as it was when the person last changed a filter here: its
  // link no longer applies. Another link followed to the same page does.
  const search = window.location.search;
  const [dismissed, setDismissed] = useState(null);
  const found = useMemo(
    () => (dismissed === search ? null : filtersFromLink(search, initial, link)),
    // `initial` and `link` are written inline at the call sites; the address is what changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [search, dismissed]
  );
  // Turned again when what `map` reads changes (`link.mapDeps`: the branches,
  // which may arrive after the page has opened).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const fromLink = useMemo(() => mapped(found, link?.map), [found, link?.mapDeps]);

  // An empty set comes back from the server as [], which is still "none".
  const saved = value && typeof value.filters === "object" ? value.filters : null;
  const filters = fromLink ? fromLink.filters : saved ? (Array.isArray(saved) ? {} : saved) : initial;
  return [
    filters,
    (next) => {
      const chosen = (typeof next === "function" ? next(filters) : next) || {};
      if (fromLink) {
        dropFromAddress(fromLink.used);
        setDismissed(window.location.search);
      }
      set({ filters: chosen });
    },
  ];
}
