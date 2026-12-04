/** Helpers the windows opened from the Employees table share (see parts.jsx). */

/** "2026-11-07" -> "07/11/2026"; a dash for nothing. */
export const shortDate = (iso) => {
  if (!iso) return "–";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

/** The tints a summary card can wear: its background, icon and figure. */
const TINT = {
  blue: { card: "border-blue-100 bg-blue-50/80", icon: "text-blue-600", tile: "bg-blue-100/70", figure: "text-primary" },
  green: { card: "border-emerald-100 bg-emerald-50/80", icon: "text-emerald-600", tile: "bg-emerald-100/70", figure: "text-emerald-600" },
  purple: { card: "border-violet-100 bg-violet-50/80", icon: "text-violet-600", tile: "bg-violet-100/70", figure: "text-violet-700" },
  orange: { card: "border-orange-100 bg-orange-50/80", icon: "text-orange-500", tile: "bg-orange-100/70", figure: "text-orange-500" },
  red: { card: "border-red-100 bg-red-50/80", icon: "text-red-600", tile: "bg-red-100/70", figure: "text-red-700" },
};
export const tintOf = (tone) => TINT[tone] || TINT.blue;
/** Whether one filter group lets a value through: nothing chosen lets all. */
export const allows = (chosen, value) =>
  Array.isArray(chosen) ? !chosen.length || chosen.includes(value) : !chosen || chosen === "all" || chosen === value;
