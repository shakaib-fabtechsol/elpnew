import { viewDocument } from "@/lib/api/modules/documents";
import { useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { formatDate } from "@/pages/firm/firmData";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleAlert,
  CircleX,
  Eye,
  File,
  FileSignature,
  FileText,
  FileUser,
  Globe,
  GraduationCap,
  IdCard,
  Landmark,
  Plus,
  RefreshCw,
  SquareUserRound,
  Trash2,
  TriangleAlert,
  Upload,
  ImagePlus as ImageUser,
} from "lucide-react";
import { Loader } from "@/components/shared/Loader";
import { Input } from "@/components/ui/input";
import PaperDownload from "@/components/shared/PaperDownload";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import DateField from "@/components/shared/DateField";
import { GENDERS, NATIONALITIES } from "@/lib/constants";
import FileDrop from "@/components/shared/FileDrop";
import { INTAKE_ACCEPT, INTAKE_TYPES, intakeFileProblem } from "../documentIntake";

/** Each kind's mark and colour, on its tile and its chip in the table. */
const LOOK = {
  photo: { icon: ImageUser, tile: "bg-blue-50 text-blue-600", chip: "bg-blue-50 text-blue-700" },
  civilId: { icon: IdCard, tile: "bg-blue-50 text-blue-600", chip: "bg-blue-50 text-blue-700" },
  passport: { icon: Globe, tile: "bg-slate-800 text-white", chip: "bg-violet-50 text-violet-700" },
  contract: { icon: FileSignature, tile: "bg-emerald-50 text-emerald-600", chip: "bg-teal-50 text-teal-700" },
  cv: { icon: FileUser, tile: "bg-violet-50 text-violet-600", chip: "bg-violet-50 text-violet-700" },
  education: { icon: GraduationCap, tile: "bg-orange-50 text-orange-500", chip: "bg-orange-50 text-orange-600" },
  lawyerCard: { icon: SquareUserRound, tile: "bg-pink-50 text-pink-600", chip: "bg-pink-50 text-pink-700" },
  bank: { icon: Landmark, tile: "bg-cyan-50 text-cyan-600", chip: "bg-cyan-50 text-cyan-700" },
  other: { icon: File, tile: "bg-slate-100 text-slate-600", chip: "bg-slate-100 text-slate-700" },
};

/** How each standing of a paper reads in the table. */
function DocumentStatus({ status }) {
  if (status === "processing")
    return (
      <span className="flex items-center gap-2 font-medium text-blue-700">
        <Loader size={18} label="Processing" />
        Processing
      </span>
    );
  if (status === "review")
    return (
      <span className="flex items-center gap-2 font-medium text-amber-600">
        <TriangleAlert className="size-5 fill-amber-500 text-white" aria-hidden="true" />
        Review Required
      </span>
    );
  if (status === "failed")
    return (
      <span className="flex items-center gap-2 font-medium text-red-700">
        <CircleX className="size-5 fill-red-600 text-white" aria-hidden="true" />
        Failed
      </span>
    );
  return (
    <span className="flex items-center gap-2 font-medium text-green-700">
      <span className="flex size-5 items-center justify-center rounded-full bg-green-600 text-white">
        <Check className="size-3.5" aria-hidden="true" />
      </span>
      Processed
    </span>
  );
}

/** A small icon button on a row of the table. */
function RowAction({ label, onClick, danger, children }) {
  return (
    <button
      type="button"
      title={label}
      onClick={onClick}
      className={cn(
        "rounded-md p-1.5 text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        danger ? "hover:bg-red-50 hover:text-destructive" : "hover:bg-menu-hover"
      )}
    >
      {children}
      <span className="sr-only">{label}</span>
    </button>
  );
}

/**
 * Step one of Add Employee: the papers first, and the profile filled in from
 * them.
 *
 * Papers can be dropped several at once without saying what they are: each
 * is classified, read, mapped onto the profile and checked against the
 * others, and the draft is filled. A tile (or its +) opens the file picker
 * for a paper already known to be of that kind, and takes files dropped on
 * it the same way; Upload Documents opens the picker for several papers of
 * any kind at once. There is no window in between. A kind guessed wrong is
 * put right in the table, and the paper is read again as that kind.
 */
export default function DocumentIntake({
  intake,
  onContinue,
  onCancel,
  // Drawn without its own Cancel and Continue: the window around it has them
  // in its fixed footer.
  bare = false,
  // On a record: the papers already filed, listed first and only viewed.
  filed = [],
  // On a record: its own Cancel and Save in place of Continue.
  footer = null,
  // While adding: the setup questions above the cards, and how many of the
  // required papers are in (Required 2 / 4).
  setup = null,
  progress = null,
  // The cards offered - the setup answers decide which apply.
  types = INTAKE_TYPES,
  title = "Document Intake",
  note = "Upload employee documents. SADEED will classify them, extract the information and automatically fill the employee profile.",
}) {
  const { docs, busy, summary } = intake;
  // A paper filed on the record the moment it was read is listed once, with
  // the papers on file.
  const rows = [...filed.map((paper) => ({ ...paper, filed: true })), ...docs.filter((doc) => !doc.filedId)];
  const [problem, setProblem] = useState("");
  // The paper whose values are being reviewed, by its file's name.
  const [reviewing, setReviewing] = useState(null);
  // Files dropped anywhere on the step that is not a card: kind found by reading.
  const [dragging, setDragging] = useState(false);
  // The row whose paper is being replaced, while its file is chosen.
  const replaceRef = useRef(null);
  const replacing = useRef(null);

  /** Every file that can be taken is, read at once; the rest are named and why. */
  const take = (fileList, typeKey = null) => {
    const files = [...fileList];
    const wrong = files.map(intakeFileProblem).filter(Boolean);
    const good = files.filter((file) => !intakeFileProblem(file));
    if (good.length) intake.upload(good, typeKey);
    setProblem(wrong.join(" "));
  };

  return (
    <Card>
      <CardContent
        className={cn("relative p-4 sm:p-6", dragging && "ring-2 ring-inset ring-blue-600/40")}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) setDragging(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files?.length) take(e.dataTransfer.files);
        }}
      >
        {/* The step's head, as every step of Add Employee has it, with the
            way to upload any paper without saying first what it is. */}
        <div className="mb-6 flex flex-wrap items-center gap-3 border-b pb-4">
          <span aria-hidden="true" className="w-1 self-stretch rounded-full bg-primary" />
          <FileText strokeWidth={1.5} aria-hidden="true" className="size-8 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <h2 className="text-xl font-bold text-primary">{title}</h2>
            <p className="text-sm text-primary/75">{note}</p>
          </div>
          {progress}
          {/* Several papers of any kind at once: the picker opens straight
              away, and each paper's kind is found by reading it. */}
          <FileDrop
            accept={INTAKE_ACCEPT}
            multiple
            onFiles={(files) => take(files)}
            className="inline-flex h-10 items-center rounded-md border border-input bg-background px-4 text-sm font-medium text-primary shadow-xs transition-colors hover:bg-menu-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Upload className="me-2 h-4 w-4" aria-hidden="true" />
            Upload Documents
          </FileDrop>
        </div>

        {setup && <div className="mb-6">{setup}</div>}

        {/* One tile per kind of paper. Pressing it (or its +) opens the file
            picker for that kind; a file dropped on it is taken as that kind.
            As many to a row as fit, all the same width - the setup answers
            decide how many cards there are. */}
        <div className="grid gap-3" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(128px, 1fr))" }}>
          {types.map((type) => {
            const look = LOOK[type.key];
            const Icon = look.icon;
            const count = docs.filter((doc) => doc.typeKey === type.key).length;
            return (
              <FileDrop
                key={type.key}
                accept={INTAKE_ACCEPT}
                // One photo; any other paper may come in several files (a
                // card's front and back, a contract's pages).
                multiple={type.key !== "photo"}
                onFiles={(files) => take(files, type.key)}
                label={"Upload " + type.label}
                className="group relative flex flex-col items-center gap-2 rounded-xl border bg-blue-50/30 px-2 py-3 text-center transition-colors hover:border-blue-300 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {({ dragging: over }) => (
                  <>
                    <span
                      aria-hidden="true"
                      className={cn("flex size-12 items-center justify-center rounded-lg", look.tile)}
                    >
                      <Icon className="size-6" strokeWidth={1.75} />
                    </span>
                    <span className="flex min-h-10 items-center text-sm font-medium leading-tight text-primary">
                      {over ? "Drop to upload" : type.label}
                    </span>
                    <span
                      aria-hidden="true"
                      className="flex size-8 items-center justify-center rounded-full bg-white text-primary shadow-sm transition-colors group-hover:bg-primary group-hover:text-primary-foreground"
                    >
                      <Plus className="size-4" />
                    </span>
                    {count > 0 && (
                      <span className="absolute end-2 top-2 rounded-full bg-green-600 px-1.5 text-[11px] font-semibold text-white">
                        {count}
                      </span>
                    )}
                  </>
                )}
              </FileDrop>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Click a card or drag files onto it. PDF, JPG, JPEG or PNG, up to 10 MB each.
        </p>
        {problem && (
          <p role="alert" className="mt-2 text-sm text-destructive">
            {problem}
          </p>
        )}

        {/* The file that replaces a row's paper, chosen from the row. */}
        <input
          ref={replaceRef}
          type="file"
          accept={INTAKE_ACCEPT}
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file && replacing.current && !intakeFileProblem(file)) {
              intake.replace(replacing.current, file);
            }
            replacing.current = null;
          }}
        />

        {/* What has been uploaded, and what was read from each. */}
        <section className="mt-6 overflow-hidden rounded-xl border">
          <h3 className="px-4 py-3 font-bold text-primary">
            Uploaded Documents ({rows.length})
          </h3>
          {rows.length === 0 ? (
            <p className="border-t px-4 py-8 text-center text-sm text-muted-foreground">
              No documents uploaded yet. Upload them all at once, or choose a
              document type above.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="sheet-table w-full min-w-190 text-sm">
                <thead className="bg-table-head text-start text-xs font-semibold text-primary">
                  <tr>
                    <th className="px-4 py-2 text-start">Document Name</th>
                    <th className="px-4 py-2 text-start">Document Type</th>
                    <th className="px-4 py-2 text-start">Document Number</th>
                    <th className="px-4 py-2 text-start">Expiry Date</th>
                    <th className="px-4 py-2 text-start">Status</th>
                    <th className="px-4 py-2">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((doc) => (
                    <tr key={doc.id} className="border-t">
                      <td className="px-4 py-2.5 text-primary">{doc.fileName}</td>
                      <td className="px-4 py-2.5">
                        {/* A paper already on the record keeps the kind it was
                            filed as; a new one's kind, as classified, is open
                            to be put right. */}
                        {doc.filed ? (
                          <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                            {doc.typeLabel}
                          </span>
                        ) : doc.typeKey ? (
                          <span className="relative inline-flex items-center">
                            <select
                              aria-label={"Document type of " + doc.fileName}
                              value={doc.typeKey}
                              disabled={doc.status === "processing"}
                              onChange={(e) => intake.retype(doc.id, e.target.value)}
                              className={cn(
                                "cursor-pointer appearance-none rounded-md py-1 ps-2 pe-6 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                                LOOK[doc.typeKey].chip
                              )}
                            >
                              {INTAKE_TYPES.map((type) => (
                                <option key={type.key} value={type.key}>
                                  {type.label}
                                </option>
                              ))}
                            </select>
                            <ChevronDown
                              aria-hidden="true"
                              className="pointer-events-none absolute end-1.5 size-3.5 text-current opacity-70"
                            />
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Classifying...</span>
                        )}
                        {doc.qualification && (
                          <span className="mt-1 block text-xs text-primary/75">
                            {doc.qualification.degree} · {doc.qualification.institution}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-primary">
                        <span className="inline-flex items-center">
                          {doc.number || "-"}
                          <PaperDownload paper={doc} label={doc.fileName} />
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-primary">
                        {doc.expiry ? formatDate(doc.expiry) : "-"}
                      </td>
                      <td className="px-4 py-2.5">
                        {!doc.filed && doc.status === "review" ? (
                          // Opens what is to be reviewed: the field, why, and
                          // the place to put it right.
                          <button
                            type="button"
                            onClick={() => setReviewing(doc.fileName)}
                            className="rounded-md hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <DocumentStatus status="review" />
                          </button>
                        ) : (
                          <DocumentStatus status={doc.filed ? "processed" : doc.status} />
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex justify-end gap-1">
                          {(doc.fileUrl || doc.onView) && (
                            <RowAction
                              label={"View " + doc.fileName}
                              onClick={() =>
                                // A filed paper is fetched from the API; a new one is still in the browser.
                                doc.onView ? doc.onView() : viewDocument({ fileUrl: doc.fileUrl, fileName: doc.fileName })
                              }
                            >
                              <Eye className="size-4" aria-hidden="true" />
                            </RowAction>
                          )}
                          {!doc.filed && (
                          <>
                          <RowAction
                            label={"Replace " + doc.fileName}
                            onClick={() => {
                              replacing.current = doc.id;
                              replaceRef.current?.click();
                            }}
                          >
                            <Upload className="size-4" aria-hidden="true" />
                          </RowAction>
                          <RowAction label={"Delete " + doc.fileName} onClick={() => intake.remove(doc.id)} danger>
                            <Trash2 className="size-4" aria-hidden="true" />
                          </RowAction>
                          </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <ReviewWindow
          fileName={reviewing}
          items={reviewing ? intake.reviewOf(reviewing) : []}
          onConfirm={intake.confirm}
          onClose={() => setReviewing(null)}
        />

        {/* Said plainly when the values did not come off the papers themselves,
            and when a paper could not be read or is somebody's already on file. */}
        {docs.some((doc) => doc.sample) && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            AI reading is not switched on, so the values filled in are a sample and not read from these papers. Check and
            correct every field.
          </p>
        )}
        {docs
          .filter((doc) => doc.fileLater)
          .map((doc) => (
            <p key={"later" + doc.id} role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <span className="font-semibold">{doc.fileName}: </span>
              read, and will be filed when you press Save
              {doc.fileProblem ? " (" + doc.fileProblem.replace(/\.$/, "") + ")" : ""}.
            </p>
          ))}
        {docs
          .filter((doc) => doc.problem || doc.duplicateOf)
          .map((doc) => (
            <p key={doc.id} role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <span className="font-semibold">{doc.fileName}: </span>
              {doc.duplicateOf
                ? "this civil ID is already on file for " + doc.duplicateOf.name + " (" + doc.duplicateOf.empNo + ")."
                : doc.problem}
            </p>
          ))}

        {/* What the papers have done for the profile so far. */}
        {docs.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border border-green-100 bg-green-50/40 px-4 py-3">
            <p className="flex items-center gap-2 font-semibold text-green-700">
              <span className="flex size-7 items-center justify-center rounded-full bg-green-600 text-white">
                <Check className="size-4" aria-hidden="true" />
              </span>
              {summary.processed} of {summary.total} Documents Processed
            </p>
            {[
              { icon: FileText, tone: "text-blue-600", value: summary.autoFilled, label: "Fields Auto-filled" },
              { icon: TriangleAlert, tone: "text-amber-500", value: summary.review, label: "Fields Need Review" },
              { icon: CircleAlert, tone: "text-red-600", value: summary.missing, label: "Required Fields Missing" },
            ].map((fact) => {
              const Icon = fact.icon;
              return (
                <div key={fact.label} className="flex items-center gap-2 border-s ps-6">
                  <Icon className={cn("size-6", fact.tone)} aria-hidden="true" />
                  <div>
                    <p className="text-lg font-bold leading-none text-primary">{fact.value}</p>
                    <p className="text-xs text-primary/75">{fact.label}</p>
                  </div>
                </div>
              );
            })}
            <Button type="button" variant="outline" className="ms-auto" onClick={intake.reprocess} disabled={busy}>
              {busy ? (
                <Loader size={16} label="Reprocessing" className="me-2" />
              ) : (
                <RefreshCw className="me-2 h-4 w-4" aria-hidden="true" />
              )}
              Reprocess Documents
            </Button>
          </div>
        )}

        {bare ? null : footer ? (
          <div className="mt-6 border-t pt-4">{footer}</div>
        ) : (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
            <Button type="button" variant="outline" className="min-w-28" onClick={onCancel}>
              Cancel
            </Button>
            {/* The same as every step's Save. */}
            <Button type="button" disabled={busy} onClick={onContinue}>
              Continue to Personal Information
              <ArrowRight className="ms-2 h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** The fields whose value is one of a list; the rest are typed. */
const CHOICES = { gender: GENDERS, nationality: NATIONALITIES };
const isDate = (key, value) => /date|expiry|birth|joining/i.test(key) || /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));

/** Why a value waits on a person, in words. */
const reasonFor = (entry) =>
  entry.status === "Conflict"
    ? "The documents disagree: " +
      entry.candidates.map((one) => shown(one.value) + " (" + one.source + ")").join(", ") +
      "."
    : "The document was not read clearly enough to be sure" +
      (entry.confidence != null ? " (" + entry.confidence + "% certain)" : "") +
      ". Check it against the document.";

/** One value to review: the field, the reason, and where to put it right. */
function ReviewField({ item, onConfirm }) {
  const { key, label, entry } = item;
  const list = Array.isArray(entry.value);
  const [value, setValue] = useState(list ? entry.value.join(", ") : String(entry.value ?? ""));
  const candidates =
    entry.status === "Conflict"
      ? entry.candidates.filter((one, i, all) => all.findIndex((other) => String(other.value) === String(one.value)) === i)
      : [];
  const settle = () => {
    const typed = value.trim();
    if (!typed) return;
    onConfirm(key, list ? typed.split(",").map((one) => one.trim()).filter(Boolean) : typed);
  };
  return (
    <li className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/40 p-4">
      <div>
        <p className="font-bold text-primary">{label}</p>
        <p className="text-sm text-amber-800">{reasonFor(entry)}</p>
      </div>
      {candidates.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {candidates.map((one) => (
            <button
              key={one.source + one.value}
              type="button"
              onClick={() => setValue(list ? one.value.join(", ") : String(one.value))}
              className="rounded-md border border-container-border bg-card px-3 py-1.5 text-start text-sm hover:border-blue-600 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="block font-semibold text-primary">{shown(one.value)}</span>
              <span className="block text-xs text-primary/75">{one.source}</span>
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-56 flex-1">
          {CHOICES[key] ? (
            <select
              aria-label={label}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="h-9 w-full rounded-field border border-field-border bg-card px-3 text-sm text-primary"
            >
              {[...(CHOICES[key].includes(value) ? [] : [value]), ...CHOICES[key]].map((one) => (
                <option key={one} value={one}>
                  {one || "Select"}
                </option>
              ))}
            </select>
          ) : isDate(key, value) ? (
            <DateField aria-label={label} value={value} onChange={(e) => setValue(e.target.value)} />
          ) : (
            <Input aria-label={label} value={value} onChange={(e) => setValue(e.target.value)} dir="auto" />
          )}
        </div>
        <Button type="button" onClick={settle} disabled={!value.trim()}>
          <Check className="size-4" aria-hidden="true" />
          Confirm
        </Button>
      </div>
    </li>
  );
}

/** What a paper marked Review Required is waiting on, put right on the spot. */
function ReviewWindow({ fileName, items, onConfirm, onClose }) {
  return (
    <Dialog open={Boolean(fileName)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Review Required</DialogTitle>
          <DialogDescription>{fileName}</DialogDescription>
        </DialogHeader>
        {items.length ? (
          <ul className="space-y-3">
            {items.map((item) => (
              <ReviewField key={item.key} item={item} onConfirm={onConfirm} />
            ))}
          </ul>
        ) : (
          <p className="flex items-center gap-2 text-sm font-semibold text-green-700">
            <Check className="size-5" aria-hidden="true" />
            Everything read from this document has been reviewed.
          </p>
        )}
        <div className="flex justify-end border-t border-container-border pt-4">
          <Button type="button" variant="cancel" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** A value as a person reads it: a list as words, a date as DD/MM/YYYY, nothing as a dash. */
const shown = (value) => {
  if (Array.isArray(value)) return value.join(", ") || "-";
  if (value === undefined || value === null || value === "") return "-";
  return /^\d{4}-\d{2}-\d{2}$/.test(value) ? formatDate(value) : String(value);
};

/**
 * On a saved record: what the papers just added did to it - every field
 * filled or updated, its new value and the one it had before, and the paper
 * it came from. On Documents all of them, each with its tab; on a tab only
 * its own. The fields are changed on the form; Save keeps them.
 */
export function IntakeChanges({ items, tabs = null, onOpenTab }) {
  if (!items.length) return null;
  const tabLabel = (key) => tabs?.find((tab) => tab.key === key)?.label;
  return (
    <section className="space-y-3 rounded-xl border border-green-200 bg-green-50/60 p-4">
      <h3 className="flex flex-wrap items-center gap-2 font-bold text-green-800">
        <Check className="size-5" aria-hidden="true" />
        Updated from documents ({items.length})
        <span className="text-sm font-normal text-green-900/80">
          - the fields below were filled in from the latest papers. Check them, then press Save to keep them.
        </span>
      </h3>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {items.map((item) => (
          <li key={item.key} className="rounded-lg border border-green-200 bg-white px-3 py-2 text-sm">
            <p className="flex items-center justify-between gap-2">
              <span className="font-semibold text-primary">{item.label}</span>
              {tabs && onOpenTab && (
                <button
                  type="button"
                  onClick={() => onOpenTab(item.tab)}
                  className="shrink-0 text-xs font-medium text-record-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {tabLabel(item.tab) || "Open"} →
                </button>
              )}
            </p>
            <p className="mt-0.5 break-words text-primary">{shown(item.value)}</p>
            {item.was !== undefined && (
              <p className="break-words text-xs text-primary/60">
                was: <span className="line-through">{shown(item.was)}</span>
              </p>
            )}
            <p className="text-xs text-primary/60">
              from {item.source}
              {item.status === "Conflict" || item.status === "Review required" ? " · needs review" : ""}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * What still waits on a person on the step open: values two papers disagree
 * on, each with the paper it came from, and readings too unsure to take as
 * read. Choosing or confirming one settles it - the papers will not change it
 * again.
 */
export function IntakeReview({ items, onConfirm }) {
  if (!items.length) return null;
  return (
    <section className="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
      <h3 className="flex items-center gap-2 font-bold text-amber-800">
        <TriangleAlert className="size-5" aria-hidden="true" />
        Review required ({items.length})
      </h3>
      <ul className="space-y-3">
        {items.map(({ key, label, entry }) => (
          <li key={key} className="rounded-lg border border-amber-200 bg-white px-4 py-3">
            <p className="text-sm font-semibold text-primary">
              {label}
              <span className="ms-2 font-normal text-amber-700">
                {entry.status === "Conflict"
                  ? "Documents disagree - choose the correct value"
                  : "Uncertain reading - confirm or correct it in the field"}
              </span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(entry.status === "Conflict"
                ? entry.candidates.filter(
                    (c, i, all) => all.findIndex((o) => String(o.value) === String(c.value)) === i
                  )
                : [entry]
              ).map((candidate) => (
                <button
                  key={candidate.source + candidate.value}
                  type="button"
                  onClick={() => onConfirm(key, candidate.value, candidate.source)}
                  className="rounded-md border px-3 py-1.5 text-start text-sm transition-colors hover:border-blue-600 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="block font-semibold text-primary">
                    {shown(candidate.value)}
                  </span>
                  <span className="block text-xs text-primary/75">
                    {candidate.source} · {candidate.confidence}%
                    {entry.status === "Conflict" ? " · Use this" : " · Confirm"}
                  </span>
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
