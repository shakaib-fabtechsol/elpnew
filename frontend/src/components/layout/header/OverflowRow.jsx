import { forwardRef, useLayoutEffect, useRef, useState } from "react";
import { MoreHorizontal } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * The header's one overflow mechanism (Global Header 7 and 9.14): a row
 * shows as many of its items as fit, in their order, and the rest move into
 * a More menu at its end - nothing is dropped and no row is added, however
 * narrow the screen. Both header rows use it, so no page solves this alone.
 *
 * Each item is { key, node, ghost?, more: { label, icon, onSelect } }: `node`
 * is what the row shows, `more` how the item reads in the More menu, and
 * `ghost` a still copy of the node's size to measure it by, for a node that
 * should not be mounted twice (a popup that loads its own data).
 * Items are measured once off-screen, then fitted whenever the row resizes.
 */
export default function OverflowRow({ items, className, moreClassName, moreLabel = "More", itemsClassName, shareParent = false, ...props }) {
  const row = useRef(null);
  const measure = useRef(null);
  const [shown, setShown] = useState(items.length);

  useLayoutEffect(() => {
    const box = row.current;
    const ruler = measure.current;
    if (!box || !ruler) return undefined;
    const fit = () => {
      const widths = [...ruler.children].map((child) => child.getBoundingClientRect().width);
      const moreWidth = widths.pop() || 44;
      const gap = parseFloat(getComputedStyle(ruler).columnGap) || 0;
      // Sharing a row with other controls: the room is what they leave.
      const parent = box.parentElement;
      const room = shareParent && parent
        ? parent.clientWidth -
          [...parent.children].filter((child) => child !== box).reduce((sum, child) => sum + child.getBoundingClientRect().width, 0) -
          (parseFloat(getComputedStyle(parent).columnGap) || 0) * (parent.children.length - 1) -
          (parseFloat(getComputedStyle(parent).paddingInlineStart) || 0) - (parseFloat(getComputedStyle(parent).paddingInlineEnd) || 0)
        : box.clientWidth;
      const total = widths.reduce((sum, width) => sum + width + gap, 0);
      if (total <= room + 1) return setShown(widths.length);
      let used = moreWidth;
      let count = 0;
      for (const width of widths) {
        if (used + width + gap > room) break;
        used += width + gap;
        count += 1;
      }
      setShown(count);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    observer.observe(ruler);
    if (shareParent && box.parentElement) [box.parentElement, ...box.parentElement.children].forEach((element) => element !== box && observer.observe(element));
    return () => observer.disconnect();
  }, [items.length, shareParent]);

  const visible = items.slice(0, shown);
  const hidden = items.slice(shown);

  return (
    <div ref={row} className={cn("relative flex min-w-0 items-center", className)} {...props}>
      {/* The ruler: every item, plus the More button, laid out but unseen. */}
      <div ref={measure} aria-hidden="true" className={cn("pointer-events-none invisible absolute start-0 top-0 flex items-center whitespace-nowrap", itemsClassName)} inert="">
        {items.map((item) => (
          <div key={item.key} className="shrink-0">
            {item.ghost || item.node}
          </div>
        ))}
        <div className="shrink-0">
          <MoreButton className={moreClassName} label={moreLabel} />
        </div>
      </div>

      <div className={cn("flex min-w-0 items-center", itemsClassName)}>
        {visible.map((item) => (
          <div key={item.key} className="shrink-0">
            {item.node}
          </div>
        ))}
        {hidden.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <MoreButton className={moreClassName} label={moreLabel} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="z-[70] w-60 p-1.5">
              {hidden.map((item) => {
                const Icon = item.more.icon;
                return (
                  <DropdownMenuItem key={item.key} onSelect={item.more.onSelect} className={cn("h-10 cursor-pointer gap-2.5 rounded-md px-2.5 text-[15px] font-semibold text-primary", item.more.active && "bg-[#DCEAF7]")}>
                    {Icon && <Icon strokeWidth={1.75} className="size-[18px] shrink-0" aria-hidden="true" />}
                    {item.more.label}
                  </DropdownMenuItem>
                );
              })}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}

const MoreButton = forwardRef(function MoreButton({ className, label, ...props }, ref) {
  return (
    <button ref={ref} type="button" title={label + " – the tools that do not fit here"} className={cn("flex h-10 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2", className)} {...props}>
      <MoreHorizontal className="size-5" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
});
