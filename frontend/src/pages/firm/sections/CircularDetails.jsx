import { Button } from "@/components/ui/button";
import CircularBrief from "@/components/shared/CircularBrief";
import ExcelIcon from "@/components/shared/ExcelIcon";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Check, X } from "lucide-react";
import { toCsv, downloadCsv } from "@/lib/csv";
import {
  useCirculars,
  audienceFor,
  acknowledgementBy,
  formatDate,
  STATUS_LABEL,
} from "@/lib/circulars/context";
import { shortName } from "@/lib/shortName";

/**
 * Who has acknowledged a circular and who has not.
 *
 * Both halves are shown, because the half that matters is the one that has not
 * read it. The report is the same list as evidence: it names the circular, the
 * person, and the moment they acknowledged - which is what is produced when
 * somebody says they were never told.
 */
export default function CircularDetails({ circular, onOpenChange, onOpenVersion }) {
  const { circulars } = useCirculars();
  const versions = versionsOf(circular, circulars);
  const audience = audienceFor(circular).map((employee) => ({
    employee,
    acknowledgement: acknowledgementBy(circular, employee.name),
  }));

  const read = audience.filter((row) => row.acknowledgement);

  const exportReport = () =>
    downloadCsv(
      toCsv(
        [
          { key: "circularNo", header: "Circular No." },
          { key: "content", header: "Subject / Content" },
          { key: "issueDate", header: "Issue Date" },
          { key: "targetGroup", header: "Target Group" },
          { key: "employee", header: "Employee" },
          { key: "status", header: "Acknowledgement Status" },
          { key: "at", header: "Acknowledged At" },
        ],
        audience.map(({ employee, acknowledgement }) => ({
          circularNo: circular.circularNo,
          content: circular.content,
          issueDate: formatDate(circular.date),
          targetGroup: circular.targetGroup,
          employee: employee.name,
          status: acknowledgement ? "Acknowledged" : "Not acknowledged",
          at: acknowledgement ? acknowledgement.at : "",
        }))
      ),
      "circular-" + circular.circularNo + "-acknowledgements.csv"
    );

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{circular.circularNo}</DialogTitle>
          <DialogDescription>
            {formatDate(circular.date)} &middot; {circular.targetGroup} &middot;{" "}
            {read.length} of {audience.length} acknowledged
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-lg border border-container-border p-4">
          <CircularBrief circular={circular} canRefresh />
        </div>

        {/* Part II 9.1, 9.2: every version of this instruction - the original
            and each correction, when and by whom - with the acknowledgements
            each collected. A correction is acknowledged afresh; the earlier
            versions keep theirs, and open from here. */}
        {versions.length > 1 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-primary">Version History</h4>
            <div className="overflow-x-auto rounded-lg border">
              <table className="sheet-table w-full border text-sm">
                <thead className="bg-muted/90">
                  <tr className="border-b text-start text-xs text-muted-foreground">
                    <th className="p-3 font-semibold">Version</th>
                    <th className="p-3 font-semibold">Circular No.</th>
                    <th className="p-3 font-semibold">Date</th>
                    <th className="p-3 font-semibold">Issued By</th>
                    <th className="p-3 font-semibold">Status</th>
                    <th className="p-3 font-semibold">Acknowledged</th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((version, index) => (
                    <tr key={version.id} className="border-b last:border-0">
                      <td className="p-3">{index === 0 ? "Original" : "Revision " + index}</td>
                      <td className="whitespace-nowrap p-3">
                        {version.id === circular.id || !onOpenVersion ? (
                          <span className="font-semibold">{version.circularNo}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenVersion(version)}
                            className="rounded font-semibold text-primary underline underline-offset-2 focus:outline-none focus:ring-2 focus:ring-ring"
                          >
                            {version.circularNo}
                          </button>
                        )}
                      </td>
                      <td className="whitespace-nowrap p-3">{formatDate(version.date)}</td>
                      <td className="p-3">{shortName(version.issuedBy) || "-"}</td>
                      <td className="p-3">{STATUS_LABEL[version.status] || version.status}</td>
                      <td className="p-3">{version.acknowledgements.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="max-h-96 overflow-y-auto rounded-lg border">
          <table className="sheet-table w-full border text-sm">
            <thead className="sticky top-0 bg-muted/90">
              <tr className="border-b text-start text-xs text-muted-foreground">
                <th className="p-3 font-semibold">Employee</th>
                <th className="p-3 font-semibold">Status</th>
                <th className="p-3 font-semibold">Date &amp; Time</th>
              </tr>
            </thead>
            <tbody>
              {audience.map(({ employee, acknowledgement }) => (
                <tr key={employee.id} className="border-b last:border-0">
                  <td className="p-3">{shortName(employee.name)}</td>
                  <td className="p-3">
                    {acknowledgement ? (
                      <span className="inline-flex items-center gap-1.5 text-green-700">
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        Acknowledged
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-red-600">
                        <X className="h-3.5 w-3.5 shrink-0" />
                        Not acknowledged
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-muted-foreground">
                    {acknowledgement ? acknowledgement.at : "-"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <Button variant="outline" onClick={exportReport}>
            <ExcelIcon className="me-2 size-[18px]" />
            Acknowledgement Report
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The versions of one circular, oldest first: back along what each corrected
 * (`supersedes`), then on along what replaced it (`supersededBy`).
 */
function versionsOf(circular, circulars) {
  const byId = new Map(circulars.map((one) => [one.id, one]));
  const chain = [byId.get(circular.id) || circular];
  for (let one = chain[0]; one.supersedes && byId.has(one.supersedes) && chain.length < 100; ) {
    one = byId.get(one.supersedes);
    chain.unshift(one);
  }
  for (let one = chain[chain.length - 1]; one.supersededBy && byId.has(one.supersededBy) && chain.length < 100; ) {
    one = byId.get(one.supersededBy);
    chain.push(one);
  }
  return chain;
}
