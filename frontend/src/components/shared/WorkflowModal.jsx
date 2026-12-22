import { createContext, useContext, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useUnsavedChanges } from "@/lib/unsavedChanges";
import { cn } from "@/lib/utils";
import UnsavedChangesDialog from "./UnsavedChangesDialog";

/**
 * SADEED's Large Workflow Modal - the one window every long form opens in
 * (SADEED Design System, Part I 6.1 - 6.5):
 *
 *   - a fixed size: the navy head at the top, the footer at the foot, and
 *     the form between them the one part that scrolls;
 *   - not closed by a stray click outside it;
 *   - closing it with something entered and not saved asks first
 *     ("Discard unsaved changes?"), and so do refreshing the browser, its
 *     Back and a link to another page;
 *   - Discard & Close clears everything entered: the form is drawn only
 *     while the window is open, so it starts empty the next time, and
 *     `onDiscard` clears whatever the page itself held for it;
 *   - closing it leaves the page behind exactly as it was (search, filters,
 *     page and scroll), because the page is never left.
 *
 * Props:
 *   open, onClose      shown or not; onClose closes it without asking
 *                      (after a save, say)
 *   title, description the head
 *   icon               a lucide icon for the head
 *   dirty              whether something is entered and not saved; left out,
 *                      the window notices typing and choices by itself
 *   onDiscard          clears what the page held for the form
 *   canSaveDraft       the form has Save Draft (the question then says so)
 *   footer             the fixed foot: Cancel | Save Draft | Submit ...
 *   size               "large" (default, Add Employee's), "wide" (as tall as
 *                      its contents, Add Request's) or "medium"
 *   contentProps       passed to the window itself (focus handling)
 *
 * Inside it, a Cancel button closes through the same question with
 * useWorkflowModal().requestClose.
 */
const WorkflowModalContext = createContext(null);

export const useWorkflowModal = () => useContext(WorkflowModalContext);

/**
 * Cancel inside a workflow window: closes through the window's question when
 * something is unsaved. Outside one (a form drawn on a page), `onClick`.
 */
export function WorkflowCancel({ onClick, children = "Cancel", ...props }) {
  const modal = useWorkflowModal();
  return (
    <Button type="button" variant="cancel" {...props} onClick={modal ? modal.requestClose : onClick}>
      {children}
    </Button>
  );
}

const SIZES = {
  // Add Employee's: the full height, whatever the step holds.
  large: "h-[94vh] max-h-[94vh] w-[min(1500px,96vw)]",
  // As wide, as tall as what it holds (Add Request's).
  wide: "max-h-[94vh] w-[min(1500px,96vw)]",
  medium: "max-h-[94vh] w-[min(1100px,96vw)]",
};

export default function WorkflowModal({
  open,
  onClose,
  title,
  description,
  icon: Icon,
  dirty,
  onDiscard,
  canSaveDraft = false,
  footer,
  size = "large",
  className,
  bodyClassName,
  contentProps,
  children,
}) {
  // Typing or choosing in the form, noticed here when the page does not say.
  const [touched, setTouched] = useState(false);
  const [asking, setAsking] = useState(false);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTouched(false);
      setAsking(false);
    }
  }

  const unsaved = Boolean(open && (dirty ?? touched));

  // Clears what was entered; closing is the caller's.
  const clear = () => {
    setAsking(false);
    setTouched(false);
    onDiscard?.();
  };
  const discard = () => {
    clear();
    onClose();
  };
  // Refresh, Back and links ask too. Leaving the page clears the form and
  // lets the page go - the window goes with it, so it is not closed here
  // (closing may itself move to another page).
  useUnsavedChanges(unsaved, clear);

  const requestClose = () => (unsaved ? setAsking(true) : onClose());
  const touch = () => {
    if (dirty === undefined && !touched) setTouched(true);
  };
  const context = { requestClose, markSaved: () => setTouched(false) };

  return (
    <WorkflowModalContext.Provider value={context}>
      <Dialog open={open} onOpenChange={(next) => !next && requestClose()}>
        <DialogContent
          guard={false}
          {...contentProps}
          onInteractOutside={(event) => event.preventDefault()}
          onInput={touch}
          onChange={touch}
          // A choice that is not an input event: from a list (Radix Select,
          // a date), a radio, checkbox or switch, or a pressed choice button.
          onPointerUpCapture={(event) => {
            if (
              event.target.closest?.(
                '[role="option"], [role="menuitemradio"], [role="gridcell"] button, [role="radio"], [role="checkbox"], [role="switch"], [aria-pressed]'
              )
            )
              touch();
          }}
          // A file dropped on an upload area.
          onDropCapture={touch}
          className={cn(
            "flex max-w-none flex-col gap-0 overflow-hidden bg-background p-0",
            SIZES[size] || SIZES.large,
            className
          )}
        >
          <DialogHeader className="shrink-0">
            <DialogTitle className="flex items-center gap-2.5 text-lg font-bold">
              {Icon && <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />}
              {title}
            </DialogTitle>
            {description ? (
              <DialogDescription>{description}</DialogDescription>
            ) : (
              <DialogDescription className="sr-only">{title}</DialogDescription>
            )}
          </DialogHeader>
          {/* Drawn only while open: Discard & Close leaves nothing behind. */}
          <div className={cn("min-h-0 flex-1 overflow-y-auto p-6", bodyClassName)}>{open && children}</div>
          {footer && (
            <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 border-t border-container-border bg-card px-6 py-4">
              {footer}
            </div>
          )}
        </DialogContent>
      </Dialog>
      <UnsavedChangesDialog
        open={asking}
        canSaveDraft={canSaveDraft}
        onKeep={() => setAsking(false)}
        onDiscard={discard}
      />
    </WorkflowModalContext.Provider>
  );
}
