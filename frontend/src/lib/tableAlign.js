/**
 * Which way each column of a table reads - the SAP Fiori rule, system-wide:
 *
 *   start    words, names, descriptions, file, case and reference numbers,
 *            IDs, phone, email, statuses
 *   end      amounts, numbers, percentages, dates, times
 *   center   a lone icon (a tick, a download, an action)
 *
 * Read from what a column's cells hold rather than written on each column, so
 * the shared tables, the tables drawn by hand and any table added later all
 * follow the one rule, and a heading can never point another way from its
 * figures. Cells are marked `data-col`; index.css draws the mark. A heading
 * with `data-type` (a DataTable column's `align`) settles the matter itself.
 */
const BLANK = /^[-–—\s]*$|^n\/a$|^not (set|recorded)$/i;

const MONTH = "(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*";
const FIGURE = [
  // 1,500.000 OMR | OMR 300 | -12.5 | 12% | 15 days | 2 of 5
  /^[-+(]?\s*(?:OMR\s*)?[-+]?\d[\d,]*(?:\.\d+)?\s*\)?\s*(?:OMR|%|days?|months?|years?|hours?|hrs?|mins?|minutes?|installments?|cases?)?$/i,
  /^\d+\s*(?:\/|of)\s*\d+$/i,
  // 02/12/2026 | 2026-12-02 | 02-12-2026
  /^\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}(?:[,\s].*)?$/,
  // 2 Dec 2026 | Wed, 2 Dec 2026 | Dec 2, 2026 | December 2026
  new RegExp("^(?:[a-z]{3,9},?\\s+)?\\d{1,2}[\\s-]" + MONTH + "[\\s,-]+\\d{2,4}(?:[,\\s].*)?$", "i"),
  new RegExp("^" + MONTH + "\\s+(?:\\d{1,2},?\\s+)?\\d{4}(?:[,\\s].*)?$", "i"),
  // 9:30 AM
  /^\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]m)?(?:\s*[-–—]\s*\d{1,2}:\d{2}(?:\s*[ap]m)?)?$/i,
];
const isFigure = (text) => FIGURE.some((shape) => shape.test(text));

/** A heading over figures that name something rather than count it. */
const NAMES_A_THING =
  /^(#|s\.?\s*no\.?)$|\b(no\.?|id|iban|phone|mobile|gsm|contact|code|ref(erence)?|serial|passport|cr|vatin|account|card|file|poa|p\.?o\.?\s*box|postal)\b|\bnumber$/i;
/** A heading over figures, said when its column is empty. */
const COUNTS_A_THING =
  /\b(date|time|amount|total|salary|balance|fees?|paid|unpaid|value|price|cost|vat|percentage|rate|expiry|days|deadline|due|net|gross)\b|%|\(OMR\)/i;

/** The first piece of text in a cell: what it says before its smaller lines. */
function firstText(cell) {
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  let text = "";
  let holder = null;
  while (walker.nextNode()) {
    const piece = walker.currentNode.nodeValue.trim();
    if (!piece || walker.currentNode.parentElement.closest(".sr-only, svg, [hidden]")) continue;
    const line = walker.currentNode.parentElement.closest("p, div, li, button, td, th");
    // Pieces on one line read as one: "1,500.000" and "OMR" beside it.
    if (holder && line !== holder) break;
    holder = line;
    text += (text ? " " : "") + piece;
  }
  return text;
}

function kindOfCell(cell) {
  if (cell.querySelector("input:not([type=checkbox]):not([type=radio]), select, textarea, [role=combobox]")) return "field";
  const text = firstText(cell);
  if (text) return BLANK.test(text) ? "blank" : isFigure(text) ? "figure" : "text";
  return cell.querySelector("svg, img, input, button") ? "icon" : "blank";
}

function alignmentOf(heading, cells) {
  const said = heading?.dataset.type;
  if (said) return said;
  const title = heading ? heading.textContent.trim() : "";
  const kinds = new Set(cells.map(kindOfCell));
  kinds.delete("blank");
  if (!kinds.size) return !NAMES_A_THING.test(title) && COUNTS_A_THING.test(title) ? "end" : "start";
  if (kinds.size > 1) return "start";
  if (kinds.has("icon")) return "center";
  if (kinds.has("figure")) return NAMES_A_THING.test(title) ? "start" : "end";
  return "start";
}

/** A row's cells by the column they stand in; one spanning several is nobody's. */
function byColumn(row) {
  const out = [];
  for (const cell of row.cells) {
    if (cell.colSpan > 1) for (let i = 0; i < cell.colSpan; i += 1) out.push(null);
    else out.push(cell);
  }
  return out;
}

const mark = (cell, align) => {
  if (cell && cell.dataset.col !== align) cell.dataset.col = align;
};

function alignTable(table) {
  // A calendar, or a sheet of facts with no headings, has no columns to align.
  if (!table.tHead || table.getAttribute("role") === "grid" || table.closest("[data-no-align]")) return;
  const heads = [...table.tHead.rows].map(byColumn);
  const body = [...table.tBodies].flatMap((part) => [...part.rows]).filter((row) => !row.hidden && row.getAttribute("aria-hidden") !== "true").map(byColumn);
  const foot = table.tFoot ? [...table.tFoot.rows].map(byColumn) : [];
  const width = Math.max(0, ...heads.map((row) => row.length));
  for (let col = 0; col < width; col += 1) {
    const heading = heads.map((row) => row[col]).find((cell) => cell && cell.textContent.trim()) || null;
    const cells = body.map((row) => row[col]).filter(Boolean);
    const align = alignmentOf(heading, cells.slice(0, 40));
    for (const row of [...heads, ...body, ...foot]) mark(row[col], align);
  }
}

/** Aligns every table there is, and every one that appears or changes. */
export function watchTables(root = document.body) {
  root.querySelectorAll("table").forEach(alignTable);
  new MutationObserver((changes) => {
    const touched = new Set();
    for (const { target, addedNodes } of changes) {
      const at = target.nodeType === Node.ELEMENT_NODE ? target : target.parentElement;
      const around = at?.closest("table");
      if (around) touched.add(around);
      else
        for (const node of addedNodes)
          if (node.nodeType === Node.ELEMENT_NODE) {
            if (node.tagName === "TABLE") touched.add(node);
            else node.querySelectorAll("table").forEach((table) => touched.add(table));
          }
    }
    touched.forEach((table) => table.isConnected && alignTable(table));
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
