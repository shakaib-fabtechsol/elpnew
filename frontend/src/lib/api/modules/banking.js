import { api } from "../client";

/**
 * Finance > Banking (/banking/...): book balances, transfers between the
 * firm's accounts, other receipts, imported bank statements and the
 * reconciliation of their lines against SADEED's records.
 *
 * Figures are worked out by the server from the records on every read, so a
 * screen never adds up money itself.
 */
export const bankingApi = {
  dashboard: (month, months) => api("banking/dashboard", { query: { month, months } }).then((j) => j.data),

  accounts: () => api("banking/accounts").then((j) => j.data),
  accountEntries: (id) => api(`banking/accounts/${id}/entries`),

  transfers: () => api("banking/transfers").then((j) => j.data),
  addTransfer: (transfer) => api("banking/transfers", { method: "POST", body: transfer }).then((j) => j.data),

  receipts: () => api("banking/receipts").then((j) => j.data),
  addReceipt: (receipt) => api("banking/receipts", { method: "POST", body: receipt }).then((j) => j.data),

  statements: () => api("banking/statements").then((j) => j.data),
  statement: (id) => api(`banking/statements/${id}`).then((j) => j.data),
  importStatement: (form) => api("banking/statements", { method: "POST", body: form }).then((j) => j.data),

  reconciliation: (statementId) => api("banking/reconciliation", { query: { statementId } }).then((j) => j.data),
  /** The AI's reading: { engine, overview, rows: { [rowId]: { reason, suggestion } }, notes }. */
  explain: (statementId) => api("banking/reconciliation/explain", { query: { statementId } }).then((j) => j.data),
  candidates: (statementId, target) =>
    api("banking/reconciliation/candidates", { query: { statementId, ...target } }).then((j) => j.data),
  history: (statementId, target) =>
    api("banking/reconciliation/history", { query: { statementId, ...target } }).then((j) => j.data),
  match: (statementId, lineId, entryKey) =>
    api("banking/reconciliation/match", { method: "POST", body: { statementId, lineId, entryKey } }).then((j) => j.data),
  reject: (statementId, lineId) =>
    api("banking/reconciliation/reject", { method: "POST", body: { statementId, lineId } }).then((j) => j.data),
  note: (statementId, target, note) =>
    api("banking/reconciliation/note", { method: "POST", body: { statementId, ...target, note } }).then((j) => j.data),
  review: (statementId, target) =>
    api("banking/reconciliation/review", { method: "POST", body: { statementId, ...target } }).then((j) => j.data),
  /** Add to SADEED: a bank line SADEED lacks, entered as an expense or income ({ kind, description, category }) and matched. */
  addToSadeed: (statementId, lineId, entry) =>
    api("banking/reconciliation/add", { method: "POST", body: { statementId, lineId, ...entry } }).then((j) => j.data),
};
