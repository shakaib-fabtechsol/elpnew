import {
  BadgeCheck,
  Building2,
  CalendarDays,
  CircleCheck,
  CloudUpload,
  FileText,
  Layers,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  UserRound,
  X,
} from "lucide-react";
import { Loader } from "@/components/shared/Loader";
import FileDrop from "@/components/shared/FileDrop";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { amountValue } from "@/lib/money";
import { Rial } from "@/components/shared/Rial";
import { longDate } from "./AdvanceSalarySection";

/** Green when nothing is wrong with the invoice, red when something is. */
export function RiskBadge({ level, className }) {
  const safe = level !== "high";
  const Icon = safe ? ShieldCheck : ShieldAlert;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold",
        safe ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700",
        className
      )}
    >
      <Icon className="size-4" aria-hidden="true" />
      {safe ? "Low Risk - Invoice appears valid" : "High Risk - Review required"}
    </span>
  );
}

/** One read field, with how sure the reading is of it. */
function Read({ label, value, confidence, children }) {
  return (
    <div className="min-w-0">
      <p className="flex items-center gap-2 text-xs text-primary/70">
        {label}
        {confidence ? (
          <span className="rounded bg-blue-50 px-1.5 text-[10px] font-semibold text-primary/80">
            {confidence}%
          </span>
        ) : null}
      </p>
      <p className="mt-0.5 truncate font-semibold text-primary" title={typeof value === "string" ? value : undefined}>
        {value || "-"}
      </p>
      {children}
    </div>
  );
}

/** One fact of an invoice strip: its mark, its label, and the value under it. */
function StripFact({ icon: Icon, label, children, tone = "blue", grow = false }) {
  // Only a name gives way when the row is tight; a date, number or amount never does.
  return (
    <div className={cn("flex items-start gap-2 px-2.5 py-1 first:ps-0", grow ? "min-w-[150px] flex-1" : "shrink-0")}>
      {Icon && (
        <Icon
          className={cn("mt-0.5 size-5 shrink-0", tone === "red" ? "text-red-700" : "text-primary/80")}
          strokeWidth={1.6}
          aria-hidden="true"
        />
      )}
      <div className="min-w-0">
        <dt className="whitespace-nowrap text-xs text-primary/70">{label}</dt>
        <dd className={cn("numeric-value text-sm font-bold text-primary", grow ? "truncate" : "whitespace-nowrap")}>{children}</dd>
      </div>
    </div>
  );
}

/** The document mark with a tick (read) or an exclamation (duplicate). */
function InvoiceMark({ duplicate }) {
  const Badge = duplicate ? TriangleAlert : CircleCheck;
  return (
    <span aria-hidden="true" className="relative shrink-0">
      <FileText className={cn("size-10", duplicate ? "text-red-600" : "text-blue-600")} strokeWidth={1.4} />
      <Badge
        className={cn(
          "absolute -bottom-1 -end-1 size-5 rounded-full p-0.5 text-white",
          duplicate ? "bg-red-600" : "bg-emerald-600"
        )}
        strokeWidth={2.5}
      />
    </span>
  );
}

const omrText = (value) => (value != null ? "OMR " + amountValue(value) : "-");

/**
 * An uploaded invoice as the client's design shows it, on any request: what
 * it is, who issued it, its date and number, the amount before VAT, the VAT
 * and the total - and, when it was claimed before, the red "Duplicate
 * Invoice" strip with the earlier claim's details at once.
 */
export function InvoiceStrip({ invoice, risk }) {
  const rate = invoice.subtotal ? Math.round((invoice.vat / invoice.subtotal) * 100) : 0;
  const duplicate = risk?.duplicate;
  return (
    <div className="space-y-3">
      <section
        aria-label="Uploaded invoice"
        className="flex flex-wrap items-center gap-y-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3"
      >
        <div className="flex min-w-[200px] items-start gap-3 pe-3 xl:w-[210px] xl:min-w-0 xl:shrink-0">
          <InvoiceMark />
          <div className="min-w-0">
            <p className="truncate font-bold text-blue-800">{invoice.title || "Invoice"}</p>
            {invoice.purpose && invoice.purpose !== invoice.title && (
              <p className="line-clamp-2 text-xs text-primary/80">{invoice.purpose}</p>
            )}
          </div>
        </div>
        <dl className="flex min-w-0 flex-1 flex-wrap items-center divide-x divide-container-border rtl:divide-x-reverse">
          <StripFact icon={UserRound} grow label="Invoice Issuer:">{invoice.supplierName || "-"}</StripFact>
          <StripFact icon={CalendarDays} label="Invoice Date:">{longDate(invoice.invoiceDate) || "-"}</StripFact>
          <StripFact icon={FileText} label="Invoice No.:">{invoice.invoiceNo || "-"}</StripFact>
          <StripFact label="Amount (Excl. VAT)">{omrText(invoice.subtotal)}</StripFact>
          <StripFact label={"VAT (" + rate + "%)"}>{omrText(invoice.vat)}</StripFact>
        </dl>
        <div className="ms-auto flex shrink-0 items-center gap-2 rounded-lg bg-blue-100/80 px-3 py-2">
          <Layers className="size-5 text-primary" strokeWidth={1.6} aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-primary">Total Amount</p>
            <p className="numeric-value text-base font-extrabold text-blue-800">{omrText(invoice.total)}</p>
          </div>
        </div>
      </section>

      {duplicate && (
        <section
          role="alert"
          aria-label="Duplicate invoice"
          className="flex flex-wrap items-center gap-y-3 rounded-xl border border-red-200 bg-red-50 p-3"
        >
          <div className="flex min-w-[200px] items-start gap-3 pe-3 xl:w-[210px] xl:min-w-0 xl:shrink-0">
            <InvoiceMark duplicate />
            <div className="min-w-0">
              <p className="font-bold text-red-700">Duplicate Invoice</p>
              <p className="text-xs text-red-900/80">
                This invoice (No. {duplicate.invoiceNo || invoice.invoiceNo}) was already submitted
                {duplicate.submittedOn ? " on " + longDate(duplicate.submittedOn) : ""}
                {duplicate.employee ? " by " + duplicate.employee : ""}
                {duplicate.requestNo ? " (" + duplicate.requestNo + ")" : ""}.
              </p>
            </div>
          </div>
          <dl className="flex min-w-0 flex-1 flex-wrap items-center divide-x divide-red-200 rtl:divide-x-reverse">
            <StripFact icon={UserRound} tone="red" grow label="Invoice Issuer:">{duplicate.supplierName || invoice.supplierName || "-"}</StripFact>
            <StripFact icon={CalendarDays} tone="red" label="Invoice Date:">{longDate(duplicate.invoiceDate || invoice.invoiceDate) || "-"}</StripFact>
            <StripFact icon={FileText} tone="red" label="Invoice No.:">{duplicate.invoiceNo || invoice.invoiceNo}</StripFact>
            <StripFact icon={Layers} tone="red" label="Amount:">{omrText(duplicate.total ?? invoice.total)}</StripFact>
          </dl>
        </section>
      )}
    </div>
  );
}

/**
 * What the AI read off the invoice and what it found, as one card. Shown to
 * the employee before they submit, and to management when they decide - so
 * a duplicate or a repeated claim is the first thing management sees.
 */
export function InvoiceAnalysis({ invoice, risk, title = "AI Invoice Analysis", onClear }) {
  const supplierKnown = Boolean(risk?.supplier);
  return (
    <section
      className={cn(
        "space-y-4 rounded-xl border p-4 sm:p-5",
        risk?.level === "high" ? "border-red-200 bg-red-50/30" : "border-green-200 bg-green-50/20"
      )}
    >
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden="true" className="flex size-10 items-center justify-center rounded-lg bg-blue-50 text-primary">
          <Sparkles className="size-5" />
        </span>
        <div className="min-w-0">
          <h3 className="text-lg font-bold text-primary">{title}</h3>
          {invoice.fileName && (
            <p className="flex items-center gap-1.5 text-xs text-primary/70">
              <FileText className="size-3.5" aria-hidden="true" />
              {invoice.fileName}
            </p>
          )}
        </div>
        <RiskBadge level={risk?.level} className="ms-auto" />
        {onClear && (
          <button
            type="button"
            onClick={onClear}
            className="rounded-md p-1 text-primary/70 hover:bg-menu-hover hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            title="Remove and upload another invoice"
          >
            <X className="size-5" aria-hidden="true" />
            <span className="sr-only">Remove and upload another invoice</span>
          </button>
        )}
      </div>

      {/* What management must see first: why the invoice is not safe. */}
      {risk?.reasons?.length > 0 && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <p className="flex items-center gap-2 text-sm font-bold text-red-700">
            <TriangleAlert className="size-4" aria-hidden="true" />
            Management alert
          </p>
          <ul className="mt-1 list-disc space-y-0.5 ps-6 text-sm text-red-700">
            {risk.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 rounded-lg bg-white px-4 py-3 sm:grid-cols-2 lg:grid-cols-4">
        <Read label="Invoice No." value={invoice.invoiceNo} confidence={invoice.confidence?.invoiceNo} />
        <Read label="Invoice Date" value={invoice.invoiceDate ? longDate(invoice.invoiceDate) : "-"} confidence={invoice.confidence?.date} />
        <Read label="Supplier" value={invoice.supplierName} confidence={invoice.confidence?.supplier}>
          <span
            className={cn(
              "mt-1 inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold",
              supplierKnown ? "bg-green-50 text-green-800" : "bg-blue-50 text-primary"
            )}
          >
            {supplierKnown ? (
              <>
                <BadgeCheck className="size-3" aria-hidden="true" />
                Registered {risk.supplier.supplierId}
              </>
            ) : (
              <>
                <Building2 className="size-3" aria-hidden="true" />
                New supplier
              </>
            )}
          </span>
        </Read>
        <Read label="Supplier VAT No." value={invoice.supplierVat} />
        <div className="sm:col-span-2 lg:col-span-4">
          <Read label="Purpose" value={invoice.purpose} confidence={invoice.confidence?.purpose} />
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-white">
        <table className="sheet-table w-full min-w-[520px] text-sm">
          <thead className="bg-table-head text-xs font-semibold text-primary">
            <tr>
              <th className="px-3 py-2 text-start">Item</th>
              <th className="px-3 py-2 text-end">Qty</th>
              <th className="px-3 py-2 text-end">Amount (OMR)</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item) => (
              <tr key={item.name} className="border-t">
                <td className="px-3 py-2 text-primary">{item.name}</td>
                <td className="px-3 py-2 text-end text-primary">{item.quantity}</td>
                <td className="px-3 py-2 text-end text-primary">{amountValue(item.amount * item.quantity)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t text-primary">
            <tr>
              <td colSpan={2} className="px-3 py-1.5 text-end text-xs">Subtotal</td>
              <td className="px-3 py-1.5 text-end font-semibold">{amountValue(invoice.subtotal)}</td>
            </tr>
            <tr>
              <td colSpan={2} className="px-3 py-1.5 text-end text-xs">
                VAT ({invoice.subtotal ? Math.round((invoice.vat / invoice.subtotal) * 100) : 0}%)
                {invoice.vat === 0 && " - zero-rated"}
              </td>
              <td className="px-3 py-1.5 text-end font-semibold">{amountValue(invoice.vat)}</td>
            </tr>
            <tr className="bg-blue-50/50">
              <td colSpan={2} className="px-3 py-2 text-end text-sm font-bold">Invoice Total</td>
              <td className="px-3 py-2 text-end text-base font-bold">
                {amountValue(invoice.total)} <Rial className="text-xs font-normal" />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {risk?.notes?.length > 0 && (
        <ul className="space-y-1 text-sm text-primary/80">
          {risk.notes.map((note) => (
            <li key={note} className="flex items-start gap-2">
              <Building2 className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
              {note}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The first step of a request made on an invoice: the invoice goes in, and
 * the AI reads it before anything else is asked.
 */
export default function InvoiceIntake({ invoice, risk, analyzing, onPick, onClear }) {

  if (analyzing) {
    return (
      <section className="flex flex-col items-center gap-3 rounded-xl border border-blue-100 bg-blue-50/40 px-4 py-12 text-center">
        <Loader size={44} label="Analyzing the invoice" />
        <p className="text-lg font-bold text-primary">AI is analyzing the invoice...</p>
        <p className="text-sm text-primary/75">
          Reading the invoice number, supplier, purpose, amount and VAT, and checking it against earlier claims.
        </p>
      </section>
    );
  }

  if (invoice) return <InvoiceAnalysis invoice={invoice} risk={risk} onClear={onClear} />;

  const take = (file) => file && onPick(file);
  return (
    <section className="space-y-3">
      {/* The whole zone opens the file picker, and takes a file dropped on it. */}
      <FileDrop
        as="div"
        accept=".pdf,.jpg,.jpeg,.png"
        onFiles={(files) => take(files[0])}
        label="Upload the invoice"
        className="flex cursor-pointer flex-col items-center gap-3 rounded-xl border-2 border-dashed border-blue-200 bg-blue-50/30 px-4 py-10 text-center transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        draggingClassName="border-primary bg-blue-50"
      >
        <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-full bg-white text-primary shadow-sm">
          <CloudUpload className="size-7" />
        </span>
        <p className="text-lg font-bold text-primary">Upload the invoice</p>
        <p className="max-w-xl text-sm text-primary/75">
          Click here or drop the invoice on this box. The AI reads the invoice number, supplier, purpose,
          amount and VAT, and fills in the request for you.
        </p>
        <p className="text-xs text-primary/60">PDF, JPG or PNG - up to 10 MB</p>
      </FileDrop>
      <p className="flex items-start gap-2 rounded-lg bg-blue-50/60 px-4 py-2.5 text-sm text-primary/80">
        <Sparkles className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
        The invoice is checked for duplicates and repeated claims, and given a risk rating before the request is
        created. A supplier that is not registered yet is added automatically with its VAT number.
      </p>
    </section>
  );
}
