import { CircleCheck, TrendingUp } from "lucide-react";
import useShowLoading from "@/lib/useShowLoading";
import { cn } from "@/lib/utils";
import { Bone } from "./TableStates";

/**
 * SADEED's Standard Card - the approved card design, and the only one.
 *
 * Every figure card in the system is this component: a tinted icon tile, the
 * title beside it, the figure under the title, and a tinted strip at the foot
 * holding either a short note ("+1 this month") or a breakdown of the figure
 * into tiles with thin dividers between them.
 *
 * Reference images may draw cards differently; they are not to be followed.
 * Spacing, borders, colours, type and behaviour live here, so they cannot
 * drift apart from page to page.
 */

/** The colour families a card can wear: icon tile, foot strip, note text. */
const TONES = {
  blue: { tile: "bg-blue-50 text-blue-600", strip: "bg-blue-50/70", ink: "text-blue-700", dot: "bg-blue-600" },
  green: { tile: "bg-emerald-50 text-emerald-600", strip: "bg-emerald-50/70", ink: "text-emerald-700", dot: "bg-emerald-600" },
  purple: { tile: "bg-violet-50 text-violet-600", strip: "bg-violet-50/70", ink: "text-violet-700", dot: "bg-violet-600" },
  orange: { tile: "bg-orange-50 text-orange-600", strip: "bg-orange-50/70", ink: "text-orange-700", dot: "bg-orange-500" },
  amber: { tile: "bg-amber-50 text-amber-600", strip: "bg-amber-50/70", ink: "text-amber-700", dot: "bg-amber-500" },
  red: { tile: "bg-red-50 text-red-600", strip: "bg-red-50/70", ink: "text-red-700", dot: "bg-red-600" },
  slate: { tile: "bg-slate-100 text-slate-600", strip: "bg-slate-50", ink: "text-slate-700", dot: "bg-slate-400" },
};

const toneOf =(tone) => TONES[tone] || TONES.slate;

/** The dot a breakdown tile can carry before its figure. */
const DOT = { green: "bg-emerald-600", slate: "bg-slate-400", orange: "bg-orange-500", red: "bg-red-600", blue: "bg-blue-600" };

/** Ink for a breakdown tile whose figure is a warning, a fault or good news. */
const TILE_INK = {
  orange: "text-orange-600",
  amber: "text-amber-600",
  red: "text-red-600",
  green: "text-emerald-700",
  blue: "text-blue-700",
};

/**
 * SADEED's standard for statistical and summary cards, for a page that draws
 * its own card rather than a StatCard: 1px #E2E8F0 border, 10px corners,
 * white, 16px inside, no shadow. A pressable one turns #F8FAFC under the
 * pointer, and a chosen one takes a #354F6B border - the same 1px, so nothing
 * moves. Rows of them sit 12px apart (gap-3).
 */
export const STAT_CARD = "rounded-[10px] border border-container-border bg-card p-4";
export const STAT_CARD_PRESSABLE = "transition-colors hover:bg-[#F8FAFC] dark:hover:bg-muted/40";
export const STAT_CARD_CHOSEN = "border-[#354F6B]";

/**
 * One card.
 *
 *   icon     a lucide icon (or `mark`, any node, for a logo)
 *   tone     blue | green | purple | orange | amber | red | slate
 *   label    what the figure counts
 *   description  optional: one short line under the title saying what is
 *            counted ("Requests awaiting management approval")
 *   value    the figure
 *   note     { text, icon: "trend" | "dot" | "check", tone } - the foot strip's message
 *   tiles    [{ label, value, tone, onClick, active }] - the foot strip's breakdown
 *   onClick  pressing the card (a filter, usually); `active` marks it chosen.
 *            SADEED's rule: a card with a breakdown filters at both levels -
 *            the card itself (its title or figure) by the whole category,
 *            each tile by its own part. Give both `onClick`s.
 *   status   the state of the data the figure is counted from (useDataset's
 *            status): "loading" draws placeholders where the figures go,
 *            "failed" a dash - never a 0 that is not true
 */
export function StatCard({
  icon: Icon,
  mark,
  tone = "slate",
  label,
  description,
  value,
  note,
  tiles,
  onClick,
  active,
  status,
  // A shorter card: only the icon, title, count and breakdown.
  compact = false,
  className,
}) {
  const colours = toneOf(tone);
  const loading = status === "loading";
  const showLoading = useShowLoading(loading);
  const failed = status === "failed";
  const Head = onClick ? "button" : "div";
  const noteColours = toneOf(note?.tone || tone);

  return (
    <div
      className={cn(
        // SADEED's standard for statistical and summary cards: 1px #E2E8F0
        // border, 10px corners, white, 16px inside, no shadow. The space
        // between the figure and what is under it is 10% taller than it was.
        // h-full: every card in a row stands as tall as the tallest.
        "flex h-full w-full min-w-0 flex-col gap-7 rounded-[10px] border border-container-border bg-card p-4 transition-colors",
        // Pressable: #F8FAFC under the pointer. Chosen: a #354F6B border, the
        // same 1px, so nothing moves.
        onClick && "hover:bg-[#F8FAFC] dark:hover:bg-muted/40",
        active && "border-[#354F6B]",
        compact && "gap-1.5",
        compact && !note && !tiles && "justify-center",
        className
      )}
    >
      <Head
        {...(onClick
          ? { type: "button", onClick, "aria-pressed": Boolean(active) }
          : {})}
        className={cn(
          "grid items-center gap-x-3 rounded-lg text-start",
          Icon || mark ? "grid-cols-[auto_minmax(0,1fr)]" : "grid-cols-1",
          onClick && "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        )}
      >
        {(Icon || mark) && (
          <span
            className={cn(
              "row-span-2 flex shrink-0 items-center justify-center rounded-xl",
              compact ? "size-10" : "size-12",
              colours.tile
            )}
          >
            {mark || <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />}
          </span>
        )}
        {/* The whole title, on two lines where the card is narrow - never cut off. */}
        <span className="min-w-0">
          <span className={cn("line-clamp-2 block font-semibold leading-tight text-primary", compact ? "text-[13px]" : "text-[15px]")}>
            {label}
          </span>
          {description && (
            <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-muted-foreground">{description}</span>
          )}
        </span>
        {loading ? (
          <Bone className={cn("mt-1 h-[30px] w-14", !showLoading && "invisible")} />
        ) : (
          <span className={cn("numeric-value block truncate font-bold leading-none text-primary", compact ? "mt-0.5 text-2xl" : "mt-1 text-3xl")}>
            {failed ? "\u2013" : typeof value === "number" ? value.toLocaleString("en-US") : value}
          </span>
        )}
      </Head>

      {/* The foot strip is counted from the same data: a placeholder while it
          loads, and left out when it could not be loaded. */}
      {loading && (note || tiles) && <Bone className={cn("mt-auto h-9 w-full rounded-lg", !showLoading && "invisible")} />}

      {note && !loading && !failed && (
        <p
          className={cn(
            "mt-auto flex items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-medium",
            noteColours.strip,
            noteColours.ink
          )}
        >
          {note.icon === "trend" && <TrendingUp className="size-4 shrink-0" aria-hidden="true" />}
          {note.icon === "check" && <CircleCheck className="size-4 shrink-0" aria-hidden="true" />}
          {note.icon === "dot" && (
            <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", noteColours.dot)} />
          )}
          <span className="truncate">{note.text}</span>
        </p>
      )}

      {tiles && tiles.length > 0 && !loading && !failed && (
        <div
          className={cn(
            "mt-auto grid divide-x divide-container-border rounded-lg py-1.5 rtl:divide-x-reverse",
            colours.strip
          )}
          style={{ gridTemplateColumns: `repeat(${tiles.length}, minmax(0, 1fr))` }}
        >
          {tiles.map((tile) => {
            const Tile = tile.onClick ? "button" : "div";
            return (
              <Tile
                key={tile.label}
                {...(tile.onClick
                  ? { type: "button", onClick: tile.onClick, "aria-pressed": Boolean(tile.active) }
                  : {})}
                className={cn(
                  "min-w-0 px-0.5 text-center",
                  // The same 1px border at rest and when chosen, so nothing moves.
                  tile.onClick &&
                    "rounded-md border border-transparent transition-colors hover:bg-[#F8FAFC] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  tile.active && "border-[#354F6B] bg-white"
                )}
              >
                <span
                  className={cn(
                    "numeric-value flex items-center justify-center gap-1.5 text-base font-bold leading-tight",
                    TILE_INK[tile.tone] || "text-primary"
                  )}
                >
                  {/* A coloured dot before the figure, where the design keys a
                      breakdown by colour (Omani green, Non-Omani grey). */}
                  {tile.dot && (
                    <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", DOT[tile.dot] || DOT.slate)} />
                  )}
                  {tile.value}
                </span>
                <span
                  className={cn(
                    // Whole words, never cut off: tighter type rather than "Appell...".
                    "block whitespace-nowrap text-[10px] leading-tight tracking-tight",
                    TILE_INK[tile.tone] || "text-muted-foreground"
                  )}
                >
                  {tile.label}
                </span>
              </Tile>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** How many columns a row of cards takes, by how many cards it holds. */
const COLUMNS = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-3",
  4: "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4",
  5: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
  6: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6",
  // Clients' seven cards: one row on a wide screen, as its sheet draws them.
  7: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7",
};

/** A row of Standard Cards, equal widths, wrapping as the screen narrows. */
export function StatCards({ count, className, children }) {
  return (
    <div
      className={cn(
        "grid gap-3",
        COLUMNS[Math.min(count || 4, 7)] || COLUMNS[4],
        count > 7 && "xl:grid-cols-4 2xl:grid-cols-8",
        className
      )}
    >
      {children}
    </div>
  );
}
