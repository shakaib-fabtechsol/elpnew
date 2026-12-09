import { Gavel, Scale, ShoppingCart } from "lucide-react";

/**
 * Financial Requests: the rows the page lists all come from the API
 * (/financial-requests) - every employee money request on the SADEED workflow
 * (salary advances, loans, financial assistance, allowances and entitlements,
 * bonuses), the Payment Requests raised to business partners and the Court
 * Fee Payments - with the card figures, Court Expenses included, counted on
 * the server.
 */

/** The stages, as the cards name them. */
export const STAGES = {
  administration: "Administration Approval",
  accounting: "Accounting Actions",
  approved: "Approved",
  rejected: "Rejected",
};

/** The court payments the firm makes on a case: Court Fees and Litigation Expenses. */
export const COURT_KINDS = {
  courtFee: { label: "Court Fee", icon: Gavel },
  litigation: { label: "Litigation Expense", icon: Scale },
};

/** The icons of the rows the server lists beside the employee requests. */
const ROW_ICONS = { paymentRequest: ShoppingCart, courtFee: Gavel, litigation: Scale };

/** The server's rows, each with the icon its type is drawn with. */
export const withIcons = (rows = []) => rows.map((row) => (ROW_ICONS[row.type] ? { ...row, icon: ROW_ICONS[row.type] } : row));

const NONE = { count: 0, amount: 0 };

/** The cards' figures as the server counted them; nothing until they arrive. */
export const cardTotals = (totals) => ({
  administration: totals?.administration || NONE,
  accounting: totals?.accounting || NONE,
  approved: totals?.approved || NONE,
  rejected: totals?.rejected || NONE,
  court: {
    ...(totals?.court || NONE),
    courtFee: totals?.court?.courtFee || NONE,
    litigation: totals?.court?.litigation || NONE,
  },
});

const today = () => new Date(new Date().setHours(0, 0, 0, 0));

/** Whole days from a date to today: "From 4 Days". */
export function daysSince(iso) {
  if (!iso) return null;
  const then = new Date(String(iso).slice(0, 10) + "T00:00:00");
  return Math.max(0, Math.round((today() - then) / 86400000));
}

/** The age chip's colour: blue while fresh, orange from six days, red past ten. */
export const ageTone = (days) => (days > 10 ? "red" : days > 5 ? "orange" : "blue");
