import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Dialog = DialogPrimitive.Root;

const DialogTrigger = DialogPrimitive.Trigger;

const DialogPortal = DialogPrimitive.Portal;

const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/** What a window's own head needs to know of the window it heads. */
const DialogFrame = React.createContext({ flush: false, hideClose: false });

const DialogContent = React.forwardRef(
  ({ className, children, hideClose = false, ...props }, ref) => {
    const said = String(className || "");
    // A window drawn without padding has its head edge to edge already.
    const flush = /(^|\s)p-0(\s|$)/.test(said);
    const gap = Number(said.match(/(?:^|\s)gap-(\d+)/)?.[1] ?? 4);
    const frame = React.useMemo(() => ({ flush, hideClose }), [flush, hideClose]);
    return (
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          ref={ref}
          className={cn(
            "dialog-content fixed left-[50%] top-[50%] z-50 grid max-h-[94vh] w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 overflow-y-auto border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-start-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-start-1/2 data-[state=open]:slide-in-from-top-[48%] sm:rounded-lg",
            className
          )}
          {...props}
        >
          {/* The way out, held in the corner however far the window is
              scrolled. It takes no room of its own - the gap after it is
              given back. A dialog that must be answered has none. */}
          {!hideClose && (
            <div
              className="dialog-corner-close pointer-events-none sticky top-4 z-30 flex h-0 justify-end"
              style={{ marginBottom: -gap * 4, paddingInlineEnd: flush ? 16 : 0 }}
            >
              <DialogPrimitive.Close className="pointer-events-auto flex size-8 shrink-0 -translate-y-2 items-center justify-center rounded-md bg-background/80 text-primary transition-colors hover:bg-menu-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X className="size-5" aria-hidden="true" />
                <span className="sr-only">Close</span>
              </DialogPrimitive.Close>
            </div>
          )}
          <DialogFrame.Provider value={frame}>{children}</DialogFrame.Provider>
        </DialogPrimitive.Content>
      </DialogPortal>
    );
  }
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
        className
      )}
      {...props}
    >
      <div className="min-w-0 flex-1 space-y-1">{children}</div>
      {!hideClose && (
        <DialogPrimitive.Close className="shrink-0 rounded-md p-1 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <X className="size-5" aria-hidden="true" />
          <span className="sr-only">Close</span>
        </DialogPrimitive.Close>
      )}
    </div>
  );
};
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:gap-2",
      className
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
      className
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
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
};
