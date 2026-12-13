import { api } from "../client";

/**
 * Finance > Payroll (/payroll): one month's salaries for everybody.
 *
 * The server works every figure out from the records (salary, allowances,
 * loans, advances, leave, penalties) and keeps them once calculated; the page
 * never adds money up itself. A month is "Not Calculated" (a live preview),
 * then Draft, Pending Approval, Approved (locked), Partially Paid and Paid.
 */
const post = (path, body) => api("payroll/" + path, { method: "POST", body }).then((j) => j.data);

export const payrollApi = {
  month: (month) => api("payroll", { query: { month } }).then((j) => j.data),
  calculate: (month) => post("calculate", { month }),
  submit: (month) => post("submit", { month }),
  approve: (month) => post("approve", { month }),
  sendBack: (month, reason) => post("return", { month, reason }),
  reopen: (month, reason) => post("reopen", { month, reason }),
  hold: (month, lineId, reason) => post("hold", { month, lineId, reason }),
  release: (month, lineId) => post("release", { month, lineId }),
  /** { paidOn, bankAccountId, reference, lineIds?, document? } - multipart when a document is attached. */
  pay: (month, payment) => post("pay", { month, ...payment }),
  documentPath: (lineId) => "payroll/lines/" + lineId + "/document",
};

/** The signed-in person's notices, for the bell. */
export const noticesApi = {
  list: () => api("notices").then((j) => j.data),
  readAll: () => api("notices/read", { method: "POST", body: {} }),
};
