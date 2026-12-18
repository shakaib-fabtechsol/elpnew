import { useEffect, useState } from "react";
import { Hash } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { notify } from "@/lib/api/notice";
import { numberingApi } from "@/lib/api/modules/numbering";

/** The number part of "EMP0026" or "10001" after its code. */
const serialOf = (code, prefix) => Number(String(code).slice(prefix.length)) || 1;

/**
 * Numbering (Part II 17), under the branches: how employees, clients,
 * business partners and each branch's case files are numbered, and where
 * each run carries on from. A run can be moved on, never back, and a
 * branch's code is fixed once a case file carries it - the server holds
 * both rules and says so if they are broken.
 */
export default function NumberingSection({ canEdit }) {
  const [state, setState] = useState(null);
  const [draft, setDraft] = useState({ series: {}, branches: {} });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const take = (data) => {
    setState(data);
    setDraft({
      series: Object.fromEntries(data.series.map((s) => [s.key, String(s.last + 1)])),
      branches: Object.fromEntries(data.branches.map((b) => [b.id, { caseCode: b.caseCode, start: String(serialOf(b.next, b.caseCode)) }])),
    });
    setErrors({});
  };

  useEffect(() => {
    numberingApi.get().then(take).catch(() => setState(false));
  }, []);

  // Not loaded (or not allowed): the branches above stand on their own.
  if (!state) return null;

  const changedSeries = state.series.filter((s) => draft.series[s.key] !== String(s.last + 1));
  const changedBranches = state.branches.filter((b) => {
    const d = draft.branches[b.id];
    return d.caseCode !== b.caseCode || d.start !== String(serialOf(b.next, b.caseCode));
  });
  const dirty = changedSeries.length + changedBranches.length > 0;

  const save = async () => {
    setSaving(true);
    const series = changedSeries.map((s) => ({ key: s.key, start: Number(draft.series[s.key]) }));
    const branches = changedBranches.map((b) => ({ id: b.id, caseCode: draft.branches[b.id].caseCode, start: Number(draft.branches[b.id].start) }));
    try {
      take(await numberingApi.save({ series, branches }));
      notify("Numbering saved.", "success");
    } catch (error) {
      // The server's field names point back at the rows sent: series.0.start...
      const mapped = {};
      Object.entries(error.errors || {}).forEach(([field, [message]]) => {
        const [list, index, name] = field.split(".");
        const row = list === "series" ? "series:" + series[index]?.key : "branch:" + branches[index]?.id + ":" + name;
        mapped[row] = message;
      });
      setErrors(mapped);
      if (!Object.keys(mapped).length) notify(error.message || "Numbering could not be saved.", "error");
    } finally {
      setSaving(false);
    }
  };

  const setSeries = (key, value) => setDraft((d) => ({ ...d, series: { ...d.series, [key]: value.replace(/\D/g, "") } }));
  const setBranch = (id, name, value) =>
    setDraft((d) => ({ ...d, branches: { ...d.branches, [id]: { ...d.branches[id], [name]: value.replace(/\D/g, "") } } }));

  const preview = (prefix, start) => prefix + String(Number(start) || 0).padStart(4, "0");

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="flex items-center gap-2.5 text-base font-bold text-primary">
          <Hash className="size-5" strokeWidth={1.6} aria-hidden="true" />
          Numbering
        </h3>
        {canEdit && (
          <Button onClick={save} disabled={!dirty || saving}>
            {saving ? "Saving..." : "Save Numbering"}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Numbers are given automatically when a record is saved and never change or get reused. A run can be moved forward, never back.
      </p>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="sheet-table w-full min-w-[720px] border text-sm">
            <thead>
              <tr className="border-b bg-secondary/60 text-start text-primary">
                <th className="p-3 font-semibold">Record</th>
                <th className="p-3 font-semibold">Format</th>
                <th className="p-3 font-semibold">Last Number Given</th>
                <th className="p-3 font-semibold">Next Number</th>
              </tr>
            </thead>
            <tbody>
              {state.series.map((s) => (
                <tr key={s.key} className="border-b last:border-0">
                  <td className="p-3 font-medium text-primary">{s.label}</td>
                  <td className="p-3 numeric-value">{s.example}, {s.key}0002</td>
                  <td className="p-3 numeric-value">{s.last ? s.key + String(s.last).padStart(4, "0") : "None yet"}</td>
                  <td className="p-3">
                    {canEdit ? (
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">{s.key}</span>
                        <Input
                          aria-label={"Next " + s.label + " number"}
                          inputMode="numeric"
                          className="h-9 w-28"
                          value={draft.series[s.key]}
                          onChange={(e) => setSeries(s.key, e.target.value)}
                        />
                        <span className="numeric-value text-xs text-muted-foreground">{preview(s.key, draft.series[s.key])}</span>
                      </div>
                    ) : (
                      <span className="numeric-value">{s.next}</span>
                    )}
                    {errors["series:" + s.key] && <p className="mt-1 text-xs text-red-600">{errors["series:" + s.key]}</p>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="sheet-table w-full min-w-[720px] border text-sm">
            <thead>
              <tr className="border-b bg-secondary/60 text-start text-primary">
                <th className="p-3 font-semibold">Branch</th>
                <th className="p-3 font-semibold">Case File Code</th>
                <th className="p-3 font-semibold">Last Case File</th>
                <th className="p-3 font-semibold">Next Case File</th>
              </tr>
            </thead>
            <tbody>
              {state.branches.map((b) => {
                const d = draft.branches[b.id];
                return (
                  <tr key={b.id} className="border-b last:border-0">
                    <td className="p-3 font-medium text-primary">{b.name}</td>
                    <td className="p-3">
                      {canEdit && !b.locked ? (
                        <Input
                          aria-label={"Case file code for " + b.name}
                          inputMode="numeric"
                          maxLength={3}
                          className="h-9 w-20"
                          value={d.caseCode}
                          onChange={(e) => setBranch(b.id, "caseCode", e.target.value)}
                        />
                      ) : (
                        <span className="numeric-value" title={b.locked ? "Fixed: case files already carry this code" : undefined}>{b.caseCode}</span>
                      )}
                      {errors["branch:" + b.id + ":caseCode"] && <p className="mt-1 text-xs text-red-600">{errors["branch:" + b.id + ":caseCode"]}</p>}
                    </td>
                    <td className="p-3 numeric-value">{b.last ? b.caseCode + String(b.last).padStart(4, "0") : "None yet"}</td>
                    <td className="p-3">
                      {canEdit ? (
                        <div className="flex items-center gap-2">
                          <span className="text-muted-foreground">{d.caseCode}</span>
                          <Input
                            aria-label={"Next case file number for " + b.name}
                            inputMode="numeric"
                            className="h-9 w-28"
                            value={d.start}
                            onChange={(e) => setBranch(b.id, "start", e.target.value)}
                          />
                          <span className="numeric-value text-xs text-muted-foreground">{preview(d.caseCode, d.start)}</span>
                        </div>
                      ) : (
                        <span className="numeric-value">{b.next}</span>
                      )}
                      {errors["branch:" + b.id + ":start"] && <p className="mt-1 text-xs text-red-600">{errors["branch:" + b.id + ":start"]}</p>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </section>
  );
}
