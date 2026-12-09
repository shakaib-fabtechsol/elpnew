import { api } from "../client";

/**
 * Finance > Financial Requests (/financial-requests): every request for money
 * on the SADEED workflow - salary advances, loans, financial assistance,
 * allowances and entitlements, bonuses - read together, as far as the
 * signed-in person's record access reaches, with the stage figures.
 *
 *   { data: [row], totals: { administration, accounting, approved, rejected } }
 */
export const financialRequestsApi = {
  list: () => api("financial-requests"),
};
