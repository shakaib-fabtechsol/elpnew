import { useState } from "react";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";

/**
 * A table's columns as one person keeps them: which show, and in what order.
 *
 * Saved as soon as something changes, under the person signed in and the
 * table, in this browser. Only what they changed from the table's own default
 * is kept, so a column added to the system later appears where its table puts
 * it rather than being lost behind an old choice.
 */
const keyFor = (tableId) =>
  "sadeed.columns." + (CURRENT_USER.email || CURRENT_USER.employeeId || "user") + "." + tableId;

function read(tableId) {
  try {
    const kept = JSON.parse(localStorage.getItem(keyFor(tableId)) || "null");
    return kept && typeof kept === "object" ? kept : {};
  } catch {
    return {};
  }
}

/** The page's own path without record numbers: one layout for every record. */
const place = () => window.location.pathname.replace(/\/\d+(?=\/|$)/g, "/:id");

/** What the person chose for a table, and the ways to change it. */
export function useTableColumns(columns, name) {
  const [tableId] = useState(() => place() + "#" + name);
  const [kept, setKept] = useState(() => read(tableId));

  const save = (next) => {
    setKept(next);
    try {
      if (Object.keys(next).length) localStorage.setItem(keyFor(tableId), JSON.stringify(next));
      else localStorage.removeItem(keyFor(tableId));
    } catch {
      // Full or blocked storage: the choice holds until the page is left.
    }
  };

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
    resetColumns: () => save({}),
    customised: Object.keys(kept).length > 0,
  };
}
