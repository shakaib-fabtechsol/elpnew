import { downloadCsv } from "@/lib/csv";
import { changeOf, formatValue } from "./format";
import { longDate } from "./period";

/**
 * Dashboard Reports (Part III 10.7): the chosen category's figures, charts
 * (as their numbers) and tables, exactly as shown for the applied filters,
 * as a PDF with the firm's branding, reporting period and generation date,
 * or as a spreadsheet.
 *
 * `report` = { firmName, logo (an image URL or ""), category, data (the
 * category as shown), filterLines (the filters in words) }.
 */

const stamp = () => {
  const d = new Date();
  return longDate(d.toISOString().slice(0, 10)) + " " + String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
};

const fileName = (report, ext) =>
  ("Firm Dashboard - " + report.category + " - " + (report.data?.applied?.from || "") + " to " + (report.data?.applied?.to || "")).replace(/[^\w\- ]+/g, "") + "." + ext;

/** Every section of the category as titled rows of cells, the same for both formats. */
function sections(data) {
  const out = [];
  if (data.kpis?.length) {
    out.push({
      title: "Key Figures",
      head: ["Figure", "Value", "Previous Period", "Change", "Basis"],
      rows: data.kpis.map((k) => {
        const change = changeOf(k);
        return [k.label, formatValue(k.value, k.format), change ? change.previous : "", change ? change.text : "", k.kind === "balance" ? "Balance" : "In period"];
      }),
    });
  }
  (data.charts || []).forEach((chart) => {
    const series = chart.series || [];
    const labels = series[0]?.points?.map((p) => p.label) || [];
    out.push({
      title: chart.title,
      head: ["", ...series.map((s) => s.name || "Value")],
      rows: labels.map((label, i) => [label, ...series.map((s) => formatValue(s.points[i]?.value, chart.format))]),
    });
  });
  (data.tables || []).forEach((table) => {
    out.push({
      title: table.title,
      head: table.columns.map((c) => c.label),
      rows: (table.rows || []).map((row) => table.columns.map((c) => (c.format ? formatValue(row[c.key], c.format) : row[c.key] ?? ""))),
    });
  });
  const items = data.insights?.items || [];
  if (items.length) {
    out.push({ title: "Insights", head: ["Level", "Finding"], rows: items.map((i) => [String(i.level || "").replace(/^./, (c) => c.toUpperCase()), i.text]) });
  }
  return out;
}

/** The firm's logo as a data URL jsPDF can draw, or null where there is none or it cannot be read. */
async function logoData(url) {
  if (!url) return null;
  try {
    const blob = await (await fetch(url)).blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportPdf(report) {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const left = 15;
  const right = 195;
  const bottom = 282;
  const navy = [53, 79, 107];
  const ink = [31, 42, 55];
  const grey = [91, 107, 124];
  let y = 16;

  // Branding: the firm's logo and display name, SADEED beside them, smaller.
  const logo = await logoData(report.logo);
  let textLeft = left;
  if (logo) {
    try {
      const props = doc.getImageProperties(logo);
      const h = 14;
      const w = Math.min(36, (props.width / props.height) * h);
      doc.addImage(logo, left, y - 6, w, h);
      textLeft = left + w + 5;
    } catch {
      textLeft = left;
    }
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(...navy);
  doc.text(report.firmName, textLeft, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...grey);
  doc.text("SADEED", right, y, { align: "right" });
  y += 6;
  doc.setFontSize(9);
  doc.text("Firm Dashboard Report", textLeft, y);
  y += 10;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(...ink);
  doc.text(report.category, left, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...grey);
  [...report.filterLines, "Balances as of " + longDate(report.data?.applied?.asOf || report.data?.applied?.to), "Generated on " + stamp()].forEach((line) => {
    doc.text(line, left, y);
    y += 4.5;
  });
  if (report.data?.sample) {
    doc.setTextColor(162, 82, 15);
    doc.text("Sample data: this module does not keep its records in SADEED yet.", left, y);
    y += 4.5;
  }
  y += 3;

  const ensure = (needed) => {
    if (y + needed > bottom) {
      doc.addPage();
      y = 18;
    }
  };

  sections(report.data).forEach((section) => {
    ensure(18);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...navy);
    doc.text(section.title, left, y);
    y += 5;
    const cols = section.head.length;
    const widths = cols === 2 && section.title === "Insights" ? [25, right - left - 25] : Array(cols).fill((right - left) / cols);
    const row = (cells, bold) => {
      const lines = cells.map((cell, i) => doc.splitTextToSize(String(cell ?? ""), widths[i] - 2));
      const height = Math.max(...lines.map((l) => l.length)) * 4 + 2;
      ensure(height);
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(...(bold ? navy : ink));
      if (bold) {
        doc.setFillColor(241, 245, 249);
        doc.rect(left, y - 3.5, right - left, height, "F");
      }
      let x = left;
      lines.forEach((l, i) => {
        doc.text(l, x + 1, y);
        x += widths[i];
      });
      y += height;
      doc.setDrawColor(226, 232, 240);
      doc.line(left, y - 3, right, y - 3);
    };
    row(section.head, true);
    section.rows.forEach((cells) => row(cells, false));
    y += 4;
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i += 1) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...grey);
    doc.text(report.firmName + " · " + report.category + " · Page " + i + " of " + pages, left, 290);
  }
  doc.save(fileName(report, "pdf"));
}

/** The same sections, one under the other, as a CSV that opens in Excel. */
export function exportExcel(report) {
  const esc = (v) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [
    [report.firmName],
    ["Firm Dashboard – " + report.category],
    ...report.filterLines.map((l) => [l]),
    ["Generated on " + stamp()],
    [],
  ];
  sections(report.data).forEach((section) => {
    lines.push([section.title], section.head, ...section.rows, []);
  });
  downloadCsv(lines.map((cells) => cells.map(esc).join(",")).join("\n"), fileName(report, "csv"));
}
