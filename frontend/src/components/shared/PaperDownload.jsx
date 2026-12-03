import { Download, Eye } from "lucide-react";
import { downloadDocument, viewDocument } from "@/lib/api/modules/documents";
import { cn } from "@/lib/utils";

const LOOK =
  "inline-flex shrink-0 items-center justify-center rounded p-1 text-primary/70 transition-colors hover:bg-menu-hover hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * The small download beside a document's number: the copy already uploaded,
 * never asked for again. Nothing is drawn while no copy is on file.
 *
 *   paper   { downloadPath | fileUrl, fileName }
 *   view    also offers to open it
 */
export default function PaperDownload({ paper, label = "document", view = false, className }) {
  if (!paper || !(paper.downloadPath || paper.fileUrl)) return null;
  return (
    <span className={cn("ms-1 inline-flex items-center align-middle", className)}>
      {view && (
        <button type="button" className={LOOK} title={"View " + label} onClick={() => viewDocument(paper)}>
          <Eye className="size-4" aria-hidden="true" />
          <span className="sr-only">View {label}</span>
        </button>
      )}
      <button type="button" className={LOOK} title={"Download " + label} onClick={() => downloadDocument(paper)}>
        <Download className="size-4" aria-hidden="true" />
        <span className="sr-only">Download {label}</span>
      </button>
    </span>
  );
}
