import { api } from "../client";
import { registerLoader } from "../session";
import { replaceAll } from "../store";
import { can } from "@/lib/access";
import { initialExpenses, initialInvoices } from "@/pages/expenses/expenseData";
import { initialJudicialExpenses } from "@/pages/expenses/judicialData";

/**
 * Payment Requests (/payment-requests), Court Fee Payments (/court-fees) and
 * the expenses recorded directly (/direct-expenses), kept on the server. The
 * server numbers them (GIN-2026-001 / REQ 4/2026, CF-2026-00001,
 * EXP-2026-00001), routes them and records who did each step; every answer is
 * the record as it stands now, which replaces the one on screen.
 */

const amount = (value) => Number(value || 0);

/** A payment request as the pages read it (the invoice record). */
export function invoiceFromApi(row) {
  return {
    ...row,
    branch: row.branch || "",
    invoiceFile: row.invoiceFile || "",
    lines: (row.lines || []).map((line) => ({
      ...line,
      amountBeforeTax: amount(line.amountBeforeTax),
      taxAmount: amount(line.taxAmount),
    })),
    payments: (row.payments || []).map((payment) => ({ ...payment, amount: amount(payment.amount) })),
    history: row.history || [],
  };
}

/** A court fee payment as the pages read it (the judicial expense record). */
export function courtFeeFromApi(row) {
  return { ...row, amount: amount(row.amount) };
}

/** An expense recorded directly, as the pages read it. */
export function directExpenseFromApi(row) {
  return { ...row, path: row.path || [], amount: amount(row.amount) };
}

/** The request the forms filled in, as the API takes it. */
function invoiceToApi(invoice) {
  return {
    invoiceDate: invoice.invoiceDate,
    invoiceNumber: invoice.invoiceNumber,
    supplier: invoice.supplier,
    branch: invoice.branch || null,
    noInvoice: Boolean(invoice.noInvoice || !invoice.invoiceUpload),
    invoiceFile: invoice.noInvoice ? null : invoice.invoiceUpload || null,
    lines: invoice.lines.map((line) => ({
      typeKey: line.typeKey,
      path: line.path.filter(Boolean),
      linkKind: line.linkKind || null,
      linkId: line.linkId || null,
      description: line.description || "",
      amountBeforeTax: Number(line.amountBeforeTax),
      taxAmount: Number(line.taxAmount) || 0,
    })),
  };
}

export const expensesApi = {
  async invoices() {
    return ((await api("payment-requests"))?.data || []).map(invoiceFromApi);
  },

  async createInvoice(invoice) {
    return invoiceFromApi((await api("payment-requests", { method: "POST", body: invoiceToApi(invoice) })).data);
  },

  /**
   * One step on a request's route: approve, return, reject, pay (the finance
   * manager's approve & pay), payments (a payment on an approved request),
   * resubmit.
   */
  async act(id, step, body = {}) {
    return invoiceFromApi((await api(`payment-requests/${id}/${step}`, { method: "POST", body })).data);
  },

  async courtFees() {
    return ((await api("court-fees"))?.data || []).map(courtFeeFromApi);
  },

  async createCourtFee(fee) {
    const body = {
      branch: fee.branch,
      client: fee.client,
      opponent: fee.opponent,
      court: fee.court,
      level: fee.level || null,
      caseNo: fee.caseNo,
      location: fee.location,
      expenseType: fee.expenseType,
      subcategory: fee.subcategory || null,
      amount: Number(fee.amount),
      paymentMethod: fee.paymentMethod || null,
      bank: fee.bank || null,
      accountNo: fee.accountNo,
      receipt: fee.receiptUpload || null,
    };
    return courtFeeFromApi((await api("court-fees", { method: "POST", body })).data);
  },

  async directExpenses() {
    return ((await api("direct-expenses"))?.data || []).map(directExpenseFromApi);
  },

  async createDirectExpense(expense) {
    const body = {
      typeKey: expense.typeKey,
      path: expense.path.filter(Boolean),
      linkKind: expense.linkKind || null,
      linkId: expense.linkId || null,
      branch: expense.branch || null,
      date: expense.date,
      amount: Number(expense.amount),
      description: expense.description || null,
      receipt: expense.receiptUpload || null,
    };
    return directExpenseFromApi((await api("direct-expenses", { method: "POST", body })).data);
  },

  async removeDirectExpense(id) {
    await api(`direct-expenses/${id}`, { method: "DELETE" });
    return id;
  },
};

// Read at sign-in by whoever may see them; nobody else asks the server.
registerLoader("payment requests", async () => {
  replaceAll(initialInvoices, can("paymentRequests.view") ? await expensesApi.invoices() : []);
});

registerLoader("court fees", async () => {
  replaceAll(initialJudicialExpenses, can("courtFees.view") ? await expensesApi.courtFees() : []);
});

registerLoader("direct expenses", async () => {
  replaceAll(initialExpenses, can("expenses.view") ? await expensesApi.directExpenses() : []);
});
