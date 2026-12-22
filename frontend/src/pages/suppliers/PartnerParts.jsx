import { ChevronDown, CircleCheck, Eye, Info, Loader2, Package, Upload, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import FileDrop from "@/components/shared/FileDrop";
import PhoneInput from "@/components/shared/PhoneInput";
import { RECEIVING_BANKS } from "@/lib/constants";
import { cn } from "@/lib/utils";
import {
  BUSINESS_CATEGORIES,
  COMMUNICATION_LANGUAGES,
  CSR,
  CSR_ENTITY_TYPES,
  GOVERNMENT,
  GOVERNMENT_ENTITIES,
  NOTES_LIMIT,
  PARTNER_TYPES,
  SOURCE_PAPER,
  documentCards,
  partnerType,
} from "./partnerData";

/**
 * The parts Add Business Partner and a partner's own page share: the
 * partner type cards, the Documents step's upload cards and step 2's fields
 * for each kind of partner (the Business Partners sheet).
 */

/** The line of information under the cards, as the sheet draws it. */
export function InfoLine({ children, className }) {
  return (
    <p className={cn("flex items-center gap-3 rounded-lg bg-blue-50/70 px-4 py-2.5 text-sm text-primary", className)}>
      <Info className="size-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {children}
    </p>
  );
}

/** Supplier | Service Provider | CSR Partner | Government, as four radio cards (Part II 10). */
export function PartnerTypeCards({ value, onChange, plural = false, label = "Partner Type", error = "" }) {
  return (
    <div className="space-y-2">
      <p className="text-sm font-bold text-primary">
        {label}
        <span className="ms-0.5 text-red-600">*</span>
      </p>
      <div role="radiogroup" aria-label={label} aria-invalid={error ? true : undefined} className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {PARTNER_TYPES.map((type) => {
          const on = value === type.value;
          const Icon = type.icon;
          return (
            <button
              key={type.value}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(type.value)}
              className={cn(
                "flex items-center gap-4 rounded-xl border px-5 py-3 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                on ? "border-blue-500 bg-blue-50 shadow-sm" : "border-container-border bg-card hover:bg-slate-50"
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-full border-2",
                  on ? "border-blue-600" : "border-slate-300"
                )}
              >
                {on && <span className="size-2.5 rounded-full bg-blue-600" />}
              </span>
              <Icon className="size-9 shrink-0 text-primary" strokeWidth={1.4} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block font-bold text-primary">{plural ? type.plural : type.label}</span>
                <span className="block text-sm text-primary/80">{type.note}</span>
              </span>
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ step 1 */

const sizeText = (bytes) =>
  bytes > 1048576 ? (bytes / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(bytes / 1024)) + " KB";

/**
 * "Required Documents - Suppliers": a card for each paper the type is asked
 * for, its Upload File opening the file picker at once (FileDrop). A paper
 * chosen shows under its card's title, being read, and can be taken off.
 *
 *   papers   [{ id, type, fileName, size, status: "reading" | "ready" | "failed" | "filed" }]
 *   onFiles  (cardType, files)
 *   onRemove (paper) - only for papers not filed yet
 */
export function PartnerDocuments({ type, papers, onFiles, onRemove, error }) {
  const cards = documentCards(type);
  return (
    <section className="space-y-3">
      <h4 className="flex items-center gap-2.5 text-lg font-bold text-primary">
        <Package className="size-6" strokeWidth={1.5} aria-hidden="true" />
        Required Documents – {partnerType(type).plural}
      </h4>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;
          const mine = papers.filter((paper) => paper.type === card.type);
          return (
            <div key={card.type} className="flex flex-col gap-2.5 rounded-xl border border-container-border bg-card p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <p className="flex items-center gap-3 text-sm font-bold text-primary">
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", card.tint)}>
                  <Icon className="size-5" strokeWidth={1.6} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  {card.label}
                  {card.required && <span className="ms-0.5 text-red-600">*</span>}
                </span>
              </p>
              <FileDrop
                accept=".pdf,.jpg,.jpeg,.png"
                multiple
                onFiles={(files) => onFiles(card.type, files)}
                label={"Upload " + card.label}
                className="flex h-9 w-full items-center justify-center gap-2 rounded-md border border-container-border bg-card text-sm font-semibold text-primary transition-colors hover:bg-blue-50/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Upload className="size-4" aria-hidden="true" />
                Upload File
              </FileDrop>
              <p className="text-center text-xs text-primary/70">PDF, JPG, PNG (Max 10 MB)</p>
              {mine.map((paper) => (
                <p key={paper.id} className="flex items-center gap-2 rounded-md bg-slate-50 px-2 py-1.5 text-xs text-primary">
                  {paper.status === "reading" ? (
                    <Loader2 className="size-3.5 shrink-0 animate-spin" aria-label="Reading" />
                  ) : (
                    <CircleCheck className="size-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                  )}
                  <span className="min-w-0 flex-1 truncate" title={paper.fileName}>
                    {paper.fileName}
                  </span>
                  {paper.size ? <span className="shrink-0 text-primary/60">{sizeText(paper.size)}</span> : null}
                  {onRemove && paper.status !== "filed" && (
                    <button
                      type="button"
                      onClick={() => onRemove(paper)}
                      className="shrink-0 rounded p-0.5 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                      <span className="sr-only">Remove {paper.fileName}</span>
                    </button>
                  )}
                </p>
              ))}
            </div>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------ step 2 */

function Field({ label, required, optional, error, children, aside, className }) {
  return (
    <div className={cn("form-field min-w-0 space-y-1.5", className)}>
      <label className="flex items-center gap-1.5 text-sm font-bold text-primary">
        <span>
          {label}
          {optional && " (Optional)"}
          {required && <span className="ms-0.5 text-red-600">*</span>}
        </span>
        {aside}
      </label>
      {children}
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

function Choose({ value, onChange, options, placeholder, invalid, icon: Icon }) {
  return (
    <Select value={value || undefined} onValueChange={onChange}>
      <SelectTrigger aria-invalid={invalid || undefined}>
        <div className="flex min-w-0 items-center gap-2">
          {Icon && <Icon className="size-5 shrink-0 text-primary/70" strokeWidth={1.5} aria-hidden="true" />}
          <SelectValue placeholder={placeholder} />
        </div>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A number with the eye that opens the paper it was read from. */
function WithPaper({ children, paper, onView }) {
  return (
    <div className="flex">
      <div className="min-w-0 flex-1 [&_input]:rounded-e-none">{children}</div>
      <button
        type="button"
        disabled={!paper}
        onClick={() => onView(paper)}
        title={paper ? "View " + paper.fileName : "No document uploaded"}
        className="flex w-11 shrink-0 items-center justify-center rounded-e-field border border-s-0 border-field-border bg-field text-primary transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:text-primary/35"
      >
        <Eye className="size-5" aria-hidden="true" />
        <span className="sr-only">View document</span>
      </button>
    </div>
  );
}

/** Arabic, English or both: "Select language(s)". */
function Languages({ value, onChange, invalid }) {
  const chosen = String(value || "")
    .split(",")
    .map((one) => one.trim())
    .filter(Boolean);
  const toggle = (language, on) => {
    const next = COMMUNICATION_LANGUAGES.filter((one) => (one === language ? on : chosen.includes(one)));
    onChange(next.join(", "));
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-invalid={invalid || undefined}
          className="flex h-[42px] w-full items-center justify-between gap-2 rounded-field border border-field-border bg-field px-3 text-sm transition-colors focus:border-[var(--focus-navy)] focus:shadow-[var(--focus-ring)] focus:outline-none aria-invalid:border-[var(--error-border)]"
        >
          <span className={cn("truncate", !chosen.length && "text-muted-foreground")}>
            {chosen.length ? chosen.join(", ") : "Select language(s)"}
          </span>
          <ChevronDown className="size-4 shrink-0 opacity-60" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)]">
        {COMMUNICATION_LANGUAGES.map((language) => (
          <DropdownMenuCheckboxItem
            key={language}
            checked={chosen.includes(language)}
            onCheckedChange={(on) => toggle(language, on)}
            onSelect={(event) => event.preventDefault()}
          >
            {language}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Step 2's fields, as each type's sheet draws them.
 *
 *   draft, set     the values and how one changes
 *   errors         { field: message }
 *   paperFor       (field) => the paper its eye opens, or null
 *   onViewPaper    (paper)
 */
export function PartnerFields({ draft, set, errors = {}, paperFor = () => null, onViewPaper = () => {} }) {
  const type = draft.partnerType;
  const text = (key, placeholder, extra = {}) => (
    <Input
      value={draft[key]}
      onChange={(e) => set(key, e.target.value)}
      placeholder={placeholder}
      aria-invalid={errors[key] ? true : undefined}
      {...extra}
    />
  );
  const eye = (key, input) =>
    SOURCE_PAPER[key] ? (
      <WithPaper paper={paperFor(key)} onView={onViewPaper}>
        {input}
      </WithPaper>
    ) : (
      input
    );
  const phone = (optional) => (
    <Field label="Phone Number" optional={optional}>
      <PhoneInput
        dialCode={draft.dialCode}
        onDialCode={(value) => set("dialCode", value)}
        value={draft.phone}
        onChange={(e) => set("phone", e.target.value)}
        placeholder="XXXX XXXX"
      />
    </Field>
  );
  const email = (optional) => (
    <Field label="Email Address" optional={optional} error={errors.email}>
      {text("email", "Enter email address", { type: "email" })}
    </Field>
  );
  const bank = (required, optional) => (
    <Field label="Bank Name" required={required} optional={optional} error={errors.bank}>
      <Choose value={draft.bank} onChange={(value) => set("bank", value)} options={RECEIVING_BANKS} placeholder="Select bank" invalid={Boolean(errors.bank)} />
    </Field>
  );
  const notes = (about) => (
    <Field label="Additional Notes (Optional)" error={errors.notes}>
      <div className="relative">
        <Textarea
          value={draft.notes}
          maxLength={NOTES_LIMIT}
          onChange={(e) => set("notes", e.target.value)}
          placeholder={"Enter any additional notes about the " + about + "..."}
          className="pe-20"
        />
        <span className="pointer-events-none absolute bottom-2.5 end-3 text-xs text-primary/70">
          {draft.notes.length} / {NOTES_LIMIT}
        </span>
      </div>
    </Field>
  );

  if (type === CSR) {
    return (
      <div className="space-y-5">
        <div className="grid gap-x-5 gap-y-4 md:grid-cols-2 xl:grid-cols-4">
          <Field label="Type of Entity" required error={errors.category}>
            <Choose value={draft.category} onChange={(value) => set("category", value)} options={CSR_ENTITY_TYPES} placeholder="Select type of entity" invalid={Boolean(errors.category)} />
          </Field>
          <Field label="Partner Name (Beneficiary)" required error={errors.name}>
            {text("name", "e.g. Al Noor Charity Organization")}
          </Field>
          {bank(true)}
          <Field label="Account Holder Name" required error={errors.accountHolderName}>
            {text("accountHolderName", "Enter account holder name")}
          </Field>
          <Field label="Account Number" required error={errors.accountNumber}>
            {text("accountNumber", "Enter account number")}
          </Field>
          <Field label="IBAN Number" error={errors.iban}>
            {text("iban", "Enter IBAN number")}
          </Field>
          {phone(false)}
          {email(false)}
        </div>
        {notes("CSR partner")}
      </div>
    );
  }

  if (type === GOVERNMENT) {
    return (
      <div className="space-y-5">
        <div className="grid gap-x-5 gap-y-4 md:grid-cols-2 xl:grid-cols-4">
          <Field label="Government Entity" required error={errors.name}>
            <Choose
              value={draft.name}
              onChange={(value) => set("name", value)}
              options={draft.name && !GOVERNMENT_ENTITIES.includes(draft.name) ? [draft.name, ...GOVERNMENT_ENTITIES] : GOVERNMENT_ENTITIES}
              placeholder="Select a government entity"
              invalid={Boolean(errors.name)}
              icon={partnerType(GOVERNMENT).icon}
            />
          </Field>
          {bank(false, true)}
          <Field label="Account Number" optional error={errors.accountNumber}>
            {text("accountNumber", "Enter account number")}
          </Field>
          <Field label="IBAN Number" optional error={errors.iban}>
            {text("iban", "Enter IBAN number")}
          </Field>
          <Field label="SWIFT/BIC" optional error={errors.swift}>
            {text("swift", "Enter SWIFT/BIC")}
          </Field>
          {phone(true)}
          {email(true)}
        </div>
        {notes("government entity")}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid gap-x-5 gap-y-4 md:grid-cols-2 xl:grid-cols-4">
        <Field
          label="Business Category"
          required
          error={errors.category}
          aside={
            <span title={partnerType(type).info} className="inline-flex">
              <Info className="size-4 text-primary/70" aria-hidden="true" />
            </span>
          }
        >
          <Choose
            value={draft.category}
            onChange={(value) => set("category", value)}
            options={draft.category && !BUSINESS_CATEGORIES.includes(draft.category) ? [draft.category, ...BUSINESS_CATEGORIES] : BUSINESS_CATEGORIES}
            placeholder="Select business category"
            invalid={Boolean(errors.category)}
          />
        </Field>
        <Field label="Business Partner Name" required error={errors.name}>
          {text("name", "e.g. Waleed LLC")}
        </Field>
        <Field label="Commercial Registration (CR)" error={errors.commercialRegistration}>
          {eye("commercialRegistration", text("commercialRegistration", "Enter CR number (if applicable)"))}
        </Field>
        <Field label="Tax Identification Number (TIN)" error={errors.taxIdentificationNumber}>
          {eye("taxIdentificationNumber", text("taxIdentificationNumber", "Enter TIN (if applicable)"))}
        </Field>
        <Field label="VAT Certificate Number" error={errors.vatNumber}>
          {eye("vatNumber", text("vatNumber", "Enter VAT number (if registered)"))}
        </Field>
        {bank(true)}
        <Field label="Account Number" required error={errors.accountNumber}>
          {eye("accountNumber", text("accountNumber", "Enter account number"))}
        </Field>
        <Field label="IBAN Number" required error={errors.iban}>
          {eye("iban", text("iban", "Enter IBAN number"))}
        </Field>
        <Field label="SWIFT/BIC" error={errors.swift}>
          {eye("swift", text("swift", "Enter SWIFT/BIC (optional)"))}
        </Field>
        <Field label="Account Holder Name" required error={errors.accountHolderName}>
          {text("accountHolderName", "Enter account holder name")}
        </Field>
        <Field label="Communication Language" required error={errors.communicationLanguage}>
          <Languages value={draft.communicationLanguage} onChange={(value) => set("communicationLanguage", value)} invalid={Boolean(errors.communicationLanguage)} />
        </Field>
        {phone(false)}
        {email(false)}
      </div>
      {notes("business partner")}
    </div>
  );
}
