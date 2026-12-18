/** Whether a stored value counts as a choice somebody made. */
const chosen = (value) =>
  Array.isArray(value)
    ? value.length > 0
    : value && typeof value === "object"
      ? Boolean(value.from || value.to)
      : Boolean(value) && value !== "all";

/**
 * The filters in force, each as one removable tag.
 *
 * Exported because the same tags are shown twice - inside the panel, and on
 * the row under the table - and two readings of "what is this list narrowed
 * by" would disagree the first time a group changed its wording.
 *
 * A group where any number may be chosen yields one tag per choice; a group
 * where one may be chosen yields one tag.
 */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso) => {
  const [y, m, d] = String(iso).split("-");
  return d + " " + (MONTHS[Number(m) - 1] || m) + " " + y;
};

/**
 * A date range's tag, for a "dates" group that words none of its own:
 * "01 Dec 2026 – 31 Dec 2026", "From 01 Dec 2026", "Until 31 Dec 2026".
 * A range a dashboard link brought in (Part III 10.2) reads the same.
 */
export const rangeLabel = ({ from, to } = {}) =>
  from && to ? day(from) + " – " + day(to) : from ? "From " + day(from) : "Until " + day(to);

export function filterChips(fields, value) {
  return fields.flatMap((field) => {
    const held = value[field.key];
    if (!chosen(held)) return [];
    // A group may word its own tag (a date range); else its option's label.
    const options = typeof field.options === "function" ? field.options(value) : field.options;
    const say = (one) =>
      field.say ? field.say(one) : field.type === "dates" ? rangeLabel(one) : options?.find((option) => option.value === one)?.label || one;

    return Array.isArray(held)
      ? held.map((one) => ({
          key: field.key + ":" + one,
          field: field.key,
          option: one,
          label: field.label,
          value: say(one),
        }))
      : [
          {
            key: field.key,
            field: field.key,
            label: field.label,
            value: say(held),
          },
        ];
  });
}

/** What is left in force once one tag is dropped. */
export function withoutChip(value, chip) {
  const next = { ...value };
  if (chip.option) {
    const held = (next[chip.field] || []).filter((one) => one !== chip.option);
    if (held.length) next[chip.field] = held;
    else delete next[chip.field];
  } else {
    delete next[chip.field];
  }
  return next;
}
