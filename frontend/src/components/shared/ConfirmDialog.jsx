import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { subscribeConfirm } from "@/lib/confirm";

/**
 * The shared confirmation (Part I 10), asked with confirmAction() from
 * lib/confirm. Cancel is the safe answer, so it is the one focused first;
 * the confirming button says exactly what will happen.
 */
export default function ConfirmDialog() {
  const [ask, setAsk] = useState(null);

  useEffect(
    () =>
      subscribeConfirm((next) => {
        // A question still open is answered "no" before the next one shows.
        setAsk((prev) => {
          prev?.resolve(false);
          return next;
        });
      }),
    []
  );

  const answer = (yes) => {
    ask?.resolve(yes);
    setAsk(null);
  };

  return (
    <Dialog open={Boolean(ask)} onOpenChange={(open) => !open && answer(false)}>
      <DialogContent className="max-w-md p-0" hideClose guard={false}>
        <DialogHeader>
          <DialogTitle>{ask?.title}</DialogTitle>
          <DialogDescription className="sr-only">{ask?.message || ask?.title}</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 px-6 pb-6">
          {ask?.message && <p className="text-sm text-primary/80">{ask.message}</p>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="cancel" onClick={() => answer(false)} autoFocus>
              Cancel
            </Button>
            <Button type="button" variant={ask?.destructive ? "destructive" : "default"} onClick={() => answer(true)}>
              {ask?.confirmLabel}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
