import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Briefcase, Building2, CalendarDays, Clock, Coins, FilePen, FileText, History, ListChecks, MessageSquare, Scale, Search, Sparkles, UserRound, Users, X,
} from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { searchApi } from "@/lib/api/modules/header";
import { getPreference, setPreference } from "@/lib/preferences";
import { can } from "@/lib/access";
import { cases } from "@/pages/litigation/litigationData";
import { corporateMatters } from "@/pages/corporate/corporateData";
import { HeaderIcon } from "./HeaderPopup";
import { askSadeedAi } from "./SadeedAi";

/**
 * Global Search (Global Header & Navigation 2.2): only an icon in the
 * header; the window it opens searches the whole system as the person
 * types, sorts what it finds by kind, previews the one picked, and goes
 * straight to it. Ctrl + K opens it from any page; the arrow keys move
 * through the results and Enter opens one.
 *
 * Records come from the server, which looks only at what the person may see
 * (criterion 1); cases and legal services are searched here until they have
 * tables of their own, and only for somebody who may see them.
 */
export const CATEGORIES = [
  { key: "cases", label: "Cases", icon: Scale },
  { key: "clients", label: "Clients", icon: UserRound },
  { key: "services", label: "Legal Services", icon: FilePen },
  { key: "documents", label: "Documents", icon: FileText },
  { key: "tasks", label: "Tasks & Follow-ups", icon: ListChecks },
  { key: "calendar", label: "Calendar", icon: CalendarDays },
  { key: "communications", label: "Communications", icon: MessageSquare },
  { key: "finance", label: "Finance", icon: Coins },
  { key: "employees", label: "Employees", icon: Users },
  { key: "partners", label: "Business Partners", icon: Building2 },
];
const ICON = Object.fromEntries(CATEGORIES.map((one) => [one.key, one.icon]));
const RECENT_KEY = "search.recent";
const VIEWED_KEY = "search.viewed";

function localResults(q) {
  const needle = q.toLowerCase();
  const has = (...values) => values.some((value) => String(value || "").toLowerCase().includes(needle));
  const out = [];
  if (can("cases.view") || can("cases.edit")) {
    cases
      .filter((one) => has(one.case_no, one.client, one.court, one.case_type))
      .slice(0, 8)
      .forEach((one) =>
        out.push({
          key: "cases:" + one.id,
          category: "cases",
          title: "Case " + one.case_no,
          subtitle: one.case_type + " · " + one.status,
          href: "/litigation?search=" + encodeURIComponent(one.case_no),
          fileNo: one.case_no,
          preview: [
            { label: "Client", value: one.client },
            { label: "Case Type", value: one.case_type },
            { label: "Court", value: one.court },
            { label: "Stage", value: one.stage },
          ],
        })
      );
  }
  corporateMatters
    .filter((one) => has(one.ref_no, one.client, one.matter_type))
    .slice(0, 8)
    .forEach((one) =>
      out.push({
        key: "services:" + one.id,
        category: "services",
        title: one.ref_no,
        subtitle: "Legal Service · " + one.matter_type,
        href: "/corporate?search=" + encodeURIComponent(one.ref_no),
        preview: [
          { label: "Client", value: one.client },
          { label: "Status", value: one.status },
        ],
      })
    );
  return out;
}

/** Text that reads as a question goes to SADEED AI rather than only being matched. */
const asksSomething = (q) => /\?\s*$/.test(q) || /^(what|who|when|where|which|how|why|show|list|find|summari[sz]e)\b/i.test(q.trim());

export default function GlobalSearch() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("all");
  const [state, setState] = useState({ status: "idle", rows: [] });
  const [active, setActive] = useState(0);
  const input = useRef(null);
  const list = useRef(null);

  // Ctrl + K / Cmd + K, on every page (Global Header 2.2).
  useEffect(() => {
    const onKey = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      event.stopPropagation();
      if (open) input.current?.select();
      else setOpen(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open]);

  // Instant search, a moment after the last key.
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- nothing to search yet
      setState({ status: "idle", rows: [] });
      return undefined;
    }
    let live = true;
    setState((now) => ({ ...now, status: "loading" }));
    const timer = setTimeout(() => {
      searchApi
        .find(text)
        .then((rows) => live && setState({ status: "ready", rows: [...localResults(text), ...(rows || [])] }))
        .catch(() => live && setState({ status: "failed", rows: localResults(text) }));
    }, 220);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [q]);

  const counts = useMemo(() => {
    const out = {};
    state.rows.forEach((row) => (out[row.category] = (out[row.category] || 0) + 1));
    return out;
  }, [state.rows]);
  const shown = category === "all" ? state.rows : state.rows.filter((row) => row.category === category);
  const picked = shown[Math.min(active, shown.length - 1)] || null;
  const recent = getPreference(RECENT_KEY, []);
  const viewed = getPreference(VIEWED_KEY, []);

  const close = () => {
    setOpen(false);
    setQ("");
    setCategory("all");
    setActive(0);
  };
  const remember = () => {
    const text = q.trim();
    if (text.length >= 2) setPreference(RECENT_KEY, [text, ...recent.filter((one) => one !== text)].slice(0, 6));
  };
  const go = (row) => {
    if (!row) return;
    remember();
    setPreference(VIEWED_KEY, [{ key: row.key, title: row.title, href: row.href }, ...viewed.filter((one) => one.key !== row.key)].slice(0, 6));
    close();
    navigate(row.href);
  };
  const ask = (text) => {
    remember();
    close();
    askSadeedAi(text);
  };

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!shown.length) return;
      const next = (active + (event.key === "ArrowDown" ? 1 : -1) + shown.length) % shown.length;
      setActive(next);
      list.current?.querySelector('[data-index="' + next + '"]')?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (picked) go(picked);
      else if (q.trim()) ask(q.trim());
    }
  };

  return (
    <>
      <HeaderIcon icon={Search} label="Search" hint="Search the whole system (Ctrl + K)" onClick={() => setOpen(true)} data-tour="search" />
      <Dialog open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
        <DialogContent className="top-[72px] flex max-h-[calc(100vh-96px)] w-[min(1040px,96vw)] max-w-none translate-y-0 flex-col gap-0 overflow-hidden p-0" onKeyDown={onKeyDown}>
          <DialogTitle className="sr-only">Search SADEED</DialogTitle>
          <DialogDescription className="sr-only">Search cases, clients, documents, tasks, appointments, messages, finance, employees and business partners.</DialogDescription>
          <div className="flex items-center gap-3 border-b border-container-border px-4 py-3">
            <Search className="size-5 shrink-0 text-primary/70" aria-hidden="true" />
            <input
              ref={input}
              autoFocus
              value={q}
              onChange={(event) => {
                setQ(event.target.value);
                setActive(0);
              }}
              placeholder="Search for cases, clients, documents, or ask SADEED…"
              aria-label="Search"
              aria-controls="search-results"
              className="h-9 flex-1 bg-transparent text-base text-primary outline-none placeholder:text-primary/50"
            />
            {q && (
              <button type="button" onClick={() => setQ("")} className="rounded p-1 text-primary/60 hover:bg-menu-hover" aria-label="Clear the search">
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {state.rows.length > 0 && (
            <div className="flex flex-wrap gap-2 border-b border-container-border px-4 py-2.5" role="tablist" aria-label="Kinds of record">
              {[{ key: "all", label: "All" }, ...CATEGORIES.filter((one) => counts[one.key])].map((one) => (
                <button
                  key={one.key}
                  type="button"
                  role="tab"
                  aria-selected={category === one.key}
                  onClick={() => {
                    setCategory(one.key);
                    setActive(0);
                  }}
                  className={cn(
                    "rounded-full border px-3 py-1 text-sm font-semibold",
                    category === one.key ? "border-[#354F6B] bg-[#354F6B] text-white" : "border-container-border hover:bg-menu-hover"
                  )}
                >
                  {one.label} ({one.key === "all" ? state.rows.length : counts[one.key]})
                </button>
              ))}
            </div>
          )}

          <div className="grid min-h-0 flex-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
            <div ref={list} id="search-results" role="listbox" aria-label="Results" className="min-h-0 overflow-y-auto border-container-border py-2 md:border-e">
              {q.trim().length >= 2 && asksSomething(q) && (
                <button type="button" onClick={() => ask(q.trim())} className="mx-2 mb-1 flex w-[calc(100%-16px)] items-center gap-3 rounded-lg bg-[#EDF5FC] px-3 py-2.5 text-start text-sm">
                  <Sparkles className="size-5 shrink-0 text-[#354F6B]" aria-hidden="true" />
                  <span>
                    <span className="font-semibold">Ask SADEED AI</span>
                    <span className="block text-primary/70">{q.trim()}</span>
                  </span>
                </button>
              )}
              {q.trim().length < 2 && <p className="px-4 py-8 text-center text-sm text-primary/60">Type at least two letters to search.</p>}
              {q.trim().length >= 2 && state.status === "loading" && !state.rows.length && <p className="px-4 py-8 text-center text-sm text-primary/60">Searching…</p>}
              {state.status === "failed" && <p className="px-4 py-2 text-xs text-primary/60">Some results could not be loaded.</p>}
              {state.status === "ready" && !shown.length && <p className="px-4 py-8 text-center text-sm text-primary/60">Nothing found for &ldquo;{q.trim()}&rdquo;.</p>}
              {shown.map((row, index) => {
                const Icon = ICON[row.category] || Briefcase;
                return (
                  <div key={row.key}>
                    {index === 0 && <p className="px-4 pb-1 pt-1 text-xs font-bold uppercase tracking-wide text-primary/60">Top Result</p>}
                    {index === 1 && <p className="px-4 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-primary/60">Other Results</p>}
                    <button
                      type="button"
                      role="option"
                      aria-selected={picked?.key === row.key}
                      data-index={index}
                      onMouseEnter={() => setActive(index)}
                      onFocus={() => setActive(index)}
                      onClick={() => go(row)}
                      className={cn("mx-2 flex w-[calc(100%-16px)] items-center gap-3 rounded-lg px-3 py-2 text-start", picked?.key === row.key ? "bg-[#DCEAF7]" : "hover:bg-menu-hover")}
                    >
                      <Icon className="size-5 shrink-0 text-[#354F6B]" aria-hidden="true" />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold">{row.title}</span>
                        <span className="block truncate text-xs text-primary/65">{row.subtitle}</span>
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="hidden min-h-0 overflow-y-auto p-5 md:block">
              {picked ? (
                <Preview row={picked} onOpen={() => go(picked)} onAsk={ask} />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-primary/60">
                  <Search className="size-8 text-primary/30" aria-hidden="true" />
                  Pick a result to preview it here.
                </div>
              )}
            </div>
          </div>

          {(recent.length > 0 || viewed.length > 0) && (
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-container-border px-4 py-3 text-sm">
              {recent.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <History className="size-4" aria-hidden="true" /> Recent Searches:
                  </span>
                  {recent.map((one) => (
                    <button key={one} type="button" onClick={() => setQ(one)} className="rounded-full border border-container-border px-3 py-0.5 hover:bg-menu-hover">
                      {one}
                    </button>
                  ))}
                </div>
              )}
              {viewed.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <Clock className="size-4" aria-hidden="true" /> Recently Viewed:
                  </span>
                  {viewed.map((one) => (
                    <button
                      key={one.key}
                      type="button"
                      onClick={() => {
                        close();
                        navigate(one.href);
                      }}
                      className="max-w-48 truncate rounded-full border border-container-border px-3 py-0.5 hover:bg-menu-hover"
                    >
                      {one.title}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Preview({ row, onOpen, onAsk }) {
  const Icon = ICON[row.category] || Briefcase;
  const kind = CATEGORIES.find((one) => one.key === row.category)?.label;
  const prompts = row.category === "cases"
    ? ["What is the next action on " + row.fileNo + "?", "Summarise the latest update on " + row.fileNo + ".", "Draft a follow-up letter for " + row.fileNo + "."]
    : ["Summarise " + row.title + ".", "What needs my attention on " + row.title + "?"];
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-[#354F6B] text-white">
          <Icon className="size-6" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h3 className="text-lg font-bold">{row.title}</h3>
          <p className="text-sm text-primary/65">{kind}</p>
        </div>
      </div>
      {row.preview?.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-container-border p-4">
          {row.preview.map((one) => (
            <div key={one.label} className="min-w-0">
              <dt className="text-xs text-primary/60">{one.label}</dt>
              <dd className="truncate text-sm font-semibold">{one.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <button type="button" onClick={onOpen} className="w-full rounded-md bg-[#354F6B] py-2 text-sm font-semibold text-white hover:bg-[#354F6B]/90">
        Open {kind ? kind.replace(/s$/, "").toLowerCase() : "record"}
      </button>
      <div className="rounded-lg bg-[#EDF5FC] p-3">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="size-4" aria-hidden="true" /> Ask SADEED AI about this
        </p>
        <div className="flex flex-wrap gap-2">
          {prompts.map((prompt) => (
            <button key={prompt} type="button" onClick={() => onAsk(prompt)} className="rounded-md border border-container-border bg-white px-2.5 py-1.5 text-start text-xs hover:bg-menu-hover">
              {prompt}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
