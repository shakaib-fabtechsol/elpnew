import { useState } from "react";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { usePreference } from "@/lib/preferences";

/**
 * A table's layout as one person keeps it: which columns show, in what
 * order, and how many rows a page holds.
 *
 * Kept on the server under the person's account, so it follows them to any
 * device (SADEED Design System, Part I 3.2). Only what they changed from the
 * table's own default is kept, so a column added to the system later appears
 * where its table puts it rather than being lost behind an old choice.
 */
const legacyKeyFor = (tableId) =>
  "sadeed.columns." + (CURRENT_USER.email || CURRENT_USER.employeeId || "user") + "." + tableId;

/** The page's own path without record numbers: one layout for every record. */
const place = () => window.location.pathname.replace(/\/\d+(?=\/|$)/g, "/:id");

/** What the person chose for a table, and the ways to change it. */
export function useTableColumns(columns, name) {
  const [tableId] = useState(() => place() + "#" + name);
  const [stored, save] = usePreference("table:" + tableId, {}, legacyKeyFor(tableId));
  const kept = stored && typeof stored === "object" ? stored : {};

  // { [column]: true | false } - hidden or not, where the person has said.
  const said = kept.hidden || {};
  const hiddenKeys = new Set(
    columns.filter((column) => said[column.key] ?? Boolean(column.hidden)).map((column) => column.key)
  );

  const order = kept.order || [];
  const ordered = (() => {
    if (!order.length) return columns;
    const list = order.map((key) => columns.find((column) => column.key === key)).filter(Boolean);
    // A column the saved order does not know goes after the one it follows
    // in the table's own order.
    columns.forEach((column, index) => {
      if (list.includes(column)) return;
      const before = columns.slice(0, index).reverse().find((one) => list.includes(one));
      list.splice(before ? list.indexOf(before) + 1 : 0, 0, column);
    });
    return [
      ...list.filter((column) => column.key !== "actions"),
      ...list.filter((column) => column.key === "actions"),
    ];
  })();

  const toggleColumn = (key) =>
    save({ ...kept, hidden: { ...said, [key]: !hiddenKeys.has(key) } });

  /** Puts one column where another is; the rest close up around it. */
  const moveColumn = (key, to) => {
    const keys = ordered.map((column) => column.key);
    const from = keys.indexOf(key);
    const at = keys.indexOf(to);
    if (from < 0 || at < 0 || from === at) return;
    keys.splice(from, 1);
    keys.splice(at, 0, key);
    save({ ...kept, order: keys });
  };

  return {
    hiddenKeys,
    ordered,
    toggleColumn,
    moveColumn,
    // Reset puts the columns back; the rows per page the person chose stay.
    resetColumns: () => save(kept.rows ? { rows: kept.rows } : {}),
    customised: Boolean(kept.hidden || kept.order),
    // Rows per page, as the person last chose it for this table.
    keptRows: kept.rows,
    keepRows: (rows) => save({ ...kept, rows }),
  };
}
