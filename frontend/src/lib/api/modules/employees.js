import { api, fetchAll } from "../client";
import { registerLoader } from "../session";
import { replaceAll } from "../store";
import { employeeRecords } from "@/pages/employees/employeeData";

/**
 * Employees: the API's record in the shape the screens already read
 * (src/pages/employees/employeeData.js).
 */

/** What the screens call a person's role, from what they do. */
const ROLE_OF = {
  Partner: "Partner",
  "Founding Partner": "Partner",
  "Managing Partner": "Partner",
  Lawyer: "Lawyer",
  "Trainee Lawyer": "Lawyer",
  "Legal Consultant": "Advisor",
  Accountant: "Accountant",
  "Senior Accountant": "Accountant",
  "Accounting Intern": "Accountant",
  "Administrative Assistant": "Administrative",
  "Administrative Intern": "Administrative",
};

export function employeeFromApi(e) {
  // The form's inputs are controlled: an empty field is "", never null.
  const filled = Object.fromEntries(Object.entries(e).map(([key, value]) => [key, value ?? ""]));
  return {
    ...filled,
    // The list and older screens read these names.
    designation: e.occupation || "",
    role: ROLE_OF[e.occupation] || e.occupation || "",
    email: e.workEmail || "",
    socialProtection: e.socialProtection === false ? "No" : "Yes",
    // Paid unless the record says otherwise.
    paid: e.paid === false ? "No" : "Yes",
    // A list, not a field of text: kept as the array it is.
    languages: Array.isArray(e.languages) ? e.languages : [],
    annualLeaveDays: e.annualLeaveDays == null ? "" : String(e.annualLeaveDays),
  };
}

/** The fields the API keeps on a record, under the names the form uses. */
const FIELDS = [
  "employeeName", "arabicName", "shortName", "shortNameAr", "nationality", "gender", "dateOfBirth",
  "civilId", "idExpiry", "passportNumber", "passportExpiry", "visaNo", "visaExpiry",
  "workPermitNo", "workPermitExpiry", "lawyerCardNo", "lawyerCardExpiry",
  "dialCode", "phone", "workDialCode", "workPhone", "workEmail", "personalEmail", "address",
  "emergencyName", "emergencyRelationship", "emergencyDialCode", "emergencyPhone",
  "status", "branch", "dateOfJoining", "employmentType", "employmentEndDate", "category",
  "jobLevel", "department", "occupation", "practiceLevel", "position", "grade",
  "lastWorkingDate", "decisionMaker", "reasonForLeaving", "managementReason",
  "contractType", "contractStartDate", "trainingStart", "trainingEnd", "probationPeriod", "noticePeriod", "annualLeaveDays",
  "salary", "special", "housing", "phoneAllowance", "transport", "electricity", "water",
  "loan", "salaryAdvance", "disciplinary", "otherDeduction", "administrative", "salaryEffectiveDate",
  "bankName", "accountHolder", "accountNumber", "iban", "swiftCode",
  "socialProtection", "spRegistrationNo", "spRegistrationDate",
  "professionalClassification", "staffCategory", "paid",
  "highestEducation", "languages", "cvSummary",
];

/** What a record cannot be without: left out of a change rather than emptied. */
const REQUIRED = ["employeeName", "dateOfJoining", "department", "occupation", "salary"];

/**
 * The record as the API takes it, from the form's fields. An empty field is
 * sent as nothing (null); on a change, a required one left empty is not sent
 * at all, so the server keeps what it has.
 */
function employeeBody(form, { change = false } = {}) {
  const body = {};
  FIELDS.forEach((key) => {
    if (!(key in form)) return;
    const value = form[key];
    body[key] =
      value === "" || value === undefined || (Array.isArray(value) && !value.length) ? null : value;
  });
  if ("socialProtection" in form) body.socialProtection = form.socialProtection !== "No";
  if ("paid" in form) body.paid = form.paid !== "No";
  if (body.annualLeaveDays !== null && body.annualLeaveDays !== undefined) {
    body.annualLeaveDays = Number(body.annualLeaveDays);
  }
  if (change) REQUIRED.forEach((key) => body[key] === null && delete body[key]);
  return body;
}

export const employeesApi = {
  /** Every change to the employee's record: field, from, to, by, at (Part II 8). */
  async history(id) {
    return (await api("employees/" + id + "/history")).data;
  },

  /** The number the next employee will be given - shown before saving only. */
  async nextNumber() {
    const json = await api("employees/next-number");
    return json.data.empNo;
  },

  /**
   * The short name a full name would be given: first and family name, or
   * longer where somebody else already goes by that. `sharedWith` names
   * who holds the plainer form when a middle name had to be added.
   */
  async shortName({ name, nameAr, except }) {
    const json = await api("employees/short-name", { query: { name, nameAr, except } });
    return json.data;
  },

  /**
   * Employees already on record like the one being added (Part II 7): same
   * Civil ID, passport, email, phone, or a near name in English or Arabic.
   */
  async duplicateCheck({ name, nameAr, civilId, passportNumber, workEmail, personalEmail, phone, workPhone, except }) {
    const body = { name, nameAr, civilId, passportNumber, workEmail, personalEmail, phone, workPhone, except };
    const json = await api("employees/duplicate-check", { method: "POST", body });
    return json.data.matches;
  },

  /**
   * Document Intake: one paper read by AI into the record's fields. Returns
   * { available: false } when no AI is connected, so the screen can fall
   * back to its sample reading; throws when the reading itself failed.
   */
  async readPaper(file, typeKey) {
    const json = await api("employees/papers/read", { method: "POST", body: { file, typeKey: typeKey || null } });
    return json.data;
  },

  async create(form) {
    const json = await api("employees", { method: "POST", body: employeeBody(form) });
    return employeeFromApi(json.data);
  },

  async update(id, form) {
    const json = await api(`employees/${id}`, { method: "PATCH", body: employeeBody(form, { change: true }) });
    return employeeFromApi(json.data);
  },
};

// Other modules that load per employee (documents) wait on this.
let loading = Promise.resolve();

/** Settles once this sign-in's employees are in employeeRecords. */
export const employeesLoaded = () => loading;

registerLoader("employees", () => {
  loading = fetchAll("employees", {}, 200).then((rows) => {
    replaceAll(employeeRecords, rows.map(employeeFromApi));
  });
  return loading;
});
