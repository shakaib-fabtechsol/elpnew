/**
 * Business Partners - the client's Business Partners sheet: what kinds of
 * partner there are, the papers each is asked for, and the lists its fields
 * choose from. The server checks the same types and papers (Supplier.php).
 */

import {
  Briefcase,
  BookUser,
  Building2,
  Coins,
  FilePen,
  FileText,
  Handshake,
  IdCard,
  ImageIcon,
  Landmark,
  Package,
  Sprout,
} from "lucide-react";
import { expiryState } from "@/lib/expiry";
import { currentPapers } from "@/lib/documentVersions";
import { DEFAULT_DIAL_CODE } from "@/lib/constants";

export const SUPPLIER = "Supplier";
export const SERVICE_PROVIDER = "Service Provider";
export const CSR = "CSR Partner";
export const GOVERNMENT = "Government";

/**
 * The three kinds of partner. `plural` is the Documents step's card title
 * ("Suppliers"), `label` step 2's ("Supplier"), `info` the line under step 2's
 * cards, `pill` the list's pill.
 */
export const PARTNER_TYPES = [
  {
    value: SUPPLIER,
    plural: "Suppliers",
    label: "Supplier",
    note: "Goods & Products",
    icon: Package,
    info: "A supplier provides goods or products to the firm. It appears under Suppliers in Financial Requests and Payee filters.",
    pill: "Supplier",
    pillClass: "bg-blue-50 text-blue-700",
    avatarClass: "bg-blue-50 text-blue-700",
  },
  {
    value: SERVICE_PROVIDER,
    plural: "Service Providers",
    label: "Service Provider",
    note: "Services & Utilities",
    icon: Handshake,
    info: "A service provider provides services to the firm. It appears under Service Providers in Financial Requests and Payee filters.",
    pill: "Service Provider",
    pillClass: "bg-violet-50 text-violet-700",
    avatarClass: "bg-violet-50 text-violet-700",
  },
  {
    value: CSR,
    plural: "CSR Partners",
    label: "CSR Partner",
    note: "Corporate Social Responsibility",
    icon: Sprout,
    info: "A CSR partner is an organization or entity you collaborate with for social responsibility and community initiatives.",
    pill: "CSR Partner",
    pillClass: "bg-emerald-50 text-emerald-700",
    avatarClass: "bg-emerald-50 text-emerald-700",
  },
  {
    value: GOVERNMENT,
    plural: "Government",
    label: "Government",
    note: "Government Authorities",
    icon: Landmark,
    info: "A government partner is a government entity such as a ministry, authority, or other public entity.",
    pill: "Government Entity",
    pillClass: "bg-orange-50 text-orange-700",
    avatarClass: "bg-orange-50 text-orange-600",
  },
];

export const partnerType = (value) =>
  PARTNER_TYPES.find((one) => one.value === value) || PARTNER_TYPES[0];

/** Every paper a partner can be asked for: its card's title, mark and tint. */
const PAPER = {
  "Commercial Registration": { label: "Commercial Registration (CR)", icon: Building2, tint: "bg-blue-50 text-blue-700" },
  "Tax Registration Certificate": { label: "Tax Registration Certificate", icon: FileText, tint: "bg-blue-50 text-blue-700" },
  "VAT Certificate": { label: "VAT Certificate (VAT)", icon: Coins, tint: "bg-violet-50 text-violet-700" },
  "Bank Account Confirmation": { label: "Bank Account Confirmation", icon: Landmark, tint: "bg-orange-50 text-orange-600" },
  "Civil ID": { label: "Civil ID (ID Card)", icon: IdCard, tint: "bg-blue-50 text-blue-700" },
  Passport: { label: "Passport", icon: BookUser, tint: "bg-blue-50 text-blue-700" },
  "Power of Attorney": { label: "Power of Attorney (Agency)", icon: FilePen, tint: "bg-blue-50 text-blue-700" },
  "Employment Contract": { label: "Employment Contract", icon: Briefcase, tint: "bg-violet-50 text-violet-700" },
  Logo: { label: "Logo / Photo", icon: ImageIcon, tint: "bg-emerald-50 text-emerald-700" },
};

/**
 * The papers each kind of partner is asked for. A supplier's and a service
 * provider's are the sheet's Vendor list;
 * a CSR partner and a government entity are asked only for the paper behind
 * the details their step 2 holds - the bank account.
 */
const TRADING_PAPERS = [
  "Commercial Registration",
  "Tax Registration Certificate",
  "VAT Certificate",
  "Bank Account Confirmation",
  "Civil ID",
  "Passport",
  "Power of Attorney",
  "Employment Contract",
  "Logo",
];

const PAPERS_FOR = {
  [SUPPLIER]: TRADING_PAPERS,
  [SERVICE_PROVIDER]: TRADING_PAPERS,
  [CSR]: ["Bank Account Confirmation", "Logo"],
  [GOVERNMENT]: ["Bank Account Confirmation", "Logo"],
};

/** The partner's latest logo or photo on file, or null: drawn in place of its category icon. */
export const logoOf = (partner) =>
  currentPapers(partner?.documents)
    .filter((paper) => paper.type === "Logo" && (paper.fileUrl || paper.downloadPath))
    .sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)) || b.id - a.id)[0] || null;

const REQUIRED = { [SUPPLIER]: ["Commercial Registration"], [SERVICE_PROVIDER]: ["Commercial Registration"], [CSR]: [], [GOVERNMENT]: [] };

/** The Documents step's cards for a kind of partner. */
export const documentCards = (type) =>
  (PAPERS_FOR[type] || PAPERS_FOR[SUPPLIER]).map((key) => ({
    type: key,
    ...PAPER[key],
    required: (REQUIRED[type] || []).includes(key),
  }));

export const paperLabel = (type) => PAPER[type]?.label || type;
export const paperLook = (type) => PAPER[type] || { label: type, icon: FileText, tint: "bg-slate-100 text-slate-600" };

/** The papers the server reads into step 2's fields. */
export const READABLE = [
  "Commercial Registration",
  "Tax Registration Certificate",
  "VAT Certificate",
  "Bank Account Confirmation",
];

/** The paper each eye in step 2 opens: the one the value is read from. */
export const SOURCE_PAPER = {
  commercialRegistration: "Commercial Registration",
  taxIdentificationNumber: "Tax Registration Certificate",
  vatNumber: "VAT Certificate",
  accountNumber: "Bank Account Confirmation",
  iban: "Bank Account Confirmation",
  swift: "Bank Account Confirmation",
};

export const BUSINESS_CATEGORIES = [
  "IT & Technology",
  "Professional Services",
  "Retail & Wholesale Trade",
  "Logistics & Transportation",
  "Office Supplies",
  "Utilities",
  "Telecommunications",
  "Marketing",
  "Maintenance",
  "Medical",
  "Banking",
  "Other",
];

export const CSR_ENTITY_TYPES = [
  "Charity Organization",
  "Non-Profit Organization",
  "Foundation",
  "Community Group",
  "Educational Institution",
  "Other",
];

export const GOVERNMENT_ENTITIES = [
  "Ministry of Commerce",
  "Ministry of Labour",
  "Ministry of Justice and Legal Affairs",
  "Ministry of Housing and Urban Planning",
  "Ministry of Health",
  "Tax Authority",
  "Royal Oman Police",
  "Muscat Municipality",
  "Social Protection Fund",
  "Other",
];

export const COMMUNICATION_LANGUAGES = ["Arabic", "English"];

export const NOTES_LIMIT = 500;

/* ------------------------------------------------------------ the draft */

export const emptyPartner = {
  // Chosen by whoever adds the partner, never assumed (Part II 10).
  partnerType: "",
  category: "",
  name: "",
  commercialRegistration: "",
  taxIdentificationNumber: "",
  vatNumber: "",
  bank: "",
  accountNumber: "",
  iban: "",
  swift: "",
  accountHolderName: "",
  communicationLanguage: "",
  dialCode: DEFAULT_DIAL_CODE,
  phone: "",
  email: "",
  notes: "",
  status: "Active",
};

/** Phone is stored as one string; the form edits the code and number apart. */
const splitPhone = (phone) => {
  const match = /^(\+\d+)\s*(.*)$/.exec(phone || "");
  return match ? { dialCode: match[1], phone: match[2] } : { dialCode: DEFAULT_DIAL_CODE, phone: phone || "" };
};

const clean = (value) => (value === "-" ? "" : value ?? "");

/** The form's values out of a saved partner. */
export function draftFromPartner(partner) {
  if (!partner) return { ...emptyPartner };
  const out = { ...emptyPartner };
  Object.keys(emptyPartner).forEach((key) => {
    if (key in partner) out[key] = clean(partner[key]);
  });
  return { ...out, ...splitPhone(partner.phone) };
}

/** The record sent to the server: the phone with its code, the type's own fields. */
export function partnerRecord(draft) {
  const { dialCode, phone, ...rest } = draft;
  return { ...rest, phone: phone ? dialCode + " " + phone : "" };
}

/** The fields each type requires (the sheet's * fields). */
export const REQUIRED_FIELDS = {
  [SUPPLIER]: ["category", "name", "bank", "accountNumber", "iban", "accountHolderName", "communicationLanguage"],
  [SERVICE_PROVIDER]: ["category", "name", "bank", "accountNumber", "iban", "accountHolderName", "communicationLanguage"],
  [CSR]: ["category", "name", "bank", "accountHolderName", "accountNumber"],
  [GOVERNMENT]: ["name"],
};

/** Each required field still empty, by its key. */
export const missingFields = (draft) =>
  (REQUIRED_FIELDS[draft.partnerType] || []).filter((key) => !String(draft[key] || "").trim());

/* ------------------------------------------------------------ papers */

/**
 * Where a partner's papers stand: how many have expired and how many are
 * running out, and the required ones not filed. Read off the expiry dates
 * every time, never stored.
 */
export function documentState(partner) {
  // Only the current copies: a replaced one is an earlier version (Part II 9).
  const documents = currentPapers(partner.documents);
  const states = documents.map((doc) => expiryState(doc.expiry));
  const missing = (REQUIRED[partner.partnerType] || []).filter(
    (type) => !documents.some((doc) => doc.type === type)
  );
  const expired = states.filter((state) => state === "expired").length;
  const expiring = states.filter((state) => state === "soon").length;
  return {
    filed: documents.length,
    expired,
    expiring,
    missing,
    status: expired ? "expired" : expiring ? "expiring" : missing.length ? "missing" : "complete",
  };
}
