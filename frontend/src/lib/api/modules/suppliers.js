import { api, fetchAll } from "../client";
import { registerLoader } from "../session";
import { replaceAll, upsert } from "../store";
import { initialSuppliers } from "@/pages/suppliers/supplierData";

/**
 * Suppliers (/suppliers). The directory is kept on the server: the Suppliers
 * page adds and edits there (management only), and an invoice claim registers
 * a supplier it does not know - after which the directory is read back.
 */

export function supplierFromApi(s) {
  return {
    id: s.id,
    supplierId: s.supplierNo,
    partnerType: s.partnerType || "Supplier",
    name: s.name,
    category: s.category || "",
    // The directory writes "-" where a supplier has no tax number.
    commercialRegistration: s.commercialRegistration || "-",
    taxIdentificationNumber: s.taxIdentificationNumber || "",
    vatNumber: s.vatNumber || "-",
    bank: s.bank || "",
    accountNumber: s.accountNumber || "",
    iban: s.iban || "",
    swift: s.swift || "",
    accountHolderName: s.accountHolderName || "",
    communicationLanguage: s.communicationLanguage || "",
    phone: s.phone || "",
    email: s.email || "",
    notes: s.notes || "",
    status: s.status || "Active",
    documents: (s.documents || []).map(documentFromApi),
    paymentsTotal: Number(s.paymentsTotal || 0),
    pendingCount: Number(s.pendingCount || 0),
    pendingAmount: Number(s.pendingAmount || 0),
    ...(s.autoRegistered ? { source: "AI invoice analysis" } : {}),
  };
}

/** A paper on a partner's file. */
export function documentFromApi(d) {
  return {
    id: d.id,
    type: d.type,
    number: d.documentNumber || "",
    expiry: d.expiry || "",
    fileName: d.fileName || "",
    fileSize: d.fileSize || 0,
    uploadedAt: d.uploadedAt || "",
    downloadPath: d.downloadPath || "",
    // Versions (Part II 9): the copy that replaced this one, and who filed it.
    replacedById: d.replacedById || null,
    uploadedByName: d.uploadedByName || "",
  };
}

/** What was typed, or null: an empty field and the directory's "-" both mean none. */
const filled = (value) => {
  const text = String(value ?? "").trim();
  return text && text !== "-" ? text : null;
};

/** The fields the server keeps, out of the form's record. */
const FIELDS = [
  "partnerType",
  "name",
  "category",
  "commercialRegistration",
  "taxIdentificationNumber",
  "vatNumber",
  "bank",
  "accountNumber",
  "iban",
  "swift",
  "accountHolderName",
  "communicationLanguage",
  "phone",
  "email",
  "notes",
  "status",
];

/** A supplier as the API takes it: only the fields the record carries. */
function supplierToApi(record) {
  const body = {};
  FIELDS.forEach((field) => {
    if (field in record) body[field] = filled(record[field]);
  });
  // A supplier is Active unless it says otherwise; an empty status is not sent.
  if (body.status === null) delete body.status;
  if (body.partnerType === null) delete body.partnerType;
  // The short window inside the invoice forms asks only for the basics.
  if (record.brief) body.brief = true;
  return body;
}

/** Every answer replaces the supplier on the list it came from. */
const keep = (json) => upsert(initialSuppliers, supplierFromApi(json.data));

export const suppliersApi = {
  /** Adds a supplier; the server numbers it (SUP-017). */
  async create(record) {
    return keep(await api("suppliers", { method: "POST", body: supplierToApi(record) }));
  },

  /** Changes what `changes` carries and leaves the rest as it is. */
  async update(id, changes) {
    return keep(await api(`suppliers/${id}`, { method: "PATCH", body: supplierToApi(changes) }));
  },

  /**
   * Partners already on record like the one being added (Part II 7): same
   * CR, VAT or tax number, email, phone, or a near name. Each match says
   * whether saving will refuse it (`blocking`).
   */
  async duplicateCheck({ name, commercialRegistration, vatNumber, taxIdentificationNumber, email, phone, except }) {
    const body = { name, commercialRegistration, vatNumber, taxIdentificationNumber, email, phone, except };
    return (await api("suppliers/duplicate-check", { method: "POST", body })).data.matches;
  },

  /** Reads a paper into Add Business Partner's fields: { type, fields, expiry }. */
  async readPaper(file, type) {
    return (await api("suppliers/papers/read", { method: "POST", body: { file, type: type || null } })).data;
  },

  /** Files a paper on the partner: { type, file, expiry }; `replaces` keeps the copy it replaces as a version. */
  async uploadDocument(id, { type, file, expiry, documentNumber, replaces }) {
    return documentFromApi(
      (await api(`suppliers/${id}/documents`, { method: "POST", body: { type, file, expiry, documentNumber, replaces: replaces || null } })).data
    );
  },

  /** Every change to the partner's details: field, from, to, by, at (Part II 8). */
  async history(id) {
    return (await api(`suppliers/${id}/history`)).data;
  },

  /** The invoice claims that name the partner: paid, and still to be paid. */
  async transactions(id) {
    return (await api(`suppliers/${id}/transactions`)).data;
  },
};

/** The directory as the server has it now. */
export async function loadSuppliers() {
  return (await fetchAll("suppliers", {}, 200)).map(supplierFromApi);
}

registerLoader("suppliers", async () => {
  replaceAll(initialSuppliers, await loadSuppliers());
});
