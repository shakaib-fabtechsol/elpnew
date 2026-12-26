import { useEffect, useMemo } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { ArrowDown, ArrowUp, Plus, RotateCcw, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { usePreference } from "@/lib/preferences";
import { LANDING_KEY } from "@/lib/landing";
import { DEFAULT_KEY, PAGES_KEY, resetWorkspace, setWorkspaceMode, workspaceChoices, workspaceDefaultPath } from "@/lib/workspace";
import { confirmAction } from "@/lib/confirm";

/**
 * My Workspace (Global Header & Navigation 4.2): the person picks the pages
 * they use from across SADEED, puts them in their order and chooses the one
 * it opens on. These become My Workspace's tabs, and open the original pages
 * - nothing is copied. Whether SADEED opens on My Workspace or on Today is a
 * separate choice, the landing page. All kept per person, on the server.
 */
export default function MyWorkspace() {
  const [params] = useSearchParams();
  const [paths, setPaths] = usePreference(PAGES_KEY, []);
  const [defaultTab, setDefaultTab] = usePreference(DEFAULT_KEY, null);
  const [landing, setLanding] = usePreference(LANDING_KEY, "today");
  const choices = useMemo(() => workspaceChoices(), []);
  const chosen = (Array.isArray(paths) ? paths : []).filter((path) => choices.some((one) => one.path === path));
  const first = workspaceDefaultPath();
  // However it was reached - the main navigation, the landing page - the
  // pages opened from here sit under My Workspace.
  useEffect(() => setWorkspaceMode(true), []);

  // Opening My Workspace goes to its default tab, unless the person came to customise it.
  if (!params.get("customise") && first) return <Navigate to={first} replace />;

  const byPath = (path) => choices.find((one) => one.path === path);
  const save = (next) => setPaths(next.length ? next : null);
  const move = (index, step) => {
    const next = [...chosen];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    save(next);
  };
  const groups = choices.reduce((out, one) => ({ ...out, [one.from]: [...(out[one.from] || []), one] }), {});

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="rounded-[10px] border border-container-border bg-white">
        <h2 className="border-b border-container-border px-4 py-3 text-base font-bold text-primary">Your pages ({chosen.length})</h2>
        {!chosen.length ? (
          <p className="px-4 py-8 text-center text-sm text-primary/60">Add the pages you use most from the list. They become My Workspace&apos;s tabs.</p>
        ) : (
          <ol className="divide-y divide-container-border">
            {chosen.map((path, index) => {
              const page = byPath(path);
              const isDefault = (defaultTab && chosen.includes(defaultTab) ? defaultTab : chosen[0]) === path;
              return (
                <li key={path} className="flex items-center gap-2 px-4 py-2.5">
                  <span className="w-6 text-sm font-semibold text-primary/50">{index + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-primary">{page.name}</span>
                    <span className="text-xs text-primary/60">{page.from}</span>
                  </span>
                  <button type="button" onClick={() => setDefaultTab(path)} title={isDefault ? "Opens first" : "Open My Workspace on this page"} className={cn("rounded p-1.5 hover:bg-menu-hover", isDefault ? "text-[#354F6B]" : "text-primary/40")} aria-pressed={isDefault} aria-label={"Default tab: " + page.name}>
                    <Star className={cn("size-4", isDefault && "fill-current")} aria-hidden="true" />
                  </button>
                  <button type="button" disabled={index === 0} onClick={() => move(index, -1)} className="rounded p-1.5 hover:bg-menu-hover disabled:opacity-30" aria-label={"Move " + page.name + " up"}>
                    <ArrowUp className="size-4" aria-hidden="true" />
                  </button>
                  <button type="button" disabled={index === chosen.length - 1} onClick={() => move(index, 1)} className="rounded p-1.5 hover:bg-menu-hover disabled:opacity-30" aria-label={"Move " + page.name + " down"}>
                    <ArrowDown className="size-4" aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => save(chosen.filter((one) => one !== path))} className="rounded p-1.5 text-primary/60 hover:bg-menu-hover" aria-label={"Remove " + page.name}>
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        <div className="space-y-3 border-t border-container-border px-4 py-3">
          <label className="flex items-center justify-between gap-3 text-sm font-semibold text-primary">
            Open SADEED on My Workspace when I sign in
            <Switch checked={landing === "workspace"} onCheckedChange={(on) => setLanding(on ? "workspace" : "today")} />
          </label>
          <p className="text-xs text-primary/60">Otherwise SADEED opens on Today. The star marks the tab My Workspace itself opens on.</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={async () => {
              if (await confirmAction({ title: "Reset My Workspace?", message: "Your pages, their order and the default tab are cleared.", confirmLabel: "Reset" })) {
                resetWorkspace();
                if (landing === "workspace") setLanding("today");
              }
            }}
          >
            <RotateCcw className="size-4" aria-hidden="true" /> Reset My Workspace
          </Button>
        </div>
      </section>

      <section className="rounded-[10px] border border-container-border bg-white">
        <h2 className="border-b border-container-border px-4 py-3 text-base font-bold text-primary">Pages you can add</h2>
        <div className="divide-y divide-container-border">
          {Object.entries(groups).map(([from, pages]) => (
            <div key={from} className="px-4 py-3">
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-primary/60">{from}</p>
              <div className="flex flex-wrap gap-2">
                {pages.map((page) => {
                  const added = chosen.includes(page.path);
                  return (
                    <button key={page.path} type="button" disabled={added} onClick={() => save([...chosen, page.path])} className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm", added ? "border-[#354F6B] bg-[#DCEAF7] text-[#354F6B]" : "border-container-border hover:bg-menu-hover")}>
                      {!added && <Plus className="size-3.5" aria-hidden="true" />}
                      {page.name}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
