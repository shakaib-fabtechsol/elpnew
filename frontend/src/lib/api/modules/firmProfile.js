import { api } from "../client";
import { registerLoader } from "../session";
import { setExpiringSoonDays } from "@/lib/expiry";

/**
 * The Firm Profile (/firm): the firm's details, its owner or partners, its
 * branches and the papers it was set up from. Loaded at sign-in, because
 * the firm's name heads every page and its branches are offered all over;
 * FirmProvider is told when it arrives.
 */

const blank = (value) => value ?? "";

/** The firm's details as the screens use them. */
export const firmFromApi = (f) => ({
  companyType: f.companyType || "Law Firm",
  nameEn: blank(f.nameEn),
  tradeName: blank(f.tradeName),
  nameAr: blank(f.nameAr),
  // Firm Branding (Part II 11): what the header shows; empty means the legal name.
  displayNameEn: blank(f.displayNameEn),
  displayNameAr: blank(f.displayNameAr),
  mojLicenseNo: blank(f.mojLicenseNo),
  mojLicenseExpiry: blank(f.mojLicenseExpiry),
  mainPhone: blank(f.mainPhone),
  mainEmail: blank(f.mainEmail),
  crNumber: blank(f.crNumber),
  crExpiry: blank(f.crExpiry),
  // The name the older screens read the CR's expiry by.
  crExpiryDate: blank(f.crExpiry),
  taxRegistrationNo: blank(f.taxRegistrationNo),
  taxExpiry: blank(f.taxExpiry),
  vatRegistrationNo: blank(f.vatRegistrationNo),
  vatExpiry: blank(f.vatExpiry),
  chamberNo: blank(f.chamberNo),
  chamberExpiry: blank(f.chamberExpiry),
  address: blank(f.address),
  // Part II 9: days before expiry a paper counts as Expiring Soon.
  expiryReminderDays: Number(f.expiryReminderDays) || 30,
});

export const partnerFromApi = (p) => ({
  id: p.id,
  name: p.name,
  nationality: blank(p.nationality),
  idNumber: blank(p.idNumber),
  ownershipPercent: Number(p.ownershipPercent) || 0,
  active: p.active !== false,
});

/** A branch, with `address` kept for the screens that read it by that name. */
export const branchFromApi = (b) => ({
  id: b.id,
  branchNumber: b.branchNumber,
  name: b.name,
  nameAr: blank(b.nameAr),
  manager: blank(b.manager),
  location: blank(b.location),
  address: blank(b.location),
  phone: blank(b.phone),
  email: blank(b.email),
  active: b.active !== false,
});

export const profileFromApi = (data) => ({
  info: firmFromApi(data),
  partners: (data.partners || []).map(partnerFromApi),
  branches: (data.branches || []).map(branchFromApi),
  documents: data.documents || [],
});

const orNull = (value) => (value === "" || value === undefined ? null : value);

/** What the API keeps, from the wizard's values. */
const body = (info, partners, branches) => ({
  ...Object.fromEntries(
    [
      "companyType", "nameEn", "tradeName", "nameAr", "displayNameEn", "displayNameAr", "mojLicenseNo", "mojLicenseExpiry", "mainPhone", "mainEmail",
      "crNumber", "crExpiry", "taxRegistrationNo", "taxExpiry", "vatRegistrationNo", "vatExpiry", "chamberNo", "chamberExpiry",
    ].map((key) => [key, orNull(info[key])])
  ),
  partners: partners.map((p) => ({
    id: typeof p.id === "number" ? p.id : null,
    name: p.name,
    nationality: orNull(p.nationality),
    idNumber: orNull(p.idNumber),
    ownershipPercent: Number(p.ownershipPercent) || 0,
    active: p.active !== false,
  })),
  branches: branches.map((b) => ({
    id: typeof b.id === "number" ? b.id : null,
    name: b.name,
    nameAr: orNull(b.nameAr),
    manager: orNull(b.manager),
    location: orNull(b.location),
    phone: orNull(b.phone),
    email: orNull(b.email),
    active: b.active !== false,
  })),
});

/** The firm's answer, with its expiry warning window put in force for every page (lib/expiry). */
const taken = (data) => {
  setExpiringSoonDays(data.expiryReminderDays);
  return profileFromApi(data);
};

export const firmProfileApi = {
  get: async () => taken((await api("firm")).data),
  save: async (info, partners, branches) =>
    taken((await api("firm", { method: "PUT", body: body(info, partners, branches) })).data),
  // `replaces`: an Other Document this one replaces; a card's paper replaces the one before by itself.
  uploadDocument: async (type, file, replaces) =>
    (await api("firm/documents", { method: "POST", body: { type, file, replaces: replaces || null } })).data,
  /** Firm Profile > Settings: { expiryReminderDays }. */
  saveSettings: async (settings) => taken((await api("firm/settings", { method: "PUT", body: settings })).data),
  readPaper: async (file, typeKey) =>
    (await api("firm/papers/read", { method: "POST", body: { file, typeKey: typeKey || null } })).data,
};

registerLoader("firm profile", async () => {
  const profile = await firmProfileApi.get();
  window.dispatchEvent(new CustomEvent("sadeed:firm-profile", { detail: profile }));
});
