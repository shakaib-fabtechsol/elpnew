import { rawSortValue } from "./sorting";

const escape = (text) =>
  String(text ?? "").replace(/[&<>"]/g, (one) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[one]);

/**
 * A table on a sheet of its own, sent to the printer. Drawn with the
 * system's own font, so an amount carries the Rial sign as it does on screen.
 */
export function printTable(title, columns, rows) {
  const page = window.open("", "_blank");
  if (!page) return;
  const shown = columns.filter((column) => column.header && column.key !== "actions");
  const side = (column) => (column.align === "end" ? "end" : "start");
  const face = (weight) =>
    `@font-face{font-family:"SADEED Sans";font-weight:${weight};src:url("${window.location.origin}/fonts/SadeedSans-${weight}-latin.woff2") format("woff2")}`;
  page.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>${face(400)}${face(700)}` +
      `body{font-family:"SADEED Sans",sans-serif;color:#354F6B;padding:24px}h1{font-size:18px}` +
      `table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:6px 8px}th{background:#f1f5f9}</style></head><body>` +
      `<h1>${escape(title)}</h1><table><thead><tr>` +
      shown.map((column) => `<th style="text-align:${side(column)}">${escape(column.header)}</th>`).join("") +
      "</tr></thead><tbody>" +
      (rows.length
        ? rows
            .map(
              (row) =>
                "<tr>" +
                shown.map((column) => `<td style="text-align:${side(column)}">${escape(rawSortValue(column, row))}</td>`).join("") +
                "</tr>"
            )
            .join("")
        : `<tr><td colspan="${shown.length}" style="text-align:center">Nothing to show</td></tr>`) +
      "</tbody></table></body></html>"
  );
  page.document.close();
  page.onafterprint = () => page.close();
  page.document.fonts.ready.then(() => page.print());
}
