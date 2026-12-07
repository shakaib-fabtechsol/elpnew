import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, LayoutGrid, Lightbulb, Search, UserRound, Contact } from "lucide-react";
import {
  Dialog,
  DialogCloseSquare,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import useDataset from "@/lib/api/useDataset";
import { clientsApi } from "@/lib/api/modules/clients";
import { employeeRecords } from "@/pages/employees/employeeData";
import { CATEGORIES, FEATURED, PAGES, pageAt, toneClass } from "./launcherCatalogue";

/**
 * The Global Launcher (the client's design of 2026-12-05): one window from
 * which any part of SADEED is searched for and opened - the header's search
 * icon opens it, and so does Ctrl + K on a page that has no list search of its
 * own (where it has one, Ctrl + K stays that box's shortcut). The header's
 * modules remain the main way round; this is the faster one.
 */

const RECENT_KEY = "sadeed.launcher.recent";
const RECENT_COUNT = 4;

const readRecent = () => {
  try {
    const keys = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(keys) ? keys : [];
  } catch {
    return [];
  }
};
const writeRecent = (keys) => {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(keys));
  } catch {
    // No storage (private window): Recent simply is not kept.
  }
};

// The clients, as last fetched: shown at once the next time the window opens.
let clientCache = [];

/** Every word typed is somewhere in the text. */
const matches = (words, text) => {
  const said = text.toLowerCase();
  return words.every((word) => said.includes(word));
};

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** A module tile: the icon in its tinted square, the title, one line, a chevron. */
function Tile({ item, active, onOpen, onHover, compact = false }) {
  const Icon = item.icon;
  return (
    <button
      type="button"
      data-launcher-tile=""
      data-active={active ? "" : undefined}
      onClick={() => onOpen(item)}
      onMouseMove={onHover}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl border bg-card text-start transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        compact ? "p-3" : "px-3.5 py-3",
        active ? "border-primary bg-[#EDF5FC]" : "border-[#E2E8F0] hover:bg-[#EDF5FC]"
      )}
    >
      <span className={cn("flex size-11 shrink-0 items-center justify-center rounded-lg", toneClass(item.tone))}>
        <Icon className="size-[22px]" strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px]/[20px] font-semibold text-primary">{item.title}</span>
        <span className="mt-0.5 block truncate text-[13px]/[18px] text-muted-foreground">{item.description}</span>
      </span>
      {!compact && (
        <ChevronRight className="size-4 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
      )}
    </button>
  );
}

export default function GlobalLauncher({ open, onOpenChange }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [showAll, setShowAll] = useState(false);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState(readRecent);
  const [clients, setClients] = useState(clientCache);
  const grid = useRef(null);
  const input = useRef(null);

  // Re-read when the employees are loaded afresh.
  const employees = useDataset(["employees"]);

  // Recent: each module page opened, the latest first.
  useEffect(() => {
    const page = pageAt(pathname);
    if (!page) return;
    setRecent((now) => {
      const next = [page.key, ...now.filter((key) => key !== page.key)].slice(0, RECENT_COUNT);
      writeRecent(next);
      return next;
    });
  }, [pathname]);

  // Ctrl + K / Cmd + K: the open page's list search where it has one (that
  // box listens for it itself); the launcher everywhere else. Caught before
  // the page's own listeners, so with the launcher open it stays in here.
  useEffect(() => {
    const onKey = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "k") return;
      if (open) {
        event.preventDefault();
        event.stopPropagation();
        input.current?.focus();
        input.current?.select();
        return;
      }
      if (document.querySelector("[data-list-search]")) return;
      event.preventDefault();
      onOpenChange(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onOpenChange]);

  // The clients are not kept in a store: fetched each time the window opens.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    clientsApi
      .list()
      .then((rows) => {
        clientCache = Array.isArray(rows) ? rows : [];
        if (!cancelled) setClients(clientCache);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open]);

  const changeOpen = (next) => {
    if (!next) {
      setQuery("");
      setCategory("All");
      setShowAll(false);
      setActive(0);
    }
    onOpenChange(next);
  };

  // What the grid shows: the main modules, every page of a category, or -
  // once something is typed - the pages and records that match it.
  const items = useMemo(() => {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const fits = (item) => category === "All" || item.category === category;
    if (!words.length) {
      if (category === "All") {
        // Every page: the main modules first, then the rest.
        return showAll ? [...FEATURED, ...PAGES.filter((item) => !item.featured)] : FEATURED;
      }
      return PAGES.filter(fits);
    }
    const pages = PAGES.filter(
      (item) => fits(item) && matches(words, [item.title, item.description, item.keywords, item.category].join(" "))
    );
    const people = employeeRecords
      .filter((row) =>
        matches(words, [row.name, row.employeeName, row.arabicName, row.empNo, row.position, row.department].filter(Boolean).join(" "))
      )
      .map((row) => ({
        key: "employee-" + row.id,
        title: row.name || row.employeeName,
        description: ["Employee", row.empNo, row.position].filter(Boolean).join(" · "),
        icon: UserRound,
        tone: "blue",
        category: "Human Resources",
        path: "/employees/" + row.id,
      }));
    const firms = clients
      .filter((row) =>
        matches(words, [row.name, row.nameAr, row.arabicName, row.referenceNo, row.clientNo].filter(Boolean).join(" "))
      )
      .map((row) => ({
        key: "client-" + row.id,
        title: row.name,
        description: ["Client", row.referenceNo || row.clientNo, row.type].filter(Boolean).join(" · "),
        icon: Contact,
        tone: "purple",
        category: "Clients",
        path: "/clients/" + row.id,
      }));
    return [...pages, ...[...people, ...firms].filter(fits).slice(0, 30)];
    // employees.version: re-run when the employee records are loaded afresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, category, showAll, clients, employees.version]);

  const recentItems = recent.map((key) => PAGES.find((item) => item.key === key)).filter(Boolean);
  const current = Math.min(active, Math.max(items.length - 1, 0));

  // The highlighted tile kept in sight.
  useEffect(() => {
    grid.current?.querySelector("[data-active]")?.scrollIntoView({ block: "nearest" });
  }, [current, items]);

  const openItem = (item) => {
    changeOpen(false);
    navigate(item.path, item.state ? { state: item.state } : undefined);
  };

  // Tiles in a row, as the grid is laid out at this width.
  const columns = () => {
    const tiles = grid.current ? [...grid.current.children] : [];
    if (!tiles.length) return 1;
    const top = tiles[0].offsetTop;
    return tiles.filter((tile) => tile.offsetTop === top).length || 1;
  };

  const onKeyDown = (event) => {
    if (!items.length) return;
    const rtl = document.documentElement.dir === "rtl";
    const inText = event.target === input.current && query;
    let step = 0;
    if (event.key === "ArrowDown") step = columns();
    else if (event.key === "ArrowUp") step = -columns();
    else if (event.key === "ArrowRight" && !inText) step = rtl ? -1 : 1;
    else if (event.key === "ArrowLeft" && !inText) step = rtl ? 1 : -1;
    else if (event.key === "Enter" && (event.target === input.current || event.target === event.currentTarget)) {
      event.preventDefault();
      openItem(items[current]);
      return;
    }
    if (!step) return;
    event.preventDefault();
    setActive(Math.min(Math.max(current + step, 0), items.length - 1));
  };

  const pick = (name) => {
    setCategory(name);
    setShowAll(false);
    setActive(0);
    // Back to the box, so typing and the arrow keys go on from there.
    input.current?.focus();
  };

  const searching = query.trim() !== "";

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        hideClose
        onKeyDown={onKeyDown}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          input.current?.focus();
        }}
        className="flex max-h-[92vh] max-w-[920px] flex-col gap-0 rounded-2xl border-[#E2E8F0] bg-card p-0"
      >
        {/* The way out, with its key under it; the shortcut on the other side. */}
        <div className="flex items-start justify-between px-6 pt-5">
          <div className="flex flex-col items-center gap-1">
            <DialogCloseSquare tone="light" />
            <span className="text-[11px]/[1] font-medium text-muted-foreground">ESC</span>
          </div>
          <div className="flex items-center gap-3 text-[14px] text-muted-foreground">
            Global Search
            <kbd className="flex items-center rounded-lg border border-[#E2E8F0] bg-card font-sans text-[14px] font-medium text-primary">
              <span className="px-3 py-1.5">{isMac ? "⌘" : "Ctrl"}</span>
              <span className="border-s border-[#E2E8F0] px-3 py-1.5">K</span>
            </kbd>
          </div>
        </div>

        <div className="-mt-6 px-6 text-center">
          <DialogTitle className="text-[24px]/[32px] font-bold text-primary">Search, navigate, or take action</DialogTitle>
          <DialogDescription className="mt-1 text-[16px]/[24px] text-muted-foreground">
            Quick access to all parts of SADEED
          </DialogDescription>
        </div>

        <div className="px-6 pt-5">
          <div className="relative">
            <Search className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-primary" strokeWidth={1.75} aria-hidden="true" />
            <input
              ref={input}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActive(0);
              }}
              placeholder="Search for a module, case, client, document, employee, or action..."
              aria-label="Search SADEED"
              className="h-[54px] w-full rounded-xl border border-primary/50 bg-card pe-4 ps-12 text-[15px] text-primary placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2">
          {/* Recent: the module pages last opened. */}
          {!searching && recentItems.length > 0 && (
            <section className="pt-5">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-[15px] font-semibold text-primary">Recent</h3>
                <button
                  type="button"
                  onClick={() => {
                    setRecent([]);
                    writeRecent([]);
                  }}
                  className="text-[14px] font-semibold text-primary hover:underline"
                >
                  Clear
                </button>
              </div>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {recentItems.map((item) => (
                  <Tile
                    key={item.key}
                    compact
                    item={{ ...item, description: item.category === item.title ? item.description : item.category }}
                    onOpen={openItem}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Category chips. */}
          <div className="flex flex-wrap gap-2.5 pt-5" role="group" aria-label="Category">
            {CATEGORIES.map((name) => (
              <button
                key={name}
                type="button"
                aria-pressed={category === name}
                onClick={() => pick(name)}
                className={cn(
                  "h-9 rounded-lg border px-4 text-[14px] font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  category === name
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-primary hover:bg-[#EDF5FC]"
                )}
              >
                {name}
              </button>
            ))}
          </div>

          {/* The modules, or what matches the search. */}
          {items.length ? (
            <div ref={grid} className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-2 md:grid-cols-3">
              {items.map((item, index) => (
                <Tile
                  key={item.key}
                  item={item}
                  active={index === current}
                  onOpen={openItem}
                  onHover={() => index !== current && setActive(index)}
                />
              ))}
            </div>
          ) : (
            <p className="py-10 text-center text-[14px] text-muted-foreground">
              Nothing found for &ldquo;{query.trim()}&rdquo;
            </p>
          )}
        </div>

        {/* The tip, and every page. */}
        <div className="px-6 pb-6 pt-3">
          <div className="flex items-center justify-between gap-4 rounded-xl bg-[#F1F5F9] px-4 py-3">
            <p className="flex items-center gap-2.5 text-[14px] text-muted-foreground">
              <Lightbulb className="size-[18px] shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
              <span>
                Tip: Use arrow keys to navigate and press <span className="font-semibold text-primary">Enter</span> to open
              </span>
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setCategory("All");
                setShowAll(true);
                setActive(0);
                input.current?.focus();
              }}
              className="flex shrink-0 items-center gap-2 text-[14px] font-semibold text-primary hover:underline"
            >
              View all modules
              <LayoutGrid className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
