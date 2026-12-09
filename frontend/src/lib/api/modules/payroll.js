import { api } from "../client";

/**
 * Finance > Payroll (/payroll): one month's salaries for everybody.
 *
 * The server works every figure out from the records (salary, allowances,
 * loans, advances, leave, penalties) and keeps them once calculated; the page
 * never adds money up itself. A month is "Not Calculated" (a live preview),
 * then Draft, Approved (locked) and Paid.
 */
export const payrollApi = {
  month: (month) => api("payroll", { query: { month } }).then((j) => j.data),
  calculate: (month) => api("payroll/calculate", { method: "POST", body: { month } }).then((j) => j.data),
  approve: (month) => api("payroll/approve", { method: "POST", body: { month } }).then((j) => j.data),
  pay: (month, paidOn) => api("payroll/pay", { method: "POST", body: { month, paidOn } }).then((j) => j.data),
};
