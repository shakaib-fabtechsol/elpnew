import { previewDocument } from "@/lib/documentPreview";
import { useRef, useState } from "react";
import { ArrowRight, FileText, Handshake, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import StepTracker from "@/components/shared/StepTracker";
import DuplicateNotice from "@/components/shared/DuplicateNotice";
import useDuplicateCheck from "@/lib/useDuplicateCheck";
import { notify } from "@/lib/api/notice";
import { suppliersApi } from "@/lib/api/modules/suppliers";
import { useSuppliers } from "@/lib/suppliers/context";
import { InfoLine, PartnerDocuments, PartnerFields, PartnerTypeCards } from "./PartnerParts";
import {
  GOVERNMENT,
  READABLE,
  SOURCE_PAPER,
  SERVICE_PROVIDER,
  SUPPLIER,
  documentCards,
  emptyPartner,
  missingFields,
  partnerRecord,
  partnerType,
} from "./partnerData";

/**
 * Add Business Partner - the client's Business Partners sheet, in two steps:
 *
 *   1 Documents                  the partner type, and the papers that type
 *                                is asked for (a supplier's or service provider's CR is required).
 *                                The CR, tax and VAT certificates and the
 *                                bank letter are read into step 2's fields.
 *   2 Business Partner Details   the fields the type's sheet draws, then
 *                                Save Business Partner (Save Government
 *                                Entity for a government entity).
 *
 * The papers are filed on the partner once it is saved.
 */

const FIELD_LABELS = {
  name: "Name",
  category: "Category",
  commercialRegistration: "CR",
  taxIdentificationNumber: "TIN",
  vatNumber: "VAT Number",
  bank: "Bank Name",
  accountNumber: "Account Number",
  iban: "IBAN",
  swift: "SWIFT/BIC",
  accountHolderName: "Account Holder Name",
  email: "Email",
  phone: "Phone",
};

const splitPhone = (phone) => {
  const match = /^(\+\d+)\s*(.*)$/.exec(phone || "");
  return match ? { dialCode: match[1], phone: match[2] } : { phone: phone || "" };
};

export default function AddPartnerDialog({ open, onClose }) {
  const { addSupplier, refreshSuppliers } = useSuppliers();
  const [step, setStep] = useState("documents");
  const [draft, setDraft] = useState(emptyPartner);
  const [papers, setPapers] = useState([]); // [{ id, type, file, fileName, size, status, expiry }]
  const [errors, setErrors] = useState({});
  const [docError, setDocError] = useState("");
  const [saving, setSaving] = useState(false);
  // Possible duplicates (Part II 7): saved only once seen ("Save anyway").
  const [askDuplicates, setAskDuplicates] = useState(false);
  const draftRef = useRef(draft);

  const reset = () => {
    setStep("documents");
    setDraft(emptyPartner);
    draftRef.current = emptyPartner;
    setPapers([]);
    setErrors({});
    setDocError("");
    setSaving(false);
    setAskDuplicates(false);
  };
  const close = () => {
    reset();
    onClose();
  };

  const set = (key, value) => {
    const next = { ...draftRef.current, [key]: value };
    draftRef.current = next;
    setDraft(next);
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const type = draft.partnerType;
  const cards = documentCards(type);
  const ownPapers = papers.filter((paper) => cards.some((card) => card.type === paper.type));
  const missingPapers = cards.filter((card) => card.required && !ownPapers.some((paper) => paper.type === card.type));

  /** What a paper says, into the fields still empty. */
  const applyReading = (fields, fileName) => {
    const next = { ...draftRef.current };
    const filled = [];
    Object.entries(fields || {}).forEach(([key, read]) => {
      const value = read?.value;
      if (value === undefined || value === null || value === "") return;
      if (key === "phone") {
        if (next.phone) return;
        Object.assign(next, splitPhone(String(value)));
      } else if (key in next && !String(next[key] || "").trim()) {
        next[key] = String(value);
      } else {
        return;
      }
      filled.push(FIELD_LABELS[key] || key);
    });
    draftRef.current = next;
    setDraft(next);
    if (filled.length) notify("Read from " + fileName + ": " + filled.join(", ") + ".", "success");
  };

  const take = async (paperType, files) => {
    setDocError("");
    for (const file of files) {
      if (!/\.(pdf|jpe?g|png)$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
        notify(file.name + ": only PDF, JPG or PNG files up to 10 MB can be uploaded.");
        continue;
      }
      const id = "p" + Math.random().toString(36).slice(2);
      const readable = READABLE.includes(paperType);
      setPapers((prev) => [...prev, { id, type: paperType, file, fileName: file.name, size: file.size, status: readable ? "reading" : "ready", expiry: "" }]);
      if (!readable) continue;
      try {
        const read = await suppliersApi.readPaper(file, paperType);
        setPapers((prev) => prev.map((one) => (one.id === id ? { ...one, status: "ready", expiry: read?.expiry || "" } : one)));
        applyReading(read?.fields, file.name);
      } catch (error) {
        setPapers((prev) => prev.map((one) => (one.id === id ? { ...one, status: "failed" } : one)));
        notify(error?.message || "The document could not be read. Fill the fields in by hand.");
      }
    }
  };

  const goDetails = () => {
    if (missingPapers.length) {
      setDocError("Upload the " + missingPapers.map((card) => card.label).join(", ") + " to continue.");
      return;
    }
    setStep("details");
  };

  const paperFor = (key) => {
    const wanted = SOURCE_PAPER[key];
    return [...ownPapers].reverse().find((paper) => paper.type === wanted) || null;
  };
  // Shown in the document preview, over the window (Part II 9).
  const viewPaper = (paper) => previewDocument({ fileUrl: URL.createObjectURL(paper.file), fileName: paper.file.name });

  const save = async ({ anyway = false } = {}) => {
    if (saving) return;
    const missing = missingFields(draft);
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map((key) => [key, "This field is required."])));
      return;
    }
    // A CR or VAT number already taken is refused by the server; any other
    // likeness is saved once the person has seen it.
    if (duplicates.length && !duplicates.some((one) => one.blocking) && !anyway) {
      setAskDuplicates(true);
      return;
    }
    setSaving(true);
    const saved = await addSupplier(partnerRecord(draft));
    if (!saved) {
      setSaving(false);
      return;
    }
    let failed = 0;
    for (const paper of ownPapers) {
      try {
        await suppliersApi.uploadDocument(saved.id, { type: paper.type, file: paper.file, expiry: paper.expiry || null });
      } catch {
        failed += 1;
      }
    }
    await refreshSuppliers();
    notify(
      saved.name + " was added" + (failed ? ", but " + failed + " document(s) could not be filed." : "."),
      failed ? "error" : "success"
    );
    close();
  };

  const duplicates = useDuplicateCheck(
    suppliersApi.duplicateCheck,
    {
      name: draft.name,
      commercialRegistration: draft.commercialRegistration,
      vatNumber: draft.vatNumber,
      taxIdentificationNumber: draft.taxIdentificationNumber,
      email: draft.email,
      phone: draft.phone ? (draft.dialCode || "") + draft.phone : "",
    },
    { enabled: open && step === "details" }
  );

  const steps = [
    { key: "documents", label: "Documents", icon: FileText, note: "Upload required documents" },
    {
      key: "details",
      label: "Business Partner Details",
      icon: Handshake,
      note:
        step === "documents"
          ? "Enter and review partner information"
          : type === SUPPLIER || type === SERVICE_PROVIDER
            ? "Enter category, activity, and contact details"
            : "Enter category and contact details",
    },
  ];

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent
        onInteractOutside={(event) => event.preventDefault()}
        className="max-h-[94vh] w-[min(1500px,96vw)] max-w-none overflow-y-auto bg-background p-6"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2.5 text-xl font-bold">
            <Handshake className="size-6 shrink-0" strokeWidth={1.6} aria-hidden="true" />
            Add Business Partner
          </DialogTitle>
          <DialogDescription className="text-[15px]">
            {step === "documents"
              ? "Register a new business partner and upload the required documents."
              : "Add a new business partner record"}
          </DialogDescription>
        </DialogHeader>

        <StepTracker
          steps={steps}
          active={step}
          states={{ documents: step === "details" ? "complete" : "progress", details: step === "details" ? "progress" : "todo" }}
          words={{ complete: "", progress: "", todo: "" }}
          canOpen={(key) => key === "documents" || !missingPapers.length}
          onSelect={(key) => (key === "details" ? goDetails() : setStep(key))}
          label="Add business partner steps"
        />

        {step === "documents" ? (
          <div className="space-y-5 rounded-xl border border-container-border bg-card p-4 sm:p-6">
            <div className="flex items-start gap-3 border-b border-container-border pb-4">
              <FileText className="mt-0.5 size-9 shrink-0 text-primary" strokeWidth={1.4} aria-hidden="true" />
              <div>
                <h3 className="text-xl font-bold text-primary">Documents</h3>
                <p className="text-sm text-primary/80">Upload the required documents based on the partner type.</p>
              </div>
            </div>
            <PartnerTypeCards plural value={type} onChange={(value) => set("partnerType", value)} />
            <InfoLine>Required documents are listed based on the selected partner type.</InfoLine>
            <PartnerDocuments
              type={type}
              papers={ownPapers}
              onFiles={take}
              onRemove={(paper) => setPapers((prev) => prev.filter((one) => one.id !== paper.id))}
              error={docError}
            />
            <InfoLine className="text-blue-700">Please upload clear and valid copies of all required documents.</InfoLine>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-3 rounded-xl border border-container-border bg-card p-4">
              <PartnerTypeCards label="Business Partner Type" value={type} onChange={(value) => set("partnerType", value)} />
              <InfoLine>{partnerType(type).info}</InfoLine>
            </div>
            <PartnerFields draft={draft} set={set} errors={errors} paperFor={paperFor} onViewPaper={viewPaper} />
            <DuplicateNotice matches={duplicates}>
              {askDuplicates && !duplicates.some((one) => one.blocking) && (
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <span>Is this a different business partner?</span>
                  <Button type="button" variant="navy" size="sm" onClick={() => save({ anyway: true })} disabled={saving}>
                    Save anyway
                  </Button>
                </div>
              )}
            </DuplicateNotice>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 border-t border-container-border pt-4">
          <Button type="button" variant="cancel" onClick={close}>
            Cancel
          </Button>
          {step === "documents" ? (
            <Button type="button" variant="navy" className="ms-auto" onClick={goDetails}>
              Continue to Business Partner Details
              <ArrowRight className="rtl:rotate-180" aria-hidden="true" />
            </Button>
          ) : (
            <>
              <Button type="button" variant="cancel" className="ms-auto" onClick={() => setStep("documents")}>
                Back
              </Button>
              <Button type="button" variant="navy" onClick={() => save()} disabled={saving}>
                <Save aria-hidden="true" />
                {type === GOVERNMENT ? "Save Government Entity" : "Save Business Partner"}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
