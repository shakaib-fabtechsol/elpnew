import { Children, useLayoutEffect, useRef, useState } from "react";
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

/**
 * The colour families a card can wear (client, 19 Dec 2026: modern, minimal,
 * enterprise). A card is white with a very soft gradient of its colour in the
 * top-right corner, a thin border in a pale shade of that colour and a subtle
 * shadow (the .stat-card surface in index.css, fed the colour through
 * --card-tint). The icon sits on a light rounded tile in the same colour, the
 * figures stay dark navy. Lawyers is soft blue, no longer purple.
 */
const TONES = {
  blue: { tint: "59 130 246", tile: "bg-blue-50 text-blue-600", strip: "bg-blue-50/70", ink: "text-blue-700", dot: "bg-blue-600" },
  sky: { tint: "14 165 233", tile: "bg-sky-50 text-sky-600", strip: "bg-sky-50/70", ink: "text-sky-700", dot: "bg-sky-600" },
  green: { tint: "16 185 129", tile: "bg-emerald-50 text-emerald-600", strip: "bg-emerald-50/70", ink: "text-emerald-700", dot: "bg-emerald-600" },
  // Kept for older callers; drawn as soft blue (no purple cards, 19 Dec 2026).
  purple: { tint: "59 130 246", tile: "bg-blue-50 text-blue-600", strip: "bg-blue-50/70", ink: "text-blue-700", dot: "bg-blue-600" },
  orange: { tint: "249 115 22", tile: "bg-orange-50 text-orange-600", strip: "bg-orange-50/70", ink: "text-orange-700", dot: "bg-orange-500" },
  amber: { tint: "245 158 11", tile: "bg-amber-50 text-amber-600", strip: "bg-amber-50/70", ink: "text-amber-700", dot: "bg-amber-500" },
  red: { tint: "239 68 68", tile: "bg-red-50 text-red-600", strip: "bg-red-50/70", ink: "text-red-700", dot: "bg-red-600" },
  slate: { tint: "53 79 107", tile: "bg-[#EEF3F8] text-[#354F6B]", strip: "bg-slate-50", ink: "text-slate-700", dot: "bg-slate-400" },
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
 * SADEED's summary card surface, for a page that draws its own card rather
 * than a StatCard: white, a soft gradient in the corner, a thin pale border,
 * 10px corners, 16px inside, a subtle shadow that lifts slightly under the
 * pointer (180ms). A chosen one takes a #354F6B border - the same 1px, so
 * nothing moves. Give a colour with the style `--card-tint` ("r g b").
 */
export const STAT_CARD = "stat-card h-full p-4";
export const STAT_CARD_PRESSABLE = "cursor-pointer";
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
  // Accepted from older callers and ignored: SADEED has one card size, so
  // titles, figures and heights match on every page (client, 19 Dec 2026).
  // eslint-disable-next-line no-unused-vars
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
      style={{ "--card-tint": colours.tint }}
      className={cn(
        // The summary card surface (.stat-card, index.css): white, a soft
        // gradient of the card's colour in the corner, thin pale border,
        // subtle shadow lifting on hover. h-full: every card in a row stands
        // as tall as the tallest.
        "stat-card flex h-full w-full min-w-0 flex-col gap-7 p-4",
        // Chosen: a #354F6B border, the same 1px, so nothing moves.
        active && "border-[#354F6B]",
        // One height for every card: a card with no foot strip still stands
        // as tall as one with it.
        "min-h-[156px]",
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
              "size-12",
              colours.tile
            )}
          >
            {mark || <Icon className="size-6" strokeWidth={1.75} aria-hidden="true" />}
          </span>
        )}
        {/* The whole title, on two lines where the card is narrow - never cut off. */}
        <span className="min-w-0">
          <span className={cn("line-clamp-2 block font-semibold leading-tight text-primary", "text-[15px]")}>
            {label}
          </span>
          {description && (
            <span className="mt-0.5 line-clamp-2 block text-xs leading-snug text-muted-foreground">{description}</span>
          )}
        </span>
        {loading ? (
          <Bone className={cn("mt-1 h-[30px] w-14", !showLoading && "invisible")} />
        ) : (
          <span className={cn("numeric-value block truncate font-bold leading-none text-primary", "mt-1 text-3xl")}>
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
            // The breakdown sits on the white card itself, thin dividers between.
            "mt-auto grid divide-x divide-container-border rounded-lg py-1 rtl:divide-x-reverse"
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
                    "rounded-md border border-transparent transition-colors duration-150 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  tile.active && "border-[#354F6B] bg-slate-50"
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

/**
 * The one row every set of summary cards stands in (SADEED, 15-16 Dec 2026):
 * the cards share the full width of the page equally, however many there
 * are, with no empty space on the right. Where they do not all fit side by
 * side (no card narrower than 220px) they wrap into balanced rows - five
 * cards as three and two, six as three and three - each row still filling
 * the width. Every card in the set is equally tall.
 */
const MIN_CARD = 220;
const GAP = 12;

export function StatCards({ className, children }) {
  const ref = useRef(null);
  const count = Children.toArray(children).length;
  const [fitted, setPerRow] = useState(count);
  // A card that has just come or gone is counted before the row is measured again.
  const perRow = Math.max(1, Math.min(fitted, count));

  useLayoutEffect(() => {
    const row = ref.current;
    if (!row) return undefined;
    const fit = () => {
      const fits = Math.max(1, Math.floor((row.clientWidth + GAP) / (MIN_CARD + GAP)));
      const rows = Math.ceil(count / Math.min(count, fits));
      setPerRow(Math.max(1, Math.ceil(count / rows)));
    };
    fit();
    const watch = new ResizeObserver(fit);
    watch.observe(row);
    return () => watch.disconnect();
  }, [count]);

  // Rows of equal height on a grid wide enough that both a full row and the
  // shorter last row divide it evenly: five cards as three and two stand on
  // six columns, the first three spanning two each, the last two three each.
  const rows = Math.ceil(count / perRow);
  const lastRow = count - (rows - 1) * perRow;
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const columns = (perRow * lastRow) / gcd(perRow, lastRow);
  let index = 0;

  return (
    <div
      ref={ref}
      data-stat-cards=""
      className={cn("grid auto-rows-fr gap-3", className)}
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
    >
      {Children.map(children, (child) => {
        if (!child) return child;
        const inLastRow = index++ >= (rows - 1) * perRow;
        const span = columns / (inLastRow ? lastRow : perRow);
        return (
          <div className="flex min-w-0 [&>*]:grow" style={{ gridColumn: `span ${span} / span ${span}` }}>
            {child}
          </div>
        );
      })}
    </div>
  );
}
