import { useState } from "react";
import {
  ArrowLeft,
  CircleAlert,
  ClipboardCheck,
  CloudUpload,
  Plus,
  ReceiptText,
  Send,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import StepTracker from "@/components/shared/StepTracker";
import FileDrop from "@/components/shared/FileDrop";
import DateField from "@/components/shared/DateField";
import { Loader } from "@/components/shared/Loader";
import { Rial } from "@/components/shared/Rial";
import { Field, FormCell, FormGrid, Group, Locked } from "@/components/shared/formFields";
import { api } from "@/lib/api/client";
import { notify } from "@/lib/api/notice";
import { invoiceFromApi } from "@/lib/api/modules/entitlements";
import { useExpenses } from "@/lib/expenses/context";
import { GENERAL_TYPES, isPathComplete } from "@/lib/expenses/taxonomy";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";
import { InvoiceStrip } from "@/pages/employees/sections/InvoiceIntake";
import ExpenseClassificationPicker from "@/pages/expenses/ExpenseClassificationPicker";
import { invoiceTotal } from "@/pages/expenses/expenseData";
import { findType } from "@/pages/expenses/links";

/**
 * Add Expense Request, opened from a business partner's own page and kept on
 * it - AI first, in two steps:
 *
 *   1 Upload Invoice     the partner's invoice goes in, and the AI reads it
 *                        (POST /invoices/analyze, kind "expense"): number,
 *                        date, issuer, lines, amount before VAT, VAT, total -
 *                        and checks it (VAT that does not add up, an old
 *                        invoice, a number already claimed).
 *   2 Review & Submit    what was read, filled in for the user to check and
 *                        correct; only what no invoice prints (the expense
 *                        classification) or what the AI could not find is
 *                        asked for, and marked as such. Submit raises the
 *                        request.
 *
 * The request is the same one the Expense Requests page raises (InvoiceForm
 * -> addInvoice, saved on the server with the invoice copy); the business partner is the page's and
 * cannot be changed. Nothing is kept as a draft: closing clears it all.
 */

const ACCEPT = /\.(pdf|jpe?g|png)$/i;
const MAX_BYTES = 10 * 1024 * 1024;

let lineSeq = 0;
const newLine = (changes = {}) => ({
  id: "line-" + ++lineSeq,
  typeKey: "",
  path: [],
  linkKind: null,
  linkId: null,
  description: "",
  amountBeforeTax: "",
  taxAmount: "",
  ...changes,
});

const amount3 = (value) => (Number.isFinite(value) ? String(Math.round(value * 1000) / 1000) : "");
const lineTotal = (line) => (Number(line.amountBeforeTax) || 0) + (Number(line.taxAmount) || 0);
const plainName = (name) =>
  String(name || "")
    .toLowerCase()
    .replace(/\b(llc|l\.l\.c|saog|saoc|co|company|est|trading)\b\.?/g, "")
    .replace(/[^a-z0-9؀-ۿ]+/g, " ")
    .trim();

/** Whether the invoice's issuer is the business partner the page is about. */
function issuedByPartner(invoice, partner) {
  const vat = String(partner?.vatNumber || "").replace(/\s/g, "").toLowerCase();
  if (vat && vat !== "-" && invoice.supplierVat && vat === invoice.supplierVat.replace(/\s/g, "").toLowerCase()) return true;
  const read = plainName(invoice.supplierName);
  const own = plainName(partner?.name);
  return Boolean(read && own && (read.includes(own) || own.includes(read)));
}

/** "Read by AI - 96%" under a field the invoice filled, so it is checked, not trusted. */
const readNote = (confidence) => "Read from the invoice by AI" + (confidence ? " - " + confidence + "% sure" : "");
const MISSING = "Not found on the invoice - please fill in";

export default function AddExpenseRequestDialog({ open, onClose, partner, onSubmitted }) {
  const { invoices, addInvoice } = useExpenses();
  const [step, setStep] = useState("upload");
  const [file, setFile] = useState(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState("");
  const [invoice, setInvoice] = useState(null); // what the AI read
  const [risk, setRisk] = useState(null);
  const [demo, setDemo] = useState(false);
  const [invoiceDate, setInvoiceDate] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [lines, setLines] = useState([]);
  const [errors, setErrors] = useState({});
  const [sending, setSending] = useState(false);

  // Nothing is kept: closing, by any way out, starts the next one afresh.
  const reset = () => {
    setStep("upload");
    setFile(null);
    setReading(false);
    setReadError("");
    setInvoice(null);
    setRisk(null);
    setDemo(false);
    setInvoiceDate("");
    setInvoiceNumber("");
    setLines([]);
    setErrors({});
    setSending(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const read = async (picked) => {
    if (!picked) return;
    if (!ACCEPT.test(picked.name) || picked.size > MAX_BYTES) {
      setReadError("Only a PDF, JPG or PNG file up to 10 MB can be uploaded.");
      return;
    }
    setReadError("");
    setFile(picked);
    setReading(true);
    try {
      const json = await api("invoices/analyze", { method: "POST", body: { file: picked, kind: "expense" } });
      const found = invoiceFromApi(json.data.invoice);
      setInvoice(found);
      setRisk(json.data.risk || null);
      setDemo(Boolean(json.data.demo));
      setInvoiceDate(found.invoiceDate || "");
      setInvoiceNumber(found.invoiceNo || "");
      // One row for the invoice, as read: the amount before VAT, its VAT and
      // what it was for. Rows can be split by expense type on the review.
      setLines([
        newLine({
          amountBeforeTax: found.subtotal > 0 ? amount3(found.subtotal) : "",
          taxAmount: amount3(found.vat || 0),
          description: found.purpose || "",
        }),
      ]);
      setErrors({});
      setStep("review");
    } catch (error) {
      setFile(null);
      setReadError(error?.errors?.file?.[0] || error?.message || "The invoice could not be read. Please try again.");
    } finally {
      setReading(false);
    }
  };

  const backToUpload = () => {
    setStep("upload");
    setFile(null);
    setInvoice(null);
    setRisk(null);
    setLines([]);
    setErrors({});
  };

  const updateLine = (id, changes) => {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...changes } : line)));
    setErrors((prev) => ({ ...prev, lines: undefined }));
  };

  // A request already raised on this invoice number for this partner.
  const earlier = invoice
    ? invoices.find(
        (one) =>
          one.supplier === partner?.name &&
          one.status !== "rejected" &&
          String(one.invoiceNumber || "").trim().toLowerCase() === invoiceNumber.trim().toLowerCase()
      )
    : null;
  const duplicate =
    risk?.duplicate ||
    (earlier
      ? {
          requestNo: earlier.reference,
          submittedOn: earlier.history?.[0]?.at,
          employee: earlier.createdBy,
          invoiceNo: earlier.invoiceNumber,
          invoiceDate: earlier.invoiceDate,
          supplierName: earlier.supplier,
          total: invoiceTotal(earlier),
        }
      : null);
  // The duplicate has its own red strip; the list holds everything else.
  const reasons = (risk?.reasons || []).filter((reason) => !(duplicate && /^Duplicate invoice number/i.test(reason)));
  const otherIssuer = invoice && !issuedByPartner(invoice, partner);

  const net = lines.reduce((sum, line) => sum + (Number(line.amountBeforeTax) || 0), 0);
  const tax = lines.reduce((sum, line) => sum + (Number(line.taxAmount) || 0), 0);
  const total = net + tax;
  const offInvoice = invoice && Math.abs(total - invoice.total) > 0.0005;

  const lineComplete = (line) => {
    const type = findType(line.typeKey);
    const described = type?.requiresDescription ? line.description.trim().length > 0 : true;
    return isPathComplete(type, line.path) && described && Number(line.amountBeforeTax) > 0;
  };

  const submit = async () => {
    if (sending) return;
    const found = {};
    if (!invoiceDate) found.invoiceDate = "Enter the invoice date.";
    if (!invoiceNumber.trim()) found.invoiceNumber = "Enter the invoice number.";
    if (!lines.every(lineComplete))
      found.lines = "Every row needs a full classification and an amount before VAT. Other Expenses also needs a description.";
    setErrors(found);
    if (Object.keys(found).length) return;

    setSending(true);
    // Exactly what the Expense Requests page files (see InvoiceForm), with
    // the invoice that was read uploaded as its copy. The server numbers the
    // request and sends it to its first review.
    const saved = await addInvoice({
      invoiceDate,
      invoiceNumber: invoiceNumber.trim(),
      supplier: partner.name,
      invoiceFile: file?.name || invoice?.fileName || "",
      invoiceUpload: file,
      noInvoice: !file,
      lines: lines.map((line) => ({
        ...line,
        amountBeforeTax: Number(line.amountBeforeTax),
        taxAmount: Number(line.taxAmount) || 0,
      })),
    });
    if (!saved) {
      // Refused: the reason is shown, and what was typed stays to correct.
      setSending(false);
      return;
    }
    notify(
      "Expense request " + (saved.requestNo || saved.reference) + " for invoice " + saved.invoiceNumber + " (" + money(total) + ") was submitted for approval. It is listed here once approved.",
      "success"
    );
    onSubmitted?.();
    close();
  };

  const steps = [
    { key: "upload", label: "Upload Invoice", icon: CloudUpload, note: "AI reads the invoice" },
    { key: "review", label: "Review & Submit", icon: ClipboardCheck, note: "Check the details, then submit" },
  ];

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        // A click outside must not throw away a request half done.
        onInteractOutside={(event) => event.preventDefault()}
        className="max-h-[94vh] w-[95vw] max-w-6xl overflow-y-auto bg-background p-6"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-xl font-bold">
            <ReceiptText className="size-6 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            Add Expense Request
          </DialogTitle>
          <DialogDescription className="text-[15px]">
            {partner?.name}
            {" - "}
            {step === "upload"
              ? "upload the invoice and AI fills in the request."
              : demo
                ? "the AI service is not connected, so a sample reading is shown. Check every field against the invoice."
                : "review what AI read from the invoice, then submit."}
          </DialogDescription>
        </DialogHeader>

        <StepTracker
          steps={steps}
          active={step}
          states={{ upload: step === "review" ? "complete" : "progress", review: step === "review" ? "progress" : "todo" }}
          words={{ complete: "", progress: "", todo: "" }}
          canOpen={(key) => key === "upload" || Boolean(invoice)}
          onSelect={(key) => (key === "upload" ? backToUpload() : setStep(key))}
          label="Add expense request steps"
        />

        {step === "upload" ? (
          <UploadStep partner={partner} reading={reading} error={readError} onFile={read} />
        ) : (
          <div className="space-y-5">
            <InvoiceStrip invoice={{ ...invoice, title: invoice.purpose || "Invoice" }} risk={{ duplicate }} />

            {(reasons.length > 0 || otherIssuer) && (
              <div role="alert" className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
                <p className="flex items-center gap-2 font-bold">
                  <TriangleAlert className="size-4" aria-hidden="true" />
                  Check before submitting
                </p>
                <ul className="list-disc space-y-0.5 ps-6">
                  {reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                  {otherIssuer && (
                    <li>
                      The invoice is issued by {invoice.supplierName || "another company"}, not by {partner.name}. Make
                      sure it belongs to this business partner.
                    </li>
                  )}
                </ul>
              </div>
            )}

            <section className="space-y-4 rounded-xl border border-container-border bg-card p-4 sm:p-5">
              <Group title="Invoice Data">
                <FormGrid>
                  <Locked id="expense-partner" label="Business Partner" value={partner?.name || ""} note="From this page" />
                  <Field
                    id="expense-invoice-date"
                    label="Invoice Date"
                    required
                    error={errors.invoiceDate}
                    note={invoice.invoiceDate ? readNote(invoice.confidence?.date) : MISSING}
                  >
                    <DateField
                      id="expense-invoice-date"
                      required
                      value={invoiceDate}
                      onChange={(event) => {
                        setInvoiceDate(event.target.value);
                        setErrors((prev) => ({ ...prev, invoiceDate: undefined }));
                      }}
                    />
                  </Field>
                  <Field
                    id="expense-invoice-number"
                    label="Invoice Number"
                    required
                    error={errors.invoiceNumber}
                    note={invoice.invoiceNo ? readNote(invoice.confidence?.invoiceNo) : MISSING}
                  >
                    <Input
                      id="expense-invoice-number"
                      required
                      autoComplete="off"
                      value={invoiceNumber}
                      onChange={(event) => {
                        setInvoiceNumber(event.target.value);
                        setErrors((prev) => ({ ...prev, invoiceNumber: undefined }));
                      }}
                      className={cn(!invoiceNumber.trim() && "border-amber-400")}
                    />
                  </Field>
                  <Locked id="expense-invoice-copy" label="Invoice Copy" value={file?.name || invoice.fileName || ""} note="Attached to the request" />
                </FormGrid>
              </Group>

              <Group
                title={
                  <span className="flex flex-wrap items-center gap-3">
                    Expense Details
                    {lines.length === 1 && !isPathComplete(findType(lines[0].typeKey), lines[0].path) && <TypeHint />}
                  </span>
                }
              >
                <div className="space-y-5">
                  {lines.map((line, index) => (
                    <ExpenseLine
                      key={line.id}
                      line={line}
                      index={index}
                      many={lines.length > 1}
                      fromInvoice={index === 0 && lines.length === 1}
                      invoice={invoice}
                      onChange={(changes) => updateLine(line.id, changes)}
                      onRemove={() => setLines((prev) => prev.filter((one) => one.id !== line.id))}
                    />
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setLines((prev) => [...prev, newLine()])}
                  >
                    <Plus aria-hidden="true" />
                    Split into another expense type
                  </Button>
                  {offInvoice && (
                    <p className="flex items-center gap-2 text-sm font-medium text-amber-700">
                      <CircleAlert className="size-4" aria-hidden="true" />
                      The request total ({money(total)}) is not the invoice total ({money(invoice.total)}).
                    </p>
                  )}
                  {errors.lines && (
                    <p className="field-error" role="alert">
                      {errors.lines}
                    </p>
                  )}
                </div>
              </Group>

            </section>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-container-border pt-4">
          {step === "review" && (
            <Button type="button" variant="cancel" onClick={backToUpload} disabled={sending}>
              <ArrowLeft className="rtl:rotate-180" aria-hidden="true" />
              Upload Another Invoice
            </Button>
          )}
          <div className="ms-auto flex items-center gap-3">
            <Button type="button" variant="cancel" onClick={close} disabled={sending}>
              Cancel
            </Button>
            {step === "review" && (
              <Button type="button" variant="navy" onClick={submit} disabled={sending}>
                <Send aria-hidden="true" />
                Submit Request - {money(total)}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Step 1: the business partner it is for, and the invoice going in. */
function UploadStep({ partner, reading, error, onFile }) {
  if (reading) {
    return (
      <section className="flex flex-col items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/40 px-4 py-12 text-center">
        <Loader size={44} label="Reading the invoice" />
        <p className="text-lg font-bold text-primary">AI is reading the invoice...</p>
        <p className="text-sm text-primary/75">
          Reading the invoice number, date, issuer, lines, amount and VAT, and checking it against earlier requests.
        </p>
      </section>
    );
  }
  return (
    <section className="space-y-4 rounded-xl border border-container-border bg-card p-4 sm:p-5">
      <FormGrid>
        <Locked id="expense-partner-upload" label="Business Partner" value={partner?.name || ""} note="The request is raised for this business partner" />
        <FormCell span={4}>
          <FileDrop
            as="div"
            accept=".pdf,.jpg,.jpeg,.png"
            onFiles={(files) => onFile(files[0])}
            label="Upload the invoice"
            className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/30 px-4 py-10 text-center transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            draggingClassName="border-primary bg-blue-50"
          >
            <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-white text-primary shadow-sm">
              <CloudUpload className="size-7" />
            </span>
            <p className="text-lg font-bold text-primary">Upload the invoice</p>
            <p className="max-w-xl text-sm text-primary/75">
              Click here or drop the invoice on this box. The AI reads the invoice number, date, amount and VAT, and
              fills in the expense request for you to review.
            </p>
            <p className="text-xs text-primary/60">PDF, JPG or PNG - up to 10 MB</p>
          </FileDrop>
          {error && (
            <p className="field-error mt-2" role="alert">
              {error}
            </p>
          )}
        </FormCell>
      </FormGrid>
      <p className="flex items-start gap-2 rounded-lg bg-blue-50/60 px-4 py-2.5 text-sm text-primary/80">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        The invoice is checked for duplicates, VAT that does not add up and its age before the request is raised.
      </p>
    </section>
  );
}

/** What no invoice prints, and so is asked for. */
function TypeHint() {
  return (
    <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
      <CircleAlert className="size-3.5" aria-hidden="true" />
      Choose the expense type - it is not printed on the invoice
    </span>
  );
}

/** One row of the expense: what it is (asked - no invoice prints it) and what it cost (read). */
function ExpenseLine({ line, index, many, fromInvoice, invoice, onChange, onRemove }) {
  const type = findType(line.typeKey);
  const classified = isPathComplete(type, line.path);
  const missingAmount = !(Number(line.amountBeforeTax) > 0);
  const read = (value, confidence) => (fromInvoice && value ? readNote(confidence) : undefined);
  return (
    <div className={cn("space-y-3", index > 0 && "border-t border-container-border pt-4")}>
      {many && (
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm text-primary/80">
            <span className="font-semibold text-primary">Row {index + 1}</span>
            {!classified && <TypeHint />}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-destructive"
            onClick={onRemove}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            <span className="sr-only">Remove row {index + 1}</span>
          </Button>
        </div>
      )}
      <FormGrid>
        <ExpenseClassificationPicker types={GENERAL_TYPES} idPrefix={line.id} value={line} onChange={onChange} />
        <Field
          id={"net-" + line.id}
          label={<>Amount Before VAT (<Rial />)</>}
          required
          note={read(line.amountBeforeTax, invoice.confidence?.amount) || (missingAmount ? MISSING : undefined)}
        >
          <Input
            id={"net-" + line.id}
            type="number"
            min="0"
            step="0.001"
            value={line.amountBeforeTax}
            onChange={(event) => onChange({ amountBeforeTax: event.target.value })}
            placeholder="0.000"
            className={cn(missingAmount && "border-amber-400")}
          />
        </Field>
        <Field id={"tax-" + line.id} label={<>VAT Amount (<Rial />)</>} note={read(line.taxAmount, invoice.confidence?.vat)}>
          <Input
            id={"tax-" + line.id}
            type="number"
            min="0"
            step="0.001"
            value={line.taxAmount}
            onChange={(event) => onChange({ taxAmount: event.target.value })}
            placeholder="0.000"
          />
        </Field>
        <Locked id={"total-" + line.id} label={<>Total Amount (<Rial />)</>} value={lineTotal(line).toFixed(3)} />
        <Field
          id={"desc-" + line.id}
          label={"Expense Description / Notes" + (type?.requiresDescription ? " *" : "")}
          note={read(line.description, invoice.confidence?.purpose)}
        >
          <Input
            id={"desc-" + line.id}
            value={line.description}
            onChange={(event) => onChange({ description: event.target.value })}
            placeholder="What is being claimed"
            className={cn(type?.requiresDescription && !line.description.trim() && "border-amber-400")}
          />
        </Field>
      </FormGrid>
    </div>
  );
}
