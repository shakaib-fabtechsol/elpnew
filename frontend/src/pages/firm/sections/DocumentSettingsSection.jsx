import { useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { notify, notifyError } from "@/lib/api/notice";
import { firmProfileApi } from "@/lib/api/modules/firmProfile";
import { useFirm } from "@/lib/firm/context";

/**
 * Document Settings (Part II 9), under Numbering: how many days before its
 * expiry a paper counts as Expiring Soon and is brought up in the bell - for
 * clients', business partners' and the firm's own papers alike. Employees'
 * papers keep their own three-month rule from the Employees sheets.
 */
export default function DocumentSettingsSection({ canEdit }) {
  const { firmInfo } = useFirm();
  const saved = String(firmInfo.expiryReminderDays || 30);
  const [days, setDays] = useState(saved);
  const [shownFor, setShownFor] = useState(saved);
  const [saving, setSaving] = useState(false);
  // Read again when the firm's record arrives or is saved elsewhere.
  if (saved !== shownFor) {
    setShownFor(saved);
    setDays(saved);
  }
  const valid = /^\d+$/.test(days) && Number(days) >= 1 && Number(days) <= 365;

  const save = async () => {
    setSaving(true);
    try {
      const profile = await firmProfileApi.saveSettings({ expiryReminderDays: Number(days) });
      window.dispatchEvent(new CustomEvent("sadeed:firm-profile", { detail: profile }));
      notify("Document settings saved.", "success");
    } catch (error) {
      notifyError(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2.5 text-base font-bold text-primary">
          <BellRing className="size-5" strokeWidth={1.6} aria-hidden="true" />
          Document Settings
        </h3>
        {canEdit && (
          <Button onClick={save} disabled={!valid || days === saved || saving}>
            {saving ? "Saving..." : "Save Settings"}
          </Button>
        )}
      </div>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="min-w-0 space-y-1.5">
          <label htmlFor="expiryReminderDays" className="block text-sm font-semibold text-primary">
            Expiry Reminder (days before expiry)
          </label>
          {canEdit ? (
            <Input
              id="expiryReminderDays"
              inputMode="numeric"
              value={days}
              onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))}
              aria-invalid={!valid || undefined}
            />
          ) : (
            <p className="numeric-value text-sm font-medium text-primary">{saved}</p>
          )}
          {canEdit && !valid ? (
            <p role="alert" className="field-error">
              Enter a number of days from 1 to 365.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              A document counts as Expiring Soon, and is brought up in the notifications, this many days before it expires.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
