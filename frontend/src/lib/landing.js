import { usePreference } from "@/lib/preferences";

/**
 * Each person's landing page (Global Header 4.2 and 9.10): Today, or My
 * Workspace - one only, kept on the server with their preferences, and
 * separate from the tab My Workspace opens on.
 */
export const LANDING_KEY = "landingPage";
export const LANDINGS = [
  { key: "today", label: "Today", path: "/today" },
  { key: "workspace", label: "My Workspace", path: "/workspace" },
];

export function useLandingPage() {
  const [landing] = usePreference(LANDING_KEY, "today");
  return (LANDINGS.find((one) => one.key === landing) || LANDINGS[0]).path;
}
