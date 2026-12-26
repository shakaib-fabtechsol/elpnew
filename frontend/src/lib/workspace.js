import { useSyncExternalStore } from "react";
import { getPreference, setPreference, usePreference } from "@/lib/preferences";
import { navModules, placeOf, WORKSPACE } from "@/lib/navigation";
import { mayOpenTab } from "@/lib/sectionAccess";

/**
 * My Workspace (Global Header 4.2): the pages a person picks from across
 * SADEED, in their order, with the one it opens on. They are the original
 * pages at their own addresses - nothing is copied - and while the person
 * came to one through My Workspace, My Workspace stays the active section
 * and its tabs stay in the title area. Kept per person on the server.
 */
export const PAGES_KEY = "workspace.pages";
export const DEFAULT_KEY = "workspace.defaultTab";

/** Pages that may be put in a workspace: every section tab, plus the tools' own pages. */
export function workspaceChoices() {
  const tabs = navModules.flatMap((module) => module.tabs.filter(mayOpenTab).map((tab) => ({ name: tab.name, path: tab.path, match: tab.match, from: module.name })));
  return [
    ...tabs,
    { name: "Time Entries", path: "/time-entries", match: ["time-entries"], from: "Timekeeper" },
    { name: "Calendar", path: "/calendar", match: ["calendar"], from: "Calendar" },
    { name: "Inbox", path: "/inbox", match: ["inbox"], from: "Inbox" },
    { name: "My Dashboard", path: "/dashboard", match: ["dashboard"], from: "Dashboards" },
  ];
}

/** The person's workspace pages, in order, that they may still open. */
export function useWorkspacePages() {
  const [paths] = usePreference(PAGES_KEY, []);
  const choices = workspaceChoices();
  return (Array.isArray(paths) ? paths : []).map((path) => choices.find((one) => one.path === path)).filter(Boolean);
}

export function workspaceDefaultPath() {
  const choices = workspaceChoices();
  const paths = (getPreference(PAGES_KEY, []) || []).filter((path) => choices.some((one) => one.path === path));
  const chosen = getPreference(DEFAULT_KEY, null);
  return paths.includes(chosen) ? chosen : paths[0] || null;
}

export function resetWorkspace() {
  setPreference(PAGES_KEY, null);
  setPreference(DEFAULT_KEY, null);
}

/* Whether the person is browsing through My Workspace (this tab only). */
const MODE_KEY = "sadeed.workspace-mode";
let inWorkspace = (() => {
  try {
    return sessionStorage.getItem(MODE_KEY) === "1";
  } catch {
    return false;
  }
})();
const listeners = new Set();
export function setWorkspaceMode(on) {
  if (inWorkspace === on) return;
  inWorkspace = on;
  try {
    sessionStorage.setItem(MODE_KEY, on ? "1" : "0");
  } catch {
    // Kept in memory for this page.
  }
  listeners.forEach((listener) => listener());
}
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const isUnder = (pathname, key) => pathname === "/" + key || pathname.startsWith("/" + key + "/");

/**
 * Where an address sits for this person: inside My Workspace when they came
 * through it and the page is one of theirs, otherwise its own section.
 */
export function useCurrentPlace(pathname) {
  const mode = useSyncExternalStore(subscribe, () => inWorkspace);
  const pages = useWorkspacePages();
  const workspace = { ...WORKSPACE, tabs: pages };
  if (pathname === "/workspace" || pathname.startsWith("/workspace/")) return { module: workspace, tab: null };
  if (mode) {
    const tab = pages.find((page) => page.match.some((key) => isUnder(pathname, key)));
    if (tab) return { module: workspace, tab };
  }
  const place = placeOf(pathname);
  return place;
}
