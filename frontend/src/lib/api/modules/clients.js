import { api } from "../client";

/**
 * Clients (/clients) - the client's Clients sheets: the list and its cards,
 * Add New Client's six steps, and a client's papers and contracts.
 */

export const CLIENT_TYPES = ["Individual", "Company", "Other Entity"];
export const CONTRACT_TYPES = ["Standing Agreement", "Matter-Specific Agreement", "No Contract Currently"];
export const POA_STATUSES = ["Available", "Not Available"];
export const BRANCHES = ["All Branches", "Muscat", "Salalah"];
export const LANGUAGES = ["Arabic", "English"];

/** The upload cards of each type (sheet 5): its photo or logo, then the required papers; the last is always "Add Other Document". */
export const CLIENT_DOCUMENTS = {
  Individual: [
    { key: "photo", type: "Profile Photo", label: "Profile Photo", required: false },
    { key: "identity", type: "Identity Card", label: "Identity Card", note: "(Civil ID)", required: true },
    { key: "poa", type: "Power of Attorney", label: "Power of Attorney", note: "(POA)", required: true },
    { key: "contract", type: "Contract", label: "Contract", required: true },
    { key: "bank", type: "Bank Account Confirmation Letter", label: "Bank Account Confirmation Letter", required: true },
  ],
  Company: [
    { key: "photo", type: "Company Logo", label: "Company Logo", required: false },
    { key: "cr", type: "Commercial Registration", label: "Commercial Registration", note: "(CR)", required: true },
    { key: "poa", type: "Power of Attorney", label: "Power of Attorney", note: "(POA)", required: true },
    { key: "chamber", type: "Chamber of Commerce Certificate", label: "Oman Chamber of Commerce & Industry Certificate", required: true },
    { key: "tax", type: "Tax Certificate", label: "Tax Certificate", required: true },
    { key: "vat", type: "VAT Certificate", label: "VAT Certificate", required: true },
    { key: "contract", type: "Contract", label: "Contract", required: true },
    { key: "bank", type: "Bank Account Confirmation Letter", label: "Bank Account Confirmation Letter", required: true },
  ],
  "Other Entity": [
    { key: "photo", type: "Entity Logo", label: "Entity Logo", required: false },
    { key: "cr", type: "Commercial Registration", label: "Commercial Registration", note: "(CR)", required: true },
    { key: "poa", type: "Power of Attorney", label: "Power of Attorney", note: "(POA)", required: true },
    { key: "contract", type: "Contract", label: "Contract", required: true },
    { key: "bank", type: "Bank Account Confirmation Letter", label: "Bank Account Confirmation Letter", required: true },
  ],
};
export const OTHER_DOCUMENT = { key: "other", type: "Other", label: "Add Other Document", note: "(Optional)", required: false };

/** The papers the reader can read into fields, by card. */
export const READABLE = { identity: "identity", cr: "cr", poa: "poa" };

export const clientsApi = {
  list: async () => (await api("clients")).data,
  get: async (id) => (await api("clients/" + id)).data,
  nextNumber: async () => (await api("clients/next-number")).data.clientNo,
  create: async (body) => (await api("clients", { method: "POST", body })).data,
  update: async (id, body) => (await api("clients/" + id, { method: "PATCH", body })).data,
  // Before Make Inactive: what is still open, and the status history (Part II 7.1, 7.2).
  statusCheck: async (id) => (await api("clients/" + id + "/status-check")).data,
  // Every change to the client's details: field, from, to, by, at (Part II 8).
  history: async (id) => (await api("clients/" + id + "/history")).data,
  cancel: (id) => api("clients/" + id, { method: "DELETE" }),
  conflictCheck: async (body) => (await api("clients/conflict-check", { method: "POST", body })).data,
  /** Possible conflicts sent for an authorised lawyer's review (Part II 7): { data: rows, meta: { canReview } }. */
  conflictChecks: (id) => api("clients/" + id + "/conflict-checks"),
  reviewConflict: async (id, checkId, { decision, note }) =>
    (await api("clients/" + id + "/conflict-checks/" + checkId + "/review", { method: "POST", body: { decision, note: note || null } })).data,
  readPaper: async (file, typeKey) =>
    (await api("clients/papers/read", { method: "POST", body: { file, typeKey: typeKey || null } })).data,
  // `replaces`: the copy this one replaces, kept as an earlier version (Part II 9).
  uploadDocument: async (id, { type, file, documentNumber, expiry, replaces }) =>
    (await api("clients/" + id + "/documents", { method: "POST", body: { type, file, documentNumber, expiry, replaces: replaces || null } })).data,
  deleteDocument: (id, documentId) => api("clients/" + id + "/documents/" + documentId, { method: "DELETE" }),
  addContract: async (id, body) => (await api("clients/" + id + "/contracts", { method: "POST", body })).data,
  deleteContract: (id, contractId) => api("clients/" + id + "/contracts/" + contractId, { method: "DELETE" }),
  /** The client's cases, for the Cases window: { data: rows, meta: { executionOrders } }. Empty until the Cases module keeps them. */
  cases: (id) => api("clients/" + id + "/cases"),
  /** The client's invoices, for the Client Invoices window: { data: rows }. */
  invoices: (id) => api("clients/" + id + "/invoices"),
};

/** The firm's own accounts, for "Our Receiving Bank Account". */
export const firmAccounts = async () => (await api("bank-accounts")).data;
