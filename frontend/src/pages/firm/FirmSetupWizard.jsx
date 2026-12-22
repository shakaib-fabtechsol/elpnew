import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  FileText,
  ImageIcon,
  Info,
  Mail,
  Network,
  Palette,
  Phone,
  Plus,
  Scale,
  Sparkles,
  Upload,
  Users,
  WandSparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import StepTracker from "@/components/shared/StepTracker";
import FileDrop from "@/components/shared/FileDrop";
import DateField from "@/components/shared/DateField";
import SearchableSelect from "@/components/shared/SearchableSelect";
import { Loader } from "@/components/shared/Loader";
import { viewDocument } from "@/lib/api/modules/documents";
import { isCurrent } from "@/lib/documentVersions";
import { DocumentVersions } from "@/components/shared/DocumentVersions";
import { firmProfileApi } from "@/lib/api/modules/firmProfile";
import { notify } from "@/lib/api/notice";
import { NATIONALITIES } from "@/lib/constants";
import { useFirm } from "@/lib/firm/context";
import { cn } from "@/lib/utils";
import WorkflowModal, { WorkflowCancel } from "@/components/shared/WorkflowModal";

/**
 * Setting up or editing the Firm Profile - the client's Company File sheets
 * 1 to 4, three steps saved together on Finish:
 *
 *   1 Documents            the company type, and the firm's papers - each
 *                          card opens the file picker at once; a CR, the
 *                          Ministry of Justice licence and the Chamber, tax
 *                          and VAT certificates are read into step 2
 *   2 Company & Partners   the firm's details, then its owner (a law firm)
 *                          or partners (a company) with their shares
 *   3 Branches             the offices it works from
 */

const STEPS = [
  { key: "documents", label: "Documents", icon: FileText, note: "Upload and manage company or law firm documents" },
  { key: "company", label: "Company & Partners", icon: Building2, note: "Manage company or law firm information and related details" },
  { key: "branches", label: "Branches", icon: Network, note: "Add and manage branch information for all locations" },
];
// The track names each step by what it holds, not by a state word.
const NO_WORDS = { complete: "", progress: "", todo: "" };

const TYPES = [
  { value: "Law Firm", label: "Law Firm (Legal Office)", icon: Scale },
  { value: "Company", label: "Company", icon: Building2 },
];

/** The Documents step's cards, and what each one is read into. */
const CARDS = [
  { key: "logo", label: "Company Logo", icon: ImageIcon, info: "The firm's logo, as a JPG or PNG image." },
  { key: "moa", label: "Memorandum of Association", icon: FileText, info: "The firm's founding agreement, kept on file." },
  { key: "cr", label: "Commercial Registration (CR)", icon: FileText, info: "Read into the CR number and expiry, the firm's names, phone and email.", reads: true },
  { key: "moj", label: "Ministry of Justice License", icon: FileText, info: "Read into the Ministry of Justice licence number and expiry.", reads: true },
  { key: "chamber", label: "Chamber of Commerce Certificate", icon: FileText, info: "Read into the Chamber of Commerce number and expiry.", reads: true },
  { key: "tax", label: "Tax Registration Certificate", icon: FileText, info: "Read into the tax registration number and expiry.", reads: true },
  { key: "vat", label: "VAT Registration Certificate", icon: FileText, info: "Read into the VAT registration number and expiry.", reads: true },
  { key: "other", label: "Other Documents", icon: FileText, info: "Any other paper of the firm's. Several can be added." },
];

const LOGO_CARD = CARDS.find((card) => card.key === "logo");

/** Firm Branding's names; the legal name each falls back to is its placeholder. */
const BRAND_FIELDS = [
  { key: "displayNameEn", label: "Firm Display Name – English", legal: "nameEn" },
  { key: "displayNameAr", label: "Firm Display Name – Arabic", legal: "nameAr", dir: "rtl" },
];

/** Step 2's fields, in the sheet's order. `paper` is the card the eye opens. */
const FIELDS = [
  { key: "nameEn", label: "Law Firm Name (English)" },
  { key: "tradeName", label: "Trade Name" },
  { key: "nameAr", label: "Law Firm Name (Arabic)", dir: "rtl" },
  { key: "mojLicenseNo", label: "Ministry of Justice License No.", paper: "moj" },
  { key: "mojLicenseExpiry", label: "License Expiry Date", date: true },
  { key: "mainPhone", label: "Main Phone Number", required: true, icon: Phone },
  { key: "mainEmail", label: "Main Email Address", required: true, icon: Mail, type: "email" },
  { key: "crNumber", label: "Commercial Registration No. (CR)", paper: "cr" },
  { key: "crExpiry", label: "CR Expiry Date", date: true },
  { key: "taxRegistrationNo", label: "Tax Registration No.", paper: "tax" },
  { key: "taxExpiry", label: "Tax Certificate Expiry Date", date: true },
  { key: "vatRegistrationNo", label: "VAT Registration No.", paper: "vat" },
  { key: "vatExpiry", label: "VAT Certificate Expiry Date", date: true },
  { key: "chamberNo", label: "Chamber of Commerce No.", paper: "chamber" },
  { key: "chamberExpiry", label: "Chamber Certificate Expiry Date", date: true },
];
const FIELD_LABEL = Object.fromEntries(FIELDS.map((f) => [f.key, f.label]));

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const percent = (value) => (Number(value) || 0).toFixed(2) + "%";

const EMPTY_PARTNER = { name: "", nationality: "", idNumber: "", ownershipPercent: "", active: true };
const EMPTY_BRANCH = { name: "", manager: "", location: "", phone: "+968 ", email: "", active: true };

export default function FirmSetupWizard({ onClose }) {
  const firm = useFirm();
  const [step, setStep] = useState("documents");
  const [done, setDone] = useState(() => new Set());
  const [values, setValues] = useState(() => ({ ...firm.firmInfo }));
  const valuesRef = useRef(values);
  const readFrom = useRef({});
  const [partners, setPartners] = useState(() => firm.partners.map((p) => ({ ...p })));
  const [branches, setBranches] = useState(() => firm.branches.map((b) => ({ ...b })));
  // Papers chosen here, filed on Finish: { id, type, file, url, status }.
  const [papers, setPapers] = useState([]);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [partnerDraft, setPartnerDraft] = useState(null);
  const [branchDraft, setBranchDraft] = useState(null);

  const set = (key, value) => {
    valuesRef.current = { ...valuesRef.current, [key]: value };
    delete readFrom.current[key];
    setValues(valuesRef.current);
  };

  const owner = values.companyType === "Law Firm";
  const people = owner ? "Owner" : "Partners";
  const person = owner ? "Owner" : "Partner";

  /* ------------------------------------------------------------ papers */

  // The papers on a card: the ones chosen now, else the one already filed.
  const papersOn = (type) => {
    const fresh = papers.filter((p) => p.type === type);
    // The current copies; the ones they replaced are under Versions (Part II 9).
    const filed = firm.firmDocuments.filter((d) => d.type === type && isCurrent(d));
    if (type === "other") return [...filed, ...fresh];
    return fresh.length ? fresh.slice(-1) : filed;
  };
  const openPaper = (paper) => viewDocument(paper.url ? { fileUrl: paper.url, fileName: paper.fileName } : paper);

  // A value read off a paper goes into an empty field, or over one read
  // before - never over what somebody typed.
  const applyReading = (fields, fileName) => {
    const next = { ...valuesRef.current };
    const changed = [];
    Object.entries(fields || {}).forEach(([key, read]) => {
      if (!(key in FIELD_LABEL) || read?.value === undefined || read.value === null || read.value === "") return;
      if (!next[key] || readFrom.current[key]) {
        next[key] = read.value;
        readFrom.current[key] = fileName;
        changed.push(key);
      }
    });
    valuesRef.current = next;
    setValues(next);
    return changed;
  };

  const take = async (files, card) => {
    for (const file of files) {
      const image = /\.(jpe?g|png)$/i.test(file.name);
      if (!(card.key === "logo" ? image : image || /\.pdf$/i.test(file.name)) || file.size > 10 * 1024 * 1024) {
        notify(file.name + ": only " + (card.key === "logo" ? "JPG or PNG images" : "PDF, JPG, JPEG or PNG files") + " up to 10 MB can be uploaded.");
        continue;
      }
      const id = "p" + Math.random().toString(36).slice(2);
      const entry = { id, type: card.key, file, url: URL.createObjectURL(file), fileName: file.name, status: card.reads ? "reading" : "ready" };
      setPapers((prev) => [...(card.key === "other" ? prev : prev.filter((p) => p.type !== card.key)), entry]);
      if (!card.reads) continue;
      try {
        const read = await firmProfileApi.readPaper(file, card.key);
        const changed = applyReading(read.fields, file.name);
        if (changed.length) notify("Read from " + file.name + ": " + changed.map((key) => FIELD_LABEL[key]).join(", ") + ".", "success");
      } catch (error) {
        notify(error?.message || "The document could not be read. Fill the fields in by hand.", "warning");
      } finally {
        setPapers((prev) => prev.map((p) => (p.id === id ? { ...p, status: "ready" } : p)));
      }
    }
  };

  /* ------------------------------------------------------------ steps */

  const missing = () => {
    const out = {};
    if (!String(values.mainPhone || "").replace(/[+\s]/g, "").replace(/^968$/, "")) out.mainPhone = "Enter the main phone number.";
    if (!values.mainEmail) out.mainEmail = "Enter the main email address.";
    else if (!EMAIL.test(values.mainEmail)) out.mainEmail = "Enter a valid email address.";
    return out;
  };
  const errors = tried ? missing() : {};
  const total = partners.reduce((sum, p) => sum + (Number(p.ownershipPercent) || 0), 0);

  const go = (next) => {
    if (step === "company" && STEPS.findIndex((s) => s.key === next) > 1) {
      setTried(true);
      if (Object.keys(missing()).length) return;
      if (total > 100.001) {
        notify("The ownership percentages come to " + percent(total) + ". Together they cannot exceed 100%.");
        return;
      }
    }
    setDone((prev) => {
      const after = new Set(prev);
      STEPS.slice(0, STEPS.findIndex((s) => s.key === next)).forEach((s) => after.add(s.key));
      return after;
    });
    setStep(next);
  };

  const states = Object.fromEntries(STEPS.map((s) => [s.key, s.key === step ? "progress" : done.has(s.key) ? "complete" : "todo"]));
  const index = STEPS.findIndex((s) => s.key === step);

  const finish = async () => {
    setTried(true);
    if (Object.keys(missing()).length) {
      setStep("company");
      return;
    }
    setSaving(true);
    const saved = await firm.saveFirmProfile(values, partners, branches);
    if (saved) {
      for (const paper of papers) {
        try {
          firm.addFirmDocument(await firmProfileApi.uploadDocument(paper.type, paper.file));
        } catch (error) {
          notify(paper.fileName + ": " + (error?.message || "the document could not be filed."));
        }
      }
      notify("The Firm Profile has been saved.", "success");
      onClose();
    }
    setSaving(false);
  };

  /* ------------------------------------------------------------ dialogs */

  const savePartner = () => {
    const draft = partnerDraft;
    if (!draft.name.trim() || draft.ownershipPercent === "" || Number(draft.ownershipPercent) < 0 || Number(draft.ownershipPercent) > 100) {
      setPartnerDraft({ ...draft, tried: true });
      return;
    }
    const row = { ...draft, name: draft.name.trim(), ownershipPercent: Number(draft.ownershipPercent) };
    delete row.tried;
    delete row.index;
    setPartners((prev) => (draft.index === undefined ? [...prev, row] : prev.map((p, i) => (i === draft.index ? row : p))));
    setPartnerDraft(null);
  };

  const saveBranch = () => {
    const draft = branchDraft;
    if (!draft.name.trim() || (draft.email && !EMAIL.test(draft.email))) {
      setBranchDraft({ ...draft, tried: true });
      return;
    }
    const row = { ...draft, name: draft.name.trim(), address: draft.location };
    delete row.tried;
    delete row.index;
    setBranches((prev) => (draft.index === undefined ? [...prev, row] : prev.map((b, i) => (i === draft.index ? row : b))));
    setBranchDraft(null);
  };

  return (
    <div className="space-y-4">
      <StepTracker
        steps={STEPS}
        active={step}
        states={states}
        words={NO_WORDS}
        onSelect={(key) => (STEPS.findIndex((s) => s.key === key) <= index ? setStep(key) : go(key))}
        label="Firm Profile steps"
      />

      {/* ------------------------------------------------ 1. documents */}
      {step === "documents" && (
        <>
          <section className="flex flex-wrap items-center gap-x-10 gap-y-3 rounded-xl border border-container-border bg-card p-4 sm:p-6">
            <span className="text-base font-bold text-primary">
              Company Type<span className="ms-0.5 text-red-600">*</span>
            </span>
            <div role="radiogroup" aria-label="Company Type" className="flex flex-wrap gap-4">
              {TYPES.map((type) => {
                const on = values.companyType === type.value;
                const Icon = type.icon;
                return (
                  <button
                    key={type.value}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => set("companyType", type.value)}
                    className={cn(
                      "inline-flex min-w-64 items-center gap-3 rounded-xl border px-5 py-3.5 text-sm font-semibold text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      on ? "border-primary bg-[#EDF5FC]" : "border-container-border bg-card hover:bg-slate-50"
                    )}
                  >
                    <span aria-hidden="true" className={cn("flex size-[18px] items-center justify-center rounded-full border-2", on ? "border-primary" : "border-slate-300")}>
                      {on && <span className="size-2 rounded-full bg-primary" />}
                    </span>
                    <Icon className="size-6" strokeWidth={1.5} aria-hidden="true" />
                    {type.label}
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-4 rounded-xl border border-container-border bg-card p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="flex items-center gap-3 text-xl font-bold text-primary">
                <Upload className="size-6" strokeWidth={1.6} aria-hidden="true" />
                Upload Documents
              </h3>
              <p className="flex items-center gap-2 text-sm text-primary/80">
                <Sparkles className="size-4 text-primary" aria-hidden="true" />
                AI will read the documents and automatically extract the company information in the next step.
              </p>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {CARDS.map((card) => {
                const Icon = card.icon;
                const on = papersOn(card.key);
                const reading = papers.some((p) => p.type === card.key && p.status === "reading");
                return (
                  <div key={card.key} className="space-y-3 rounded-xl border border-container-border bg-card p-4">
                    <div className="flex items-start gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-primary">
                        <Icon className="size-5" strokeWidth={1.5} aria-hidden="true" />
                      </span>
                      <span className="min-w-0 flex-1 pt-0.5 text-sm font-bold leading-tight text-primary">{card.label}</span>
                      <span title={card.info} className="text-primary/60">
                        <Info className="size-4" aria-hidden="true" />
                        <span className="sr-only">{card.info}</span>
                      </span>
                    </div>
                    <FileDrop
                      accept={card.key === "logo" ? ".jpg,.jpeg,.png" : ".pdf,.jpg,.jpeg,.png"}
                      multiple={card.key === "other"}
                      onFiles={(files) => take(files, card)}
                      label={"Upload " + card.label}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 text-sm font-medium text-primary transition-colors hover:border-primary/50 hover:bg-[#EDF5FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {reading ? <Loader size={16} label="Reading" /> : <Upload className="size-4" aria-hidden="true" />}
                      {reading ? "Reading…" : "Upload File"}
                    </FileDrop>
                    {on.map((paper) => (
                      <div key={paper.id} className="space-y-1">
                        <button
                          type="button"
                          onClick={() => openPaper(paper)}
                          className="flex w-full items-center gap-1.5 text-start text-xs text-emerald-700 hover:underline"
                        >
                          <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">{paper.fileName}</span>
                        </button>
                        {/* A filed paper's earlier copies, kept when it was replaced. */}
                        {!paper.file && <DocumentVersions paper={paper} papers={firm.firmDocuments} label={card.label} />}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* ------------------------------------------------ 2. company & partners */}
      {step === "company" && (
        <section className="space-y-6 rounded-xl border border-container-border bg-card p-4 sm:p-6">
          <div className="space-y-4">
            <StepTitle title="Company Information" note="Company information is extracted from the uploaded documents. You can review and edit it." />
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
              {FIELDS.map((field) => {
                const paper = field.paper && papersOn(field.paper).slice(-1)[0];
                const Icon = field.icon;
                return (
                  <div key={field.key} className="min-w-0 space-y-1.5">
                    <label htmlFor={"firm-" + field.key} className="block text-sm font-semibold text-primary">
                      {field.label}
                      {field.required && <span className="ms-0.5 text-red-600">*</span>}
                    </label>
                    {field.date ? (
                      <DateField id={"firm-" + field.key} value={values[field.key] || ""} onChange={(e) => set(field.key, e.target.value)} />
                    ) : (
                      <div className="relative">
                        {Icon && <Icon className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-primary/70" aria-hidden="true" />}
                        <Input
                          id={"firm-" + field.key}
                          type={field.type || "text"}
                          dir={field.dir}
                          value={values[field.key] || ""}
                          onChange={(e) => set(field.key, e.target.value)}
                          aria-invalid={Boolean(errors[field.key]) || undefined}
                          className={cn(Icon && "ps-9", field.paper && "pe-10")}
                        />
                        {field.paper && (
                          <button
                            type="button"
                            disabled={!paper}
                            onClick={() => openPaper(paper)}
                            title={paper ? "View the document" : "No document uploaded"}
                            className="absolute end-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-md border-s border-container-border text-primary hover:bg-menu-hover disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Eye className="size-4" aria-hidden="true" />
                            <span className="sr-only">{paper ? "View the document" : "No document uploaded"}</span>
                          </button>
                        )}
                      </div>
                    )}
                    {readFrom.current[field.key] && <p className="text-xs text-primary/60">Read from {readFrom.current[field.key]}</p>}
                    {errors[field.key] && (
                      <p role="alert" className="field-error">
                        {errors[field.key]}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Firm Branding (Part II 11): what the firm's workspace shows in
              its header - SADEED Logo | Firm Logo | Firm Display Name. The
              display name may differ from the legal name above, which is
              shown when it is left empty. The logo is the same paper as the
              Documents step's Company Logo card: one logo, wherever it is
              uploaded from. */}
          <div className="space-y-4 border-t border-container-border pt-5">
            <h3 className="flex items-center gap-3 text-xl font-bold text-primary">
              <Palette className="size-6" strokeWidth={1.6} aria-hidden="true" />
              Firm Branding
            </h3>
            <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
              <div className="min-w-0 space-y-1.5">
                <span className="block text-sm font-semibold text-primary">Firm Logo</span>
                <FileDrop
                  accept=".jpg,.jpeg,.png"
                  onFiles={(files) => take(files, LOGO_CARD)}
                  label="Upload Firm Logo"
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 text-sm font-medium text-primary transition-colors hover:border-primary/50 hover:bg-[#EDF5FC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Upload className="size-4" aria-hidden="true" />
                  {papersOn("logo").length ? "Replace Logo" : "Upload Logo"}
                </FileDrop>
                {papersOn("logo").map((paper) => (
                  <button
                    key={paper.id}
                    type="button"
                    onClick={() => openPaper(paper)}
                    className="flex w-full items-center gap-1.5 text-start text-xs text-emerald-700 hover:underline"
                  >
                    <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{paper.fileName}</span>
                  </button>
                ))}
              </div>
              {BRAND_FIELDS.map((field) => (
                <div key={field.key} className="min-w-0 space-y-1.5">
                  <label htmlFor={"firm-" + field.key} className="block text-sm font-semibold text-primary">
                    {field.label}
                  </label>
                  <Input
                    id={"firm-" + field.key}
                    dir={field.dir}
                    value={values[field.key] || ""}
                    placeholder={values[field.legal] || ""}
                    onChange={(e) => set(field.key, e.target.value)}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3 border-t border-container-border pt-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="flex items-center gap-3 text-xl font-bold text-primary">
                <Users className="size-6" strokeWidth={1.6} aria-hidden="true" />
                {people}
              </h3>
              <Button type="button" variant="add" onClick={() => setPartnerDraft({ ...EMPTY_PARTNER })}>
                <Plus className="size-4" aria-hidden="true" />
                Add {person}
              </Button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-container-border">
              <table className="sheet-table w-full text-sm">
                <thead>
                  <tr>
                    <th>{person} Name</th>
                    <th>Nationality</th>
                    <th>ID / Passport No.</th>
                    <th>Ownership Percentage (of Share Capital)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {partners.length ? (
                    partners.map((p, i) => (
                      <tr key={p.id || "new" + i}>
                        <td>
                          <button type="button" onClick={() => setPartnerDraft({ ...p, index: i })} className="font-medium text-primary underline underline-offset-2 hover:opacity-80">
                            {p.name}
                          </button>
                        </td>
                        <td>{p.nationality || "–"}</td>
                        <td className="numeric-value">{p.idNumber || "–"}</td>
                        <td className="numeric-value">{percent(p.ownershipPercent)}</td>
                        <td>
                          <StatusMark active={p.active} />
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-primary/70">
                        No {people.toLowerCase()} added yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-primary">
              <Info className="size-4" aria-hidden="true" />
              Total ownership percentage:
              <span className={cn("font-bold", Math.abs(total - 100) < 0.001 ? "text-emerald-700" : total > 100 ? "text-red-700" : "text-amber-700")}>
                {percent(total)}
              </span>
            </p>
          </div>
        </section>
      )}

      {/* ------------------------------------------------ 3. branches */}
      {step === "branches" && (
        <section className="space-y-4 rounded-xl border border-container-border bg-card p-4 sm:p-6">
          <StepTitle title="Company Branches" note="Branch information can be added and managed for all company locations." />
          <div className="space-y-3 rounded-xl border border-container-border p-4">
            <div className="flex justify-end">
              <Button type="button" variant="add" onClick={() => setBranchDraft({ ...EMPTY_BRANCH })}>
                <Plus className="size-4" aria-hidden="true" />
                Add Branch
              </Button>
            </div>
            <div className="overflow-x-auto rounded-xl border border-container-border">
              <table className="sheet-table w-full text-sm">
                <thead>
                  <tr>
                    <th>Branch Name</th>
                    <th>Branch Manager</th>
                    <th>Location</th>
                    <th>Contact Information</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {branches.length ? (
                    branches.map((b, i) => (
                      <tr key={b.id || "new" + i}>
                        <td>
                          <button type="button" onClick={() => setBranchDraft({ ...b, index: i })} className="font-medium text-primary underline underline-offset-2 hover:opacity-80">
                            {b.name}
                          </button>
                        </td>
                        <td>{b.manager || "–"}</td>
                        <td>{b.location || "–"}</td>
                        <td>
                          <Contact phone={b.phone} email={b.email} />
                        </td>
                        <td>
                          <StatusMark active={b.active} />
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-primary/70">
                        No branches added yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------ the way on */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-container-border pt-4">
        <Button type="button" variant="cancel" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <div className="flex gap-3">
          {index > 0 && (
            <Button type="button" variant="cancel" onClick={() => setStep(STEPS[index - 1].key)} disabled={saving}>
              <ArrowLeft className="rtl:rotate-180" aria-hidden="true" />
              Previous
            </Button>
          )}
          {index < STEPS.length - 1 ? (
            <Button type="button" variant="navy" onClick={() => go(STEPS[index + 1].key)}>
              Next: {STEPS[index + 1].label}
              <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
            </Button>
          ) : (
            <Button type="button" variant="navy" className="min-w-40" onClick={finish} disabled={saving}>
              {saving && <Loader size={16} label="Saving" />}
              Finish
            </Button>
          )}
        </div>
      </div>

      {/* ------------------------------------------------ add / edit a partner */}
      <WorkflowModal
        open={Boolean(partnerDraft)}
        onClose={() => setPartnerDraft(null)}
        size="medium"
        title={partnerDraft ? (partnerDraft.index === undefined ? "Add " : "Edit ") + person : ""}
        description={owner ? "The owner of the law firm and their share." : "A partner of the company and their share of the capital."}
        footer={
          <>
            <WorkflowCancel onClick={() => setPartnerDraft(null)} />
            <Button type="button" variant="navy" onClick={savePartner}>
              Save
            </Button>
          </>
        }
      >
        {partnerDraft && (
          <div className="form-grid">
            <DialogField id="partner-name" label={person + " Name"} required error={partnerDraft.tried && !partnerDraft.name.trim() && "Enter the name."}>
              <Input id="partner-name" value={partnerDraft.name} onChange={(e) => setPartnerDraft({ ...partnerDraft, name: e.target.value })} />
            </DialogField>
            <DialogField id="partner-nationality" label="Nationality">
              <SearchableSelect
                id="partner-nationality"
                value={partnerDraft.nationality}
                onValueChange={(nationality) => setPartnerDraft({ ...partnerDraft, nationality })}
                options={NATIONALITIES.map((n) => ({ value: n, label: n }))}
              />
            </DialogField>
            <DialogField id="partner-id" label="ID / Passport No.">
              <Input id="partner-id" value={partnerDraft.idNumber} onChange={(e) => setPartnerDraft({ ...partnerDraft, idNumber: e.target.value })} className="numeric-value" />
            </DialogField>
            <DialogField
              id="partner-share"
              label="Ownership Percentage (of Share Capital)"
              required
              error={
                partnerDraft.tried &&
                (partnerDraft.ownershipPercent === "" || Number(partnerDraft.ownershipPercent) < 0 || Number(partnerDraft.ownershipPercent) > 100) &&
                "Enter a percentage from 0 to 100."
              }
            >
              <Input
                id="partner-share"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={partnerDraft.ownershipPercent}
                onChange={(e) => setPartnerDraft({ ...partnerDraft, ownershipPercent: e.target.value })}
                className="numeric-value"
              />
            </DialogField>
            <StatusField id="partner-status" value={partnerDraft.active} onChange={(active) => setPartnerDraft({ ...partnerDraft, active })} />
          </div>
        )}
      </WorkflowModal>

      {/* ------------------------------------------------ add / edit a branch */}
      <WorkflowModal
        open={Boolean(branchDraft)}
        onClose={() => setBranchDraft(null)}
        size="medium"
        title={branchDraft ? branchDraft.index === undefined ? "Add Branch" : "Edit Branch" : ""}
        description={"One of the offices the firm works from."}
        footer={
          <>
            <WorkflowCancel onClick={() => setBranchDraft(null)} />
            <Button type="button" variant="navy" onClick={saveBranch}>
              Save
            </Button>
          </>
        }
      >
        {branchDraft && (
          <div className="form-grid">
            <DialogField id="branch-name" label="Branch Name" required error={branchDraft.tried && !branchDraft.name.trim() && "Enter the branch name."}>
              <Input id="branch-name" value={branchDraft.name} onChange={(e) => setBranchDraft({ ...branchDraft, name: e.target.value })} />
            </DialogField>
            <DialogField id="branch-manager" label="Branch Manager">
              <Input id="branch-manager" value={branchDraft.manager} onChange={(e) => setBranchDraft({ ...branchDraft, manager: e.target.value })} />
            </DialogField>
            <DialogField id="branch-location" label="Location">
              <Input id="branch-location" value={branchDraft.location} onChange={(e) => setBranchDraft({ ...branchDraft, location: e.target.value })} />
            </DialogField>
            <DialogField id="branch-phone" label="Phone">
              <Input id="branch-phone" value={branchDraft.phone} onChange={(e) => setBranchDraft({ ...branchDraft, phone: e.target.value })} className="numeric-value" />
            </DialogField>
            <DialogField
              id="branch-email"
              label="Email"
              error={branchDraft.tried && branchDraft.email && !EMAIL.test(branchDraft.email) && "Enter a valid email address."}
            >
              <Input id="branch-email" type="email" value={branchDraft.email} onChange={(e) => setBranchDraft({ ...branchDraft, email: e.target.value })} />
            </DialogField>
            <StatusField id="branch-status" value={branchDraft.active} onChange={(active) => setBranchDraft({ ...branchDraft, active })} />
          </div>
        )}
      </WorkflowModal>
    </div>
  );
}

/** A step's heading: the navy rule, the title, and the AI note at the end of the line. */
function StepTitle({ title, note }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h3 className="border-s-4 border-primary ps-3 text-xl font-bold text-primary">{title}</h3>
      <p className="flex items-center gap-2 text-sm text-primary/80">
        <span className="inline-flex items-center gap-1 rounded-md bg-[#EDF5FC] px-2 py-1 text-xs font-bold text-primary">
          <WandSparkles className="size-3.5" aria-hidden="true" />
          AI
        </span>
        {note}
      </p>
    </div>
  );
}

export function StatusMark({ active }) {
  return active ? (
    <span className="inline-flex items-center gap-1.5 text-emerald-700">
      <CheckCircle2 className="size-4" aria-hidden="true" />
      Active
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-muted-foreground">
      <span className="size-2 rounded-full bg-slate-400" aria-hidden="true" />
      Inactive
    </span>
  );
}

export function Contact({ phone, email }) {
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 whitespace-nowrap">
      <span className="inline-flex items-center gap-1.5">
        <Phone className="size-4 text-primary/70" aria-hidden="true" />
        <span className="numeric-value">{phone || "–"}</span>
      </span>
      <span aria-hidden="true" className="text-primary/40">
        |
      </span>
      <span className="inline-flex items-center gap-1.5">
        <Mail className="size-4 text-primary/70" aria-hidden="true" />
        {email || "–"}
      </span>
    </span>
  );
}

function DialogField({ id, label, required, error, children }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-primary">
        {label}
        {required && <span className="ms-0.5 text-red-600">*</span>}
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

function StatusField({ id, value, onChange }) {
  return (
    <DialogField id={id} label="Status">
      <Select value={value ? "Active" : "Inactive"} onValueChange={(v) => onChange(v === "Active")}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="Active">Active</SelectItem>
          <SelectItem value="Inactive">Inactive</SelectItem>
        </SelectContent>
      </Select>
    </DialogField>
  );
}
