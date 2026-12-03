import { useEffect, useState } from "react";
import { Save, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Loader, LoadingCard } from "@/components/shared/Loader";
import { EmptyState } from "@/components/shared/panels";
import { permissionsApi } from "@/lib/api/modules/permissions";
import { notify, notifyError } from "@/lib/api/notice";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import PermissionsStep, { draftOfSettings } from "./PermissionsStep";

/**
 * The System Permissions step of a saved profile: the very form registration
 * draws, holding what the record was saved with. What the form does not ask -
 * the approval and payment limits, and the modules outside its six areas -
 * stays as it is; those are set on the record's own System Permissions page.
 */
export default function RecordPermissions({ employee }) {
  const [page, setPage] = useState(null);
  const [draft, setDraft] = useState(null);
  const [failed, setFailed] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    permissionsApi.load(employee.id).then(
      (data) => {
        if (!live) return;
        setPage(data);
        setDraft(draftOfSettings(data, employee));
      },
      (error) => live && setFailed(error?.message || "The permissions could not be loaded.")
    );
    return () => {
      live = false;
    };
    // Read once for each employee.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [employee.id]);

  if (failed) return <EmptyState>{failed}</EmptyState>;
  if (!page || !draft) return <LoadingCard label="Loading permissions" />;

  const own = CURRENT_USER.employeeId === employee.id;
  const canEdit = !own && (CURRENT_USER.permissions?.granted || []).includes("permissions.edit");
  const start = draftOfSettings(page, employee);
  const dirty = JSON.stringify(draft) !== JSON.stringify(start);

  const save = async () => {
    setSaving(true);
    try {
      const data = await permissionsApi.save(employee.id, draft);
      setPage(data);
      setDraft(draftOfSettings(data, employee));
      notify("Permissions saved.", "success");
    } catch (error) {
      notifyError(error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {(own || page.fullAccess) && (
        <p className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <ShieldAlert className="size-5 shrink-0" aria-hidden="true" />
          {own
            ? "Nobody sets their own permissions. Another administrator changes these for you."
            : "This is a management account. It has full access to the system whatever is selected below."}
        </p>
      )}
      <PermissionsStep value={draft} onChange={setDraft} saved={page} disabled={!canEdit || saving} />
      {canEdit && (
        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-container-border pt-4">
          <Button type="button" variant="ghost" onClick={() => setDraft(start)} disabled={!dirty || saving}>
            Cancel
          </Button>
          <Button type="button" onClick={save} disabled={!dirty || saving}>
            {saving ? <Loader size={16} label="Saving" /> : <Save aria-hidden="true" />}
            Save
          </Button>
        </div>
      )}
    </div>
  );
}
