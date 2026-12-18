import { useEffect, useState } from "react";
import { Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader } from "@/components/shared/Loader";
import { downloadDocument, fetchPaperBlob } from "@/lib/api/modules/documents";
import { subscribePreview } from "@/lib/documentPreview";

/**
 * SADEED's one document preview (Part II 9): a PDF or a picture shown inside
 * the page it was viewed from, with Download and Close - so a paper is read
 * without downloading it and without leaving the page. Mounted once, beside
 * <ApiNotice />; opened from anywhere with previewDocument(paper), which
 * every "View" goes through (viewDocument).
 *
 * The copy is fetched with the signed-in user's token, as the copies are not
 * public, and shown from a blob address that is let go when it closes.
 */

const KIND_OF = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", webp: "image/webp" };

/** What the copy is, by what the server said or, failing that, by its name. */
const kindOf = (blob, fileName) => {
  if (blob.type === "application/pdf" || blob.type.startsWith("image/")) return blob.type;
  return KIND_OF[String(fileName || "").split(".").pop().toLowerCase()] || blob.type || "";
};

export default function DocumentPreview() {
  const [paper, setPaper] = useState(null);
  // { status: "loading" | "ready" | "failed", url, kind }
  const [shown, setShown] = useState({ status: "loading" });

  useEffect(
    () =>
      subscribePreview((next) => {
        setShown({ status: "loading" });
        setPaper(next);
      }),
    []
  );

  useEffect(() => {
    if (!paper) return undefined;
    let live = true;
    let url = "";
    fetchPaperBlob(paper)
      .then((blob) => {
        const kind = kindOf(blob, paper.fileName);
        // Typed, so the browser draws a PDF rather than offering to save it.
        url = URL.createObjectURL(blob.type === kind ? blob : new Blob([blob], { type: kind }));
        if (live) setShown({ status: "ready", url, kind });
      })
      .catch(() => live && setShown({ status: "failed" }));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [paper]);

  const name = paper?.fileName || paper?.label || paper?.type || "Document";
  const close = () => setPaper(null);

  return (
    <Dialog open={Boolean(paper)} onOpenChange={(next) => !next && close()}>
      <DialogContent className="flex h-[94vh] w-[min(1100px,96vw)] max-w-none flex-col gap-4 overflow-hidden">
        <DialogHeader>
          <DialogTitle className="flex min-w-0 items-center gap-2">
            <FileText className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">{name}</span>
          </DialogTitle>
          {paper?.type && paper.type !== name && <DialogDescription>{paper.label || paper.type}</DialogDescription>}
        </DialogHeader>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-lg border border-container-border bg-slate-50">
          {shown.status === "loading" && <Loader label="Opening the document" />}
          {shown.status === "failed" && (
            <p role="alert" className="p-6 text-sm text-destructive">
              The copy of this document could not be opened.
            </p>
          )}
          {shown.status === "ready" &&
            (shown.kind === "application/pdf" ? (
              <iframe src={shown.url} title={name} className="size-full border-0" />
            ) : shown.kind.startsWith("image/") ? (
              <img src={shown.url} alt={name} className="max-h-full max-w-full object-contain" />
            ) : (
              <p className="p-6 text-sm text-primary/80">
                This kind of file cannot be shown here. Download it to open it.
              </p>
            ))}
        </div>

        <div className="flex items-center justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => downloadDocument(paper)}>
            <Download aria-hidden="true" />
            Download
          </Button>
          <Button type="button" variant="cancel" onClick={close}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
