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
  /** Part V 19.16: the engine's findings, why the month moved, and the cost trend. */
  intelligence: (month) => api("payroll/intelligence", { query: { month } }).then((j) => j.data),
  /** The AI's reading of those, and its answer to a question (management only). */
  explain: (month, question) => post("intelligence/explain", { month, question: question || null }),
  /** Puts an Excel export on the payroll's record (Part V 19.17); refused without the export permission. */
  exported: (month, scope, rows) => post("exported", { month, scope, rows }),
  documentPath: (lineId) => "payroll/lines/" + lineId + "/document",
};

/** The signed-in person's notices, for the bell. */
export const noticesApi = {
  list: () => api("notices").then((j) => j.data),
  readAll: () => api("notices/read", { method: "POST", body: {} }),
};
