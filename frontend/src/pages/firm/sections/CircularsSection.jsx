import { UploadIconButton } from "@/components/shared/FileDrop";
import { useEffect, useState } from "react";
import UploadIcon from "@/components/shared/UploadIcon";
import { Button } from "@/components/ui/button";
import FormHeading from "@/components/shared/FormHeading";
import DataTable from "@/components/shared/DataTable";
import FilterPanel from "@/components/shared/FilterPanel";
import { filterChips, withoutChip } from "@/lib/filterChips";
import ViewLink from "@/components/shared/ViewLink";
import { Card,
  CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SkeletonRows, ErrorRow } from "@/components/shared/RecordTable";
import useDataset from "@/lib/api/useDataset";
import {
  CheckCircle2,
  Target,
  Lock,
  Ban,
  FileCheck,
  FileText,
  Megaphone,
  ClipboardList,
  MailWarning,
  BarChart3,
  Plus,
} from "lucide-react";
import { createPortal } from "react-dom";
import { PROFILE_ACTIONS } from "@/components/shared/profileContext";
import { StatCard, StatCards } from "@/components/shared/StatCard";
import { cn } from "@/lib/utils";
import {
  useCirculars,
  TARGET_GROUPS,
  ACTIVE,
  STATUS_LABEL,
  STATUS_TONE,
  nextCircularNo,
  acknowledgementCount,
  audienceFor,
  formatDate,
  today,
} from "@/lib/circulars/context";
import CircularDetails from "./CircularDetails";
import CircularCompliance from "./CircularCompliance";
import { useFirm } from "@/lib/firm/context";
import { GENERAL_BRANCH } from "../firmData";
import { checkRequired, FORM_DIALOG } from "@/components/shared/formFields";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import DateField from "@/components/shared/DateField";
import { shortName } from "@/lib/shortName";
import { useSavedFilters } from "@/lib/preferences";
const CONTENT_LIMIT = 1000;

/** How much of a circular the list shows before it has to be opened. */
const PREVIEW_LIMIT = 90;

const preview = (content) =>
  content.length > PREVIEW_LIMIT
    ? content.slice(0, PREVIEW_LIMIT).trimEnd() + " ..."
    : content;

const emptyDraft = {
  date: today(),
  targetGroup: "All Employees",
  // Most circulars are the whole company's business, so General leads.
  branch: GENERAL_BRANCH,
  content: "",
};

/** The office a circular is for, as it reads on the page. */
const branchLabelFor = (circular, branches) => {
  if (!circular.branch || circular.branch === GENERAL_BRANCH) return "General";
  // Saved under the office's name, which is how the server matches people.
  const branch = branches.find(
    (b) => String(b.id) === String(circular.branch) || b.name === circular.branch
  );
  return branch ? branch.name : "General";
};

/** A field's label. */
function FieldLabel({ htmlFor, children }) {
  return (
    <Label htmlFor={htmlFor}>
      {children}
      
    </Label>
  );
}

/**
 * The firm's circulars, and who has read them.
 *
 * A circular is never edited: correcting one issues a new circular with a new
 * number and date, marks the old one superseded, and links the two. The old
 * circular and every acknowledgement against it stay exactly as they were,
 * because the whole value of a circular is being able to prove afterwards what
 * was said, when, and who saw it.
 */
export default function CircularsSection({ canEdit, openNew, onOpened }) {
  const { circulars, audit, issueCircular, reviseCircular, cancelCircular } =
    useCirculars();
  const { branches } = useFirm();
  // The circulars and their audit trail are loaded at sign-in; read here,
  // where the rows are drawn, so the tables show them coming, or that they
  // could not be fetched.
  const dataset = useDataset(["circulars"]);

  // The circular being corrected, if any. Null while nothing is open.
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  // The written circular itself, when one is attached.
  const [file, setFile] = useState(null);
  const [detailsFor, setDetailsFor] = useState(null);
  const [filters, setFilters] = useSavedFilters("firm-circulars", {});
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [showAudit, setShowAudit] = useState(false);
  // Which card is chosen: every circular, those still waiting on
  // acknowledgements, or the statistics in place of the table.
  const [view, setView] = useState("all");
  // The end of Firm Profile's title row, where New Circular is drawn.
  const [actionsHost, setActionsHost] = useState(null);
  useEffect(() => setActionsHost(document.getElementById(PROFILE_ACTIONS)), []);
  // While a call to the server is out, its button waits rather than sending twice.
  const [busy, setBusy] = useState(false);
  const send = async (call) => {
    if (busy) return null;
    setBusy(true);
    try {
      return await call();
    } finally {
      setBusy(false);
    }
  };

  const set = (name, value) => setDraft((prev) => ({ ...prev, [name]: value }));
  const circularNo = nextCircularNo(circulars);
  const open = adding || editing;
  // A correction that attaches nothing keeps the paper already on file.
  const attachedName = file ? file.name : editing?.fileName || "";

  const startNew = () => {
    setDraft(emptyDraft);
    setFile(null);
    setEditing(null);
    setAdding(true);
  };

  // Opened from + Create > New Circular: the form opens at once, and the
  // address forgets the request so a reload does not open it again.
  useEffect(() => {
    if (!openNew || !canEdit) return;
    startNew();
    onOpened?.();
    // Only a new request to add counts here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openNew]);

  const startEdit = (circular) => {
    setDraft({
      // A correction is a new circular, so it carries today's date, not the
      // date the original went out.
      date: today(),
      targetGroup: circular.targetGroup,
      branch:
        branches.find((b) => b.name === circular.branch)?.id.toString() ||
        circular.branch ||
        GENERAL_BRANCH,
      content: circular.content,
    });
    setFile(null);
    setAdding(false);
    setEditing(circular);
  };

  const close = () => {
    setDraft(emptyDraft);
    setFile(null);
    setAdding(false);
    setEditing(null);
  };

  const canSave =
    canEdit && draft.date && draft.targetGroup && draft.content.trim();

  const save = async () => {
    if (!checkRequired() || !canSave) return;
    // The server numbers the circular and records who issued it.
    const circular = {
      date: draft.date,
      targetGroup: draft.targetGroup,
      branch:
        draft.branch === GENERAL_BRANCH
          ? GENERAL_BRANCH
          : branches.find((b) => String(b.id) === String(draft.branch))?.name || GENERAL_BRANCH,
      content: draft.content.trim(),
      // A correction that attaches no new paper keeps the old one: the
      // wording changed, the signed document behind it did not.
      fileName: file ? file.name : editing?.fileName || "",
      fileUrl: file ? URL.createObjectURL(file) : editing?.fileUrl || "",
    };
    const saved = await send(() =>
      editing
        ? reviseCircular(editing.id, circular, file)
        : issueCircular(circular, file)
    );
    if (!saved) return;
    close();
  };

  // The filters, in the panel every list has.
  const fields = [
    {
      key: "targetGroup",
      label: "Target Audience",
      icon: Target,
      type: "checkbox",
      options: TARGET_GROUPS.map((group) => ({ value: group, label: group })),
    },
    {
      key: "status",
      label: "Status",
      icon: CheckCircle2,
      type: "checkbox",
      options: Object.entries(STATUS_LABEL).map(([value, label]) => ({ value, label })),
    },
  ];
  const narrow = (next) => {
    setFilters(next);
    setCurrentPage(1);
  };
  // In force and not yet acknowledged by everyone it was issued to.
  const waiting = (c) => c.status === ACTIVE && c.acknowledgements.length < audienceFor(c).length;
  const pendingCount = circulars.filter(waiting).length;

  const listed = circulars
    .filter(
      (c) =>
        (view !== "pending" || waiting(c)) &&
        (!filters.targetGroup?.length || filters.targetGroup.includes(c.targetGroup)) &&
        (!filters.status?.length || filters.status.includes(c.status))
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const columns = [
    {
      key: "circularNo",
      header: "Circular No.",
      hideable: false,
      sort: "text",
      // The number opens the circular for correction - but only while it is
      // in force. A superseded or withdrawn circular is history, and history
      // is read only.
      render: (_, circular) =>
        canEdit && circular.status === ACTIVE ? (
          <button
            type="button"
            onClick={() => startEdit(circular)}
            className="whitespace-nowrap rounded font-semibold text-primary focus:outline-none focus:ring-2 focus:ring-ring"
          >
            {circular.circularNo}
          </button>
        ) : (
          <span className="whitespace-nowrap font-semibold text-muted-foreground" title="Read only">
            {circular.circularNo}
          </span>
        ),
    },
    {
      // Enough of the circular to tell it apart, no more.
      key: "content",
      header: "Subject / Content (Preview)",
      sort: "text",
      render: (value) => <span className="text-muted-foreground">{preview(value)}</span>,
    },
    {
      key: "date",
      header: "Date",
      sort: "date",
      exportValue: (r) => formatDate(r.date),
      render: (value) => <span className="whitespace-nowrap">{formatDate(value)}</span>,
    },
    {
      // Who it is for, and at which office - one answer in two parts, so
      // they read together.
      key: "targetGroup",
      header: "Target Audience",
      sort: "text",
      exportValue: (r) => r.targetGroup + " / " + branchLabelFor(r, branches),
      render: (_, circular) => (
        <>
          <span className="block">{circular.targetGroup}</span>
          <span className="block text-xs text-muted-foreground">{branchLabelFor(circular, branches)}</span>
        </>
      ),
    },
    {
      key: "issuedBy",
      header: "Issued By",
      sort: "text",
      render: (value) => shortName(value),
    },
    {
      // Counted, never typed.
      key: "acknowledgement",
      header: "Acknowledgement",
      sort: "number",
      sortValue: acknowledgementCount,
      exportValue: acknowledgementCount,
      render: (_, circular) => (
        <>
          <span className="block font-semibold text-primary">
            {acknowledgementCount(circular)} Acknowledged
          </span>
          <ViewLink onClick={() => setDetailsFor(circular)}>View Details</ViewLink>
        </>
      ),
    },
    {
      key: "status",
      header: "Status",
      sort: false,
      exportValue: (r) => STATUS_LABEL[r.status],
      render: (_, circular) => (
        <>
          {/* A circular still in force says nothing: only one that has been
              superseded or cancelled does. */}
          {circular.status !== ACTIVE && (
            <span className={cn("inline-block rounded-md px-2 py-0.5 text-xs font-semibold", STATUS_TONE[circular.status])}>
              {STATUS_LABEL[circular.status]}
            </span>
          )}
          {canEdit && circular.status === ACTIVE && (
            <button
              type="button"
              onClick={() => send(() => cancelCircular(circular.id))}
              className="mt-1 flex items-center gap-1 rounded text-xs text-muted-foreground hover:text-destructive focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <Ban className="h-3 w-3 shrink-0" />
              Cancel circular
            </button>
          )}
          {/* The written circular, where the row's other actions are. Shown
              only when there is one. */}
          {circular.fileUrl && (
            <button
              type="button"
              title={"View " + circular.fileName}
              onClick={() => window.open(circular.fileUrl, "_blank", "noopener,noreferrer")}
              className="mt-1 flex items-center gap-1 rounded text-xs text-primary focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <FileText className="h-3 w-3 shrink-0" />
              View document
            </button>
          )}
        </>
      ),
    },
  ];

  /* ------------------------------------------------- issuing or correcting */

  // A pop-up over the list (as every add and edit in SADEED is), so the
  // circulars already issued stay where they are behind it.
  const form = (
    <Dialog open={Boolean(open && canEdit)} onOpenChange={(next) => !next && close()}>
      <DialogContent
        className={FORM_DIALOG}
        aria-describedby={undefined}
        onInteractOutside={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Megaphone className="size-5" strokeWidth={1.75} aria-hidden="true" />
            {editing ? "Correct Circular" : "New Circular"}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-5">

          <div className="form-grid">
            <div className="space-y-2">
              <Label htmlFor="circularNo">Circular Number</Label>
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
                  {/* Given by the system: a circular is referred to by its
                      number long after it was issued, so it cannot be
                      typed. */}
                  <Input
                    id="circularNo"
                    readOnly
                    tabIndex={-1}
                    className="bg-locked pe-9"
                    value={circularNo}
                  />
                  <Lock
                    aria-hidden="true"
                    className="pointer-events-none absolute end-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                  />
                </div>

                {/* The written circular, attached to the number it will be
                    filed under. An icon rather than a field of its own: the
                    file name lives in the tooltip, so the control stays the
                    size of a button whether or not anything is attached. */}
                <UploadIconButton
                  label={attachedName ? attachedName + " attached. Choose another." : "Upload the written circular"}
                  title={attachedName ? attachedName + " attached - click to replace" : "Upload the written circular"}
                  onFile={setFile}
                  className={cn(attachedName && "border-green-600 text-green-600")}
                >
                  {attachedName ? <FileCheck className="h-4 w-4" /> : <UploadIcon className="h-4 w-4" />}
                </UploadIconButton>
              </div>

              {attachedName && (
                <p className="truncate text-xs text-green-700">
                  {attachedName}
                </p>
              )}
            </div>


            <div className="space-y-2">
              <FieldLabel htmlFor="circularDate">Circular Date</FieldLabel>
              <DateField
                id="circularDate"
                value={draft.date}
                onChange={(e) => set("date", e.target.value)}
              />
            </div>

            {/* Which office the circular is for, asked before which people in
                it: the office narrows the field, the group narrows it again.
                General first, because a circular usually covers the whole
                company. */}
            <div className="space-y-2">
              <Label htmlFor="circularBranch">Branch</Label>
              <Select
                value={draft.branch}
                onValueChange={(value) => set("branch", value)}
              >
                <SelectTrigger id="circularBranch">
                  <SelectValue placeholder="Select branch" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={GENERAL_BRANCH}>General</SelectItem>
                  {branches.map((branch) => (
                    <SelectItem key={branch.id} value={String(branch.id)}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <FieldLabel htmlFor="targetGroup">Target Group</FieldLabel>
              <Select
                value={draft.targetGroup}
                onValueChange={(value) => set("targetGroup", value)}
              >
                <SelectTrigger id="targetGroup">
                  <SelectValue placeholder="Select group" />
                </SelectTrigger>
                <SelectContent>
                  {TARGET_GROUPS.map((group) => (
                    <SelectItem key={group} value={group}>
                      {group}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <FieldLabel htmlFor="circularContent">Circular Content</FieldLabel>
            <Textarea
              id="circularContent"
              rows={5}
              maxLength={CONTENT_LIMIT}
              placeholder="What the circular says"
              value={draft.content}
              onChange={(e) => set("content", e.target.value)}
            />
            <p className="text-end text-xs text-muted-foreground">
              {draft.content.length}/{CONTENT_LIMIT}
            </p>
          </div>


          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button onClick={save}>
              {editing ? "Issue Corrected Circular" : "Issue Circular"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );

  /* ------------------------------------------------------ what is on file */

  return (
    <div className="space-y-6">
      {/* New Circular, on the Firm Profile title's row - the page's action
          place, as on every page. */}
      {canEdit && actionsHost &&
        createPortal(
          <Button type="button" variant="default" onClick={startNew}>
            <Plus className="me-2 h-4 w-4" aria-hidden="true" />
            New Circular
          </Button>,
          actionsHost
        )}

      <StatCards>
          <StatCard
            compact
            icon={ClipboardList}
            tone="blue"
            label="All Circulars"
            description="View and manage all issued circulars."
            value={circulars.length}
            status={dataset.status}
            onClick={() => setView("all")}
            active={view === "all"}
          />
          <StatCard
            compact
            icon={MailWarning}
            tone="orange"
            label="Pending Acknowledgements"
            description="Circulars not yet acknowledged by employees."
            value={pendingCount}
            status={dataset.status}
            onClick={() => setView("pending")}
            active={view === "pending"}
          />
          {canEdit && (
            <StatCard
              compact
              icon={BarChart3}
              tone="purple"
              label="Statistics"
              description="Compliance insights and analytics."
              value=""
              onClick={() => setView("stats")}
              active={view === "stats"}
            />
          )}
      </StatCards>

      {/* Statistics: where acknowledgement stands, in place of the table. */}
      {canEdit && view === "stats" && (
        <CircularCompliance
          version={circulars.length + ":" + circulars.reduce((sum, one) => sum + (one.acknowledgements?.length || 0), 0)}
        />
      )}

      {form}

      {view !== "stats" && (
      <div>
        {/* The standard toolbar: search, Filters, Columns, rows per page,
            Excel. Adding is in the page header. */}
        <DataTable
          columns={columns}
          data={listed}
          tableId="issued-circulars"
          dataset={dataset}
          itemLabel="circulars"
          keepOrder
          enableColumnSearch={false}
          searchPlaceholder="Ask about circulars..."
          exportFileName="issued-circulars.csv"
          appliedFilters={filterChips(fields, filters)}
          onRemoveFilter={(chip) => narrow(withoutChip(filters, chip))}
          onClearFilters={() => narrow({})}
          filters={<FilterPanel fields={fields} value={filters} onChange={narrow} />}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
      </div>
      )}

      {/* Everything that has happened, kept whether or not anyone looks */}
      <div>
        <button
          type="button"
          onClick={() => setShowAudit((open) => !open)}
          className="rounded text-sm font-semibold text-primary focus:outline-none focus:ring-2 focus:ring-ring"
        >
          {showAudit ? "Hide" : "Show"} audit trail ({audit.length})
        </button>

        {showAudit && (
          <Card className="mt-2">
            <CardContent className="overflow-x-auto p-0">
              <table className="sheet-table w-full min-w-[640px] border text-sm">
                <thead>
                  <tr className="border-b bg-muted/50 text-start text-xs text-muted-foreground">
                    <th className="p-3 font-semibold">Date &amp; Time</th>
                    <th className="p-3 font-semibold">Action</th>
                    <th className="p-3 font-semibold">Circular No.</th>
                    <th className="p-3 font-semibold">By</th>
                    <th className="p-3 font-semibold">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.status === "loading" && <SkeletonRows columns={5} rows={5} />}
                  {dataset.status === "failed" && (
                    <ErrorRow colSpan={5} label="audit entries" onRetry={dataset.retry} />
                  )}
                  {dataset.status === "ready" && [...audit].reverse().map((entry) => (
                    <tr key={entry.id} className="border-b last:border-0">
                      <td className="whitespace-nowrap p-3 text-muted-foreground">
                        {entry.at}
                      </td>
                      <td className="p-3 font-medium">{entry.action}</td>
                      <td className="whitespace-nowrap p-3">
                        {entry.circularNo}
                      </td>
                      <td className="p-3">{shortName(entry.by)}</td>
                      <td className="p-3 text-muted-foreground">
                        {entry.detail || "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        )}
      </div>

      {detailsFor && (
        <CircularDetails
          circular={detailsFor}
          onOpenChange={(next) => !next && setDetailsFor(null)}
        />
      )}
    </div>
  );
}
