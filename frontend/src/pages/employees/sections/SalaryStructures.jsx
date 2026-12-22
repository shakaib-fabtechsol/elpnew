import { useEffect, useState } from "react";
import { RecordTable, HeadRow, Th, Row, Td, EmptyRow, SkeletonRows, ErrorRow } from "@/components/shared/RecordTable";
import { api } from "@/lib/api/client";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const longDate = (iso) => (iso ? iso.slice(8, 10) + " " + MONTHS[Number(iso.slice(5, 7)) - 1] + " " + iso.slice(0, 4) : "-");

const STATE_LOOK = {
  Current: "bg-emerald-50 text-emerald-700",
  Upcoming: "bg-blue-50 text-blue-700",
  Previous: "bg-muted text-muted-foreground",
};

/**
 * The employee's pay from each effective date, newest first (Part V 19.4):
 * a change set for later shows as Upcoming, and earlier pay is kept. Each
 * payroll month is paid by the pay in force on its days.
 *
 * version changes after the record is saved, so the list is read again.
 */
export default function SalaryStructures({ employeeId, version }) {
  const [rows, setRows] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setFailed(false);
    api("employees/" + employeeId + "/salary-structures")
      .then((res) => live && setRows(res.data || []))
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [employeeId, version, attempt]);

  return (
    <RecordTable minWidth={760}>
      <HeadRow>
        <Th>Effective From</Th>
        <Th className="text-right">Basic Salary</Th>
        <Th className="text-right">Allowances</Th>
        <Th className="text-right">Gross Salary</Th>
        <Th className="text-right">Other Deduction</Th>
        <Th>Recorded By</Th>
      </HeadRow>
      <tbody>
        {failed ? (
          <ErrorRow colSpan={6} label="the salary history" onRetry={() => setAttempt((n) => n + 1)} />
        ) : rows === null ? (
          <SkeletonRows rows={2} columns={6} />
        ) : rows.length === 0 ? (
          <EmptyRow colSpan={6}>No salary has been recorded yet.</EmptyRow>
        ) : (
          rows.map((row) => (
            <Row key={row.id}>
              <Td>
                <span className="flex items-center gap-2">
                  {longDate(row.effectiveFrom)}
                  <span className={cn("rounded px-1.5 py-0.5 text-xs font-medium", STATE_LOOK[row.state])}>{row.state}</span>
                </span>
              </Td>
              <Td className="text-right">{money(row.basic)}</Td>
              <Td className="text-right">{money(row.allowances)}</Td>
              <Td className="text-right font-semibold">{money(row.gross)}</Td>
              <Td className="text-right">{row.otherDeduction ? money(row.otherDeduction) : "-"}</Td>
              <Td className="text-muted-foreground">{row.recordedBy || "-"}</Td>
            </Row>
          ))
        )}
      </tbody>
    </RecordTable>
  );
}
