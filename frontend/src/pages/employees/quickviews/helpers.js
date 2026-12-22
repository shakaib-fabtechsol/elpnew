/** Helpers the windows opened from the Employees table share (see parts.jsx). */

/** "2026-11-07" -> "07/11/2026"; a dash for nothing. */
export const shortDate = (iso) => {
  if (!iso) return "–";
  const [y, m, d] = String(iso).slice(0, 10).split("-");
  return d && m && y ? `${d}/${m}/${y}` : iso;
};

/**
 * The tints a summary card can wear: the colour of its corner gradient and
 * border (fed to the shared .stat-card surface), its icon tile and figure.
 * Purple is drawn as soft blue (client, 19 Dec 2026).
 */
const TINT = {
  blue: { card: "[--card-tint:59_130_246]", icon: "text-blue-600", iconTile: "bg-blue-50", tile: "bg-blue-50", figure: "text-primary" },
  green: { card: "[--card-tint:16_185_129]", icon: "text-emerald-600", iconTile: "bg-emerald-50", tile: "bg-emerald-50", figure: "text-emerald-600" },
  purple: { card: "[--card-tint:59_130_246]", icon: "text-blue-600", iconTile: "bg-blue-50", tile: "bg-blue-50", figure: "text-blue-700" },
  orange: { card: "[--card-tint:249_115_22]", icon: "text-orange-500", iconTile: "bg-orange-50", tile: "bg-orange-50", figure: "text-orange-500" },
  red: { card: "[--card-tint:239_68_68]", icon: "text-red-600", iconTile: "bg-red-50", tile: "bg-red-50", figure: "text-red-700" },
};
export const tintOf = (tone) => TINT[tone] || TINT.blue;
/** Whether one filter group lets a value through: nothing chosen lets all. */
export const allows = (chosen, value) =>
  Array.isArray(chosen) ? !chosen.length || chosen.includes(value) : !chosen || chosen === "all" || chosen === value;
