import { useState } from "react";
import { Printer } from "lucide-react";
import DataTable from "@/components/shared/DataTable";
import ExcelIcon from "@/components/shared/ExcelIcon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { downloadCsv, toCsv } from "@/lib/csv";
import { printTable } from "@/lib/printTable";

/**
 * A client's cases, or unpaid invoices, over the list: the table, and the two
 * ways to take it away - Print and Export to Excel.
 */
export default function ClientListWindow({ open, onClose, title, client, columns, rows, itemLabel, fileName }) {
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const heading = title + (client ? " · " + client.name : "");
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-h-[90vh] w-[min(1100px,95vw)] max-w-none">
        <DialogHeader>
          <DialogTitle>{heading}</DialogTitle>
          <DialogDescription>{client?.clientNo}</DialogDescription>
        </DialogHeader>
        <DataTable
          columns={columns}
          data={rows}
          itemLabel={itemLabel}
          tableId={itemLabel}
          keepOrder
          freezeHeader={false}
          showExport={false}
          enableColumnSearch={false}
          searchPlaceholder={"Search " + itemLabel + "..."}
          currentPage={currentPage}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />
        <div className="flex flex-wrap items-center gap-3 border-t border-container-border pt-4">
          <Button type="button" variant="outline" onClick={() => printTable(heading, columns, rows)}>
            <Printer aria-hidden="true" />
            Print
          </Button>
          <Button type="button" variant="outline" onClick={() => downloadCsv(toCsv(columns, rows), fileName)}>
            <ExcelIcon className="size-5" />
            Export to Excel
          </Button>
          <Button type="button" variant="cancel" className="ms-auto" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
