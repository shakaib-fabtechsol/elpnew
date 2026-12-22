import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useUnsavedChanges } from "@/lib/unsavedChanges";

/**
 * A window that holds something typed or chosen and not saved asks before it
 * closes (Part I 6.1, 6.3): Esc, a click outside or its X bring up "Discard
 * unsaved changes?", and refreshing or leaving the page asks too. A search box
 * does not count, nor anything inside [data-no-guard]. WorkflowModal keeps its
 * own question, so it turns this off (guard={false}).
 */
const DialogGuard = React.createContext({ ask: null });
const NOT_AN_ENTRY =
  'input[type="search"], [role="searchbox"], [data-no-guard], [data-no-guard] *';
const CHOICE =
  '[role="option"], [role="menuitemradio"], [role="gridcell"] button, [role="radio"], [role="checkbox"], [role="switch"]';

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className,
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/**
 * The way out of a window: the X inside a square outline, as every SADEED
 * window in the client's sheets draws it - 36px square, cornered at 6px, a
 * 1px edge. White on a navy head; navy on a white window.
 * `closeSquareClass` is for a close that is not a Radix close (a panel's).
 */
const closeSquareClass = (tone = "navy") =>
  cn(
    "inline-flex size-9 shrink-0 items-center justify-center rounded-md border transition-colors focus:outline-none focus-visible:ring-2",
    tone === "navy"
      ? "border-white/60 text-white hover:bg-white/10 focus-visible:ring-white"
      : "border-primary/40 bg-card text-primary hover:bg-menu-hover focus-visible:ring-ring",
  );

const DialogCloseSquare = React.forwardRef(
  ({ tone = "navy", className, label = "Close", onClick, ...props }, ref) => {
    const { ask } = React.useContext(DialogGuard);
    return (
      <DialogPrimitive.Close
        ref={ref}
        className={cn(closeSquareClass(tone), className)}
        onClick={(event) => {
          onClick?.(event);
          // Something not saved: ask first (preventing the default keeps it open).
          if (!event.defaultPrevented && ask) {
            event.preventDefault();
            ask();
          }
        }}
        {...props}
      >
        <X className="size-[18px]" aria-hidden="true" />
        <span className="sr-only">{label}</span>
      </DialogPrimitive.Close>
    );
  },
);
DialogCloseSquare.displayName = "DialogCloseSquare";

/** What a window's own head needs to know of the window it heads. */
const DialogFrame = React.createContext({ flush: false, hideClose: false });

const DialogContent = React.forwardRef(
  (
    {
      className,
      children,
      hideClose = false,
      guard = true,
      onEscapeKeyDown,
      onInteractOutside,
      onInput,
      onChange,
      onPointerUpCapture,
      onDropCapture,
      ...props
    },
    ref,
  ) => {
    const [touched, setTouched] = React.useState(false);
    const [asking, setAsking] = React.useState(false);
    const closer = React.useRef(null);
    const unsaved = guard && touched;
    const touch = (event) => {
      if (!guard || touched) return;
      if (event?.target?.closest?.(NOT_AN_ENTRY)) return;
      setTouched(true);
    };
    const discard = () => {
      setAsking(false);
      setTouched(false);
      closer.current?.click();
    };
    // Refresh, Back and links ask too; leaving clears what was entered.
    useUnsavedChanges(unsaved, () => setTouched(false));
    const guarded = React.useMemo(
      () => ({ ask: unsaved ? () => setAsking(true) : null }),
      [unsaved],
    );
    const holdIfUnsaved = (handler) => (event) => {
      handler?.(event);
      if (!event.defaultPrevented && unsaved) {
        event.preventDefault();
        setAsking(true);
      }
    };

    const said = String(className || "");
    // A window drawn without padding has its head edge to edge already.
    const flush = /(^|\s)p-0(\s|$)/.test(said);
    const gap = Number(said.match(/(?:^|\s)gap-(\d+)/)?.[1] ?? 4);
    const frame = React.useMemo(
      () => ({ flush, hideClose }),
      [flush, hideClose],
    );
    return (
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            "dialog-content fixed left-[50%] top-[50%] z-50 grid max-h-[94vh] w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-start-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-start-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
            className,
          )}
          onEscapeKeyDown={holdIfUnsaved(onEscapeKeyDown)}
          onInteractOutside={holdIfUnsaved(onInteractOutside)}
          onInput={(event) => {
            onInput?.(event);
            touch(event);
          }}
          onChange={(event) => {
            onChange?.(event);
            touch(event);
          }}
          onPointerUpCapture={(event) => {
            onPointerUpCapture?.(event);
            if (event.target.closest?.(CHOICE)) touch(event);
          }}
          onDropCapture={(event) => {
            onDropCapture?.(event);
            touch(event);
          }}
          {...props}
        >
          <DialogPrimitive.Close
            ref={closer}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
          />
          {/* The way out, held in the corner however far the window is
              scrolled. It takes no room of its own - the gap after it is
              given back. A dialog that must be answered has none. */}
          <DialogGuard.Provider value={guarded}>
            {!hideClose && (
              <div
                className="dialog-corner-close pointer-events-none sticky top-4 z-30 flex h-0 justify-end"
                style={{
                  marginBottom: -gap * 4,
                  paddingInlineEnd: flush ? 16 : 0,
                }}
              >
                <DialogCloseSquare
                  tone="light"
                  className="pointer-events-auto -translate-y-2"
                />
              </div>
            )}
            <DialogFrame.Provider value={frame}>
              {children}
            </DialogFrame.Provider>
          </DialogGuard.Provider>
          {/* The question, a window of its own over this one. */}
          <DialogPrimitive.Root
            open={asking}
            onOpenChange={(next) => !next && setAsking(false)}
          >
            <DialogPrimitive.Portal>
              <DialogPrimitive.Overlay className="fixed inset-0 z-[60] bg-black/40" />
              <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-[60] w-[min(28rem,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg bg-background text-start shadow-lg focus:outline-none">
                <div className="dialog-header px-6 py-4">
                  <DialogPrimitive.Title className="text-lg font-semibold">
                    Discard unsaved changes?
                  </DialogPrimitive.Title>
                </div>
                <div className="space-y-5 px-6 py-5">
                  <DialogPrimitive.Description className="text-sm text-primary/80">
                    You have entered information that has not been saved. If you
                    close now, it will be lost.
                  </DialogPrimitive.Description>
                  <div className="flex justify-end gap-3">
                    <Button
                      type="button"
                      variant="cancel"
                      onClick={() => setAsking(false)}
                      autoFocus
                    >
                      Keep Editing
                    </Button>
                    <Button
                      type="button"
                      variant="destructive"
                      onClick={discard}
                    >
                      Discard &amp; Close
                    </Button>
                  </div>
                </div>
              </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
          </DialogPrimitive.Root>
        </DialogPrimitive.Content>
      </DialogPortal>
    );
  },
);
DialogContent.displayName = DialogPrimitive.Content.displayName;

/**
 * The head of a window, SADEED's standard one (Add Request's): a navy bar with
 * the title and the close, held at the top while the window scrolls.
 * `children` are the title and, under it, the description.
 */
const DialogHeader = ({ className, children, ...props }) => {
  const { flush, hideClose } = React.useContext(DialogFrame);
  return (
    <div
      className={cn(
        "dialog-header sticky z-20 flex items-center gap-4 px-6 py-4 text-start",
        flush ? "top-0" : "-top-6 -mx-6 -mt-6",
        className,
      )}
      {...props}
    >
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
      {!hideClose && <DialogCloseSquare />}
    </div>
  );
};
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:gap-2",
      className,
    )}
    {...props}
  />
);
DialogFooter.displayName = "DialogFooter";

const DialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn(
      "text-lg font-semibold leading-none tracking-tight",
      className,
    )}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogCloseSquare,
  closeSquareClass,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
