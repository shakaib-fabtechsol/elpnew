import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

/**
 * The one question SADEED asks before unsaved entries are lost - closing a
 * window, or leaving the page (Part I 6.1, 6.3). Keep Editing is the safe
 * answer, so it is the one focused first.
 */
export default function UnsavedChangesDialog({ open, onKeep, onDiscard, leaving = false, canSaveDraft = false }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onKeep()}>
      <DialogContent className="max-w-md p-0" hideClose guard={false}>
        <DialogHeader>
          <DialogTitle>Discard unsaved changes?</DialogTitle>
          <DialogDescription className="sr-only">Unsaved information will be lost.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 px-6 pb-6">
          <p className="text-sm text-primary/80">
            You have entered information that has not been saved. If you {leaving ? "leave this page" : "close now"}, it
            will be lost.{canSaveDraft ? " Use Save Draft to keep it." : ""}
          </p>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="cancel" onClick={onKeep} autoFocus>
              Keep Editing
            </Button>
            <Button type="button" variant="destructive" onClick={onDiscard}>
              {leaving ? "Discard & Leave" : "Discard & Close"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
