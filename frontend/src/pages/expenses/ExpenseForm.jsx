import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import BackButton from "@/components/shared/BackButton";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { WalletCards, Save, Paperclip, X } from "lucide-react";
import FileDrop from "@/components/shared/FileDrop";
import { cn } from "@/lib/utils";
import { isPathComplete } from "@/lib/expenses/taxonomy";
import { useExpenses } from "@/lib/expenses/context";
import ExpenseClassificationPicker from "./ExpenseClassificationPicker";
import { findType } from "./links";
import { dayOffset } from "./expenseData";
import { Rial } from "@/components/shared/Rial";
import SearchableSelect from "@/components/shared/SearchableSelect";
import { useFirm } from "@/lib/firm/context";

import DateField from "@/components/shared/DateField";
const emptyDraft = {
  typeKey: "",
  path: [],
  linkKind: null,
  linkId: null,
  branch: "",
  date: dayOffset(0),
  amount: "",
  description: "",
  receipt: "",
};

export default function ExpenseForm() {
  const navigate = useNavigate();
  const { addExpense } = useExpenses();
  const { branches } = useFirm();
  // The branch it was spent for (D-3): asked for once the firm has branches.
  const branchRequired = branches.length > 0;

  const [draft, setDraft] = useState(emptyDraft);
  const [error, setError] = useState("");
  // The receipt file itself, sent with the expense; the draft keeps its name.
  const [receiptUpload, setReceiptUpload] = useState(null);
  const [saving, setSaving] = useState(false);

  const type = findType(draft.typeKey);
  // The rest of the form only appears once the expense has been classified.
  const classified = isPathComplete(type, draft.path);
  const descriptionRequired = Boolean(type?.requiresDescription);
  const linkRequired = Boolean(type?.link);

  const canSave =
    classified &&
    Number(draft.amount) > 0 &&
    draft.date &&
    (!branchRequired || draft.branch) &&
    (!descriptionRequired || draft.description.trim().length > 0) &&
    (!linkRequired || draft.linkId);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!canSave) {
      setError(
        descriptionRequired && !draft.description.trim()
          ? "A description is required for this expense type."
          : linkRequired && !draft.linkId
          ? "Select the record this expense belongs to."
          : branchRequired && !draft.branch
          ? "Choose the branch this expense was for."
          : "Complete every field before saving."
      );
      return;
    }
    // Saved on the server, which numbers it; a refusal is shown and the form
    // stays open with everything still in it.
    setSaving(true);
    const saved = await addExpense({ ...draft, amount: Number(draft.amount), receiptUpload });
    setSaving(false);
    if (saved) navigate("/expenses");
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <BackButton fallback="/expenses" />
          <div className="rounded-xl bg-primary p-2 sm:p-3">
            <WalletCards className="h-5 w-5 text-primary-foreground sm:h-6 sm:w-6" />
          </div>
          <div className="page-title-row">
            <h1 className="text-xl font-bold text-primary sm:text-2xl">
              Add Expense
            </h1>
            <p className="text-xs text-primary/75 sm:text-sm">
              Record a new expense
            </p>
          </div>
        </div>
        <Button type="submit" form="expense-form" disabled={saving}>
          <Save className="me-2 h-4 w-4" />
          {saving ? "Saving..." : "Save Expense"}
        </Button>
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          <form
            id="expense-form"
            onSubmit={handleSubmit}
            className="space-y-6"
          >
            <div className="form-grid">
              <ExpenseClassificationPicker
                value={draft}
                onChange={(next) => {
                  setDraft((prev) => ({ ...prev, ...next }));
                  setError("");
                }}
              />

              {classified && branchRequired && (
                <div className="form-field space-y-2">
                  <Label htmlFor="expenseBranch">Branch</Label>
                  <SearchableSelect
                    id="expenseBranch"
                    value={draft.branch}
                    onValueChange={(value) => {
                      setDraft({ ...draft, branch: value });
                      setError("");
                    }}
                    options={branches.map((b) => ({ value: b.name, label: b.name }))}
                    searchPlaceholder="Search branch..."
                  />
                </div>
              )}

              {classified && (
                <div className="form-field space-y-2">
                  <Label htmlFor="expenseDate">Date</Label>
                  <DateField
                    required
                    id="expenseDate"
                    value={draft.date}
                    onChange={(e) => setDraft({ ...draft, date: e.target.value })}
                  />
                </div>
              )}

              {classified && (
                <div className="space-y-2">
                  <Label htmlFor="expenseAmount">Amount (<Rial />)</Label>
                  <Input
                    id="expenseAmount"
                    type="number"
                    // Rials to three decimals: fils can be entered.
                    min="0.001"
                    step="0.001"
                    value={draft.amount}
                    onChange={(e) =>
                      setDraft({ ...draft, amount: e.target.value })
                    }
                    placeholder="0"
                  />
                </div>
              )}

              {classified && (
                <div className="space-y-2">
                  <Label>Receipt</Label>
                  {draft.receipt ? (
                    <div className="flex h-9 items-center justify-between gap-2 rounded-md bg-muted/40 px-3">
                      <span className="truncate text-sm">{draft.receipt}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft({ ...draft, receipt: "" });
                          setReceiptUpload(null);
                        }}
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span className="sr-only">Remove receipt</span>
                      </button>
                    </div>
                  ) : (
                    <FileDrop
                      label="Attach receipt"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onFiles={([file]) => {
                        setDraft({ ...draft, receipt: file.name });
                        setReceiptUpload(file);
                      }}
                      className="flex h-9 w-full items-center justify-center gap-2 rounded-md border border-dashed px-3 text-sm text-muted-foreground"
                    >
                      <Paperclip className="h-3.5 w-3.5" />
                      Attach receipt
                    </FileDrop>
                  )}
                </div>
              )}
            </div>

            {classified && (
              <div className="space-y-2">
                <Label htmlFor="expenseDescription">
                  Expense Description {descriptionRequired && "*"}
                </Label>
                <Textarea
                  id="expenseDescription"
                  value={draft.description}
                  onChange={(e) =>
                    setDraft({ ...draft, description: e.target.value })
                  }
                  placeholder={
                    descriptionRequired
                      ? "Required - explain what this expense was for"
                      : "Optional"
                  }
                  className={cn(
                    descriptionRequired &&
                      !draft.description.trim() &&
                      "border-amber-400"
                  )}
                />
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
