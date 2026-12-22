/**
 * Application updates without Ctrl + F5 (Part VI 20.2).
 *
 * Every build carries its own version (__APP_VERSION__, set in
 * vite.config.js) and writes it to /version.json. An open page asks for that
 * file now and then, and whenever it comes back into view; when the server's
 * version is newer, an update is waiting. The assets themselves are named by
 * their content, so a reload always gets the new ones.
 *
 * Nothing reloads under anybody's work: UpdateNotice applies the update at
 * the next page change, or when asked, and only while no form holds unsaved
 * entries (lib/unsavedChanges.js).
 *
 * A part of the app that no longer exists on the server (an old build's
 * page, after a deploy) also means an update is waiting.
 */
export const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "dev";

/** How often an open page checks for a newer version. */
const CHECK_EVERY_MS = 5 * 60 * 1000;

let waiting = false;
let missingPart = false;
const listeners = new Set();
const emit = () => listeners.forEach((listener) => listener());

export const updateWaiting = () => waiting;
/** Whether the update was found because part of the app failed to load. */
export const updateNeededNow = () => missingPart;

export function subscribeUpdate(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function found({ now = false } = {}) {
  if (waiting && (!now || missingPart)) return;
  waiting = true;
  missingPart = missingPart || now;
  emit();
}

export async function checkForUpdate() {
  if (waiting || APP_VERSION === "dev") return;
  try {
    const response = await fetch("/version.json?t=" + Date.now(), { cache: "no-store" });
    if (!response.ok) return;
    const { version } = await response.json();
    if (version && version !== APP_VERSION) found();
  } catch {
    // Offline or the server is busy: ask again next time.
  }
}

let started = false;

/** Starts checking; called once, by UpdateNotice. */
export function watchForUpdates() {
  if (started) return;
  started = true;
  checkForUpdate();
  setInterval(checkForUpdate, CHECK_EVERY_MS);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && checkForUpdate());
  window.addEventListener("focus", checkForUpdate);
  // Vite's signal that a page of the app could not be fetched - after a
  // deploy, the old build's files are gone.
  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    found({ now: true });
  });
}
