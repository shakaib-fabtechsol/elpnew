import { useState } from "react";
import { Download, Eye, History, RefreshCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import FileDrop from "@/components/shared/FileDrop";
import { downloadDocument, viewDocument } from "@/lib/api/modules/documents";
import { earlierVersions } from "@/lib/documentVersions";
import { notify } from "@/lib/api/notice";
import { cn } from "@/lib/utils";

/**
 * Replace and Versions (Part II 9), drawn the same on every profile's
 * document list.
 *
 *   <ReplaceDocument paper onReplace />   picks the new copy at once; the
 *                                          old one is kept as a version
 *   <DocumentVersions paper papers />     "Versions (n)": the copies this
 *                                          one replaced, each with who filed
 *                                          it and when, to view or download
 *                                          (or `earlier`, worked out by the
 *                                          list itself)
 */

const ICON =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-input bg-background text-primary transition-colors hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

const longDate = (iso) =>
  iso ? new Date(String(iso).slice(0, 10) + "T00:00:00").toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "";

const ACCEPTED = /\.(pdf|jpe?g|png)$/i;

/** The Replace action: the file picker opens at once; the new copy keeps the paper's type. */
export function ReplaceDocument({ paper, onReplace, label, accept = ".pdf,.jpg,.jpeg,.png", className }) {
  const [busy, setBusy] = useState(false);
  if (!paper || !onReplace) return null;
  const name = label || paper.fileName || paper.type;
  const take = async ([file]) => {
    if (!ACCEPTED.test(file.name) || file.size > 10 * 1024 * 1024) {
      notify(file.name + ": only PDF, JPG or PNG files up to 10 MB can be uploaded.");
      return;
    }
    setBusy(true);
    try {
      await onReplace(paper, file);
      notify(name + " replaced. The earlier copy is kept under Versions.", "success");
    } catch (error) {
      notify(error?.message || "The document could not be replaced.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <FileDrop accept={accept} onFiles={take} disabled={busy} label={"Replace " + name} title={"Replace " + name} className={cn(ICON, className)}>
      <RefreshCcw className={cn("size-4", busy && "animate-spin")} aria-hidden="true" />
    </FileDrop>
  );
}

/** "Versions (n)" beside a current paper; nothing while it has replaced none. */
export function DocumentVersions({ paper, papers, earlier: given, label, className }) {
  const [open, setOpen] = useState(false);
  // `earlier` overrides the chain, for a list that versions by type as well.
  const earlier = given || earlierVersions(paper, papers);
  if (!earlier.length) return null;
  const name = label || paper.fileName || paper.type;
  const rows = [paper, ...earlier].map((one, index, all) => ({ ...one, version: all.length - index, current: index === 0 }));
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex items-center gap-1 whitespace-nowrap rounded-sm text-xs font-semibold text-[#0B3B82] transition-colors hover:text-[#0756B7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className
        )}
      >
        <History className="size-3.5" aria-hidden="true" />
        Versions ({earlier.length})
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[min(860px,96vw)] max-w-none">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              Version History
            </DialogTitle>
            <DialogDescription>{name}</DialogDescription>
          </DialogHeader>
          <div className="overflow-x-auto">
            <table className="sheet-table w-full min-w-[620px] border text-sm">
              <thead>
                <tr className="border-b bg-muted/50 text-start text-xs text-muted-foreground">
                  <th className="p-3 text-start font-semibold">Version</th>
                  <th className="p-3 text-start font-semibold">File</th>
                  <th className="p-3 text-start font-semibold">Uploaded By</th>
                  <th className="p-3 text-start font-semibold">Upload Date</th>
                  <th className="p-3 text-start font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className={cn("border-b last:border-0", !row.current && "bg-muted/30 text-muted-foreground")}>
                    <td className="whitespace-nowrap p-3 font-semibold">
                      Version {row.version}
                      {row.current && <span className="ms-1.5 text-xs font-medium text-emerald-700">· Current</span>}
                    </td>
                    <td className="max-w-[260px] truncate p-3" title={row.fileName}>
                      {row.fileName || "–"}
                    </td>
                    <td className="p-3">{row.uploadedByName || "–"}</td>
                    <td className="whitespace-nowrap p-3">{longDate(row.uploadedAt) || "–"}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <Button type="button" variant="outline" size="icon" className="size-8" title="View" onClick={() => viewDocument(row)}>
                          <Eye className="size-4" aria-hidden="true" />
                          <span className="sr-only">View version {row.version}</span>
                        </Button>
                        <Button type="button" variant="outline" size="icon" className="size-8" title="Download" onClick={() => downloadDocument(row)}>
                          <Download className="size-4" aria-hidden="true" />
                          <span className="sr-only">Download version {row.version}</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex justify-end">
            <Button type="button" variant="cancel" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
