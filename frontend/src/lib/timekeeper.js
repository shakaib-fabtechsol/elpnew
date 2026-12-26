import { useEffect, useState, useSyncExternalStore } from "react";
import { timersApi } from "@/lib/api/modules/header";
import { notify } from "@/lib/api/notice";

/**
 * The Timekeeper's state on this screen (Global Header 2.3).
 *
 * The timers themselves live on the server - that is what stops two devices
 * or windows running two at once, and what brings a session back after the
 * browser closed. This only mirrors them: loaded on sign-in, again every
 * half minute, whenever the window comes back into view, and at once when
 * another window of SADEED changes one (BroadcastChannel). Between loads the
 * running timer is counted on from the server's figure, so the header ticks
 * every second without asking.
 */
const EMPTY = { timers: [], currentId: null, todaySeconds: 0, today: [], longRunningSeconds: 4 * 3600, loadedAt: 0, ready: false };
let state = EMPTY;
const listeners = new Set();
const channel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("sadeed-timekeeper") : null;

const emit = () => listeners.forEach((listener) => listener());

function take(data) {
  if (!data) return;
  state = { ...EMPTY, ...data, loadedAt: Date.now(), ready: true };
  emit();
}

let loading = null;
export function refreshTimers() {
  loading ??= timersApi
    .state()
    .then(take)
    .catch(() => {
      // Offline for a moment: the header keeps counting from what it had.
    })
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Runs an action on the server, then shows - and tells the other windows - the new state. */
async function act(promise, fallback) {
  try {
    const data = await promise;
    take(data);
    channel?.postMessage("changed");
    return data;
  } catch (error) {
    notify(error?.message || fallback, "error");
    refreshTimers();
    throw error;
  }
}

export const timekeeper = {
  start: (fileNo, description) => act(timersApi.start(fileNo, description), "The timer could not be started."),
  pause: (id) => act(timersApi.pause(id), "The timer could not be paused."),
  resume: (id) => act(timersApi.resume(id), "The timer could not be resumed."),
  toggle: (id) => act(timersApi.toggle(id), "The timer could not be paused or resumed."),
  save: (id, details) => act(timersApi.save(id, details), "The time entry could not be saved."),
  discard: (id) => act(timersApi.discard(id), "The timer could not be discarded."),
};

let started = false;
function startSync() {
  if (started) return;
  started = true;
  refreshTimers();
  setInterval(() => document.visibilityState === "visible" && refreshTimers(), 30 * 1000);
  window.addEventListener("focus", refreshTimers);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && refreshTimers());
  channel?.addEventListener("message", refreshTimers);
  window.addEventListener("sadeed:signed-out", () => {
    state = EMPTY;
    started = false;
    emit();
  });
}

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Seconds a timer has run, counted on from when the state was loaded. */
export function secondsOf(timer, now = Date.now()) {
  if (!timer) return 0;
  const extra = timer.status === "running" ? Math.max(0, Math.floor((now - state.loadedAt) / 1000)) : 0;
  return (timer.seconds || 0) + extra;
}

/** The Timekeeper's state, kept in sync; `tick` re-renders every second while a timer runs. */
export function useTimekeeper({ tick = true } = {}) {
  const snapshot = useSyncExternalStore(subscribe, () => state);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    startSync();
  }, []);
  const running = snapshot.timers.find((timer) => timer.status === "running") || null;
  useEffect(() => {
    if (!tick || !running) return undefined;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [tick, running]);
  const current = snapshot.timers.find((timer) => timer.id === snapshot.currentId) || null;
  return { ...snapshot, running, current, now };
}

/** The running timer, for a warning before signing out (2.3 F). */
export const runningTimer = () => state.timers.find((timer) => timer.status === "running") || null;
