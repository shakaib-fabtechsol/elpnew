import { useMemo, useState } from "react";
import { ExpensesContext } from "./context";
import { initialExpenses, initialInvoices } from "@/pages/expenses/expenseData";
import { initialJudicialExpenses } from "@/pages/expenses/judicialData";
import { expensesApi } from "@/lib/api/modules/expenses";
import { attempt } from "@/lib/api/notice";
import { upserted } from "@/lib/api/store";
import { useReseed } from "@/lib/api/useDataset";

/**
 * Holds both halves of the expenses module: the expenses recorded directly,
 * and the payment requests that travel through the approval workflow - plus
 * the court fee payments. Keeping them here lets the list pages and their add
 * forms live on separate routes.
 *
 * The direct expenses, payment requests and court fee payments are all kept
 * on the server (loaded at sign-in, see lib/api/modules/expenses.js): adding
 * one, removing a direct expense and every step on a request's route are
 * saved there, and the record the server answers with replaces the one held
 * here. Each call returns that record, or null when the
 * server refused (the refusal is shown), so a form can stay open.
 */
export default function ExpensesProvider({ children }) {
  const [expenses, setExpenses] = useState(initialExpenses);
  const [invoices, setInvoices] = useState(initialInvoices);
  const [judicialExpenses, setJudicialExpenses] = useState(initialJudicialExpenses);

  // Loaded at sign-in after this provider mounted, or reloaded on a Retry.
  useReseed("direct expenses", () => setExpenses([...initialExpenses]));
  useReseed("payment requests", () => setInvoices([...initialInvoices]));
  useReseed("court fees", () => setJudicialExpenses([...initialJudicialExpenses]));

  const value = useMemo(() => {
    const keepInvoice = (row) => {
      if (row) setInvoices((prev) => upserted(prev, row));
      return row;
    };
    const keepExpense = (row) => {
      if (row) setExpenses((prev) => upserted(prev, row));
      return row;
    };
    const keepFee = (row) => {
      if (row) setJudicialExpenses((prev) => upserted(prev, row));
      return row;
    };

    return {
      expenses,
      /** Records money already spent; the server numbers it and keeps the receipt. */
      addExpense: async (expense) =>
        keepExpense(await attempt(() => expensesApi.createDirectExpense(expense))),
      removeExpense: async (id) => {
        const gone = await attempt(() => expensesApi.removeDirectExpense(id));
        if (gone) setExpenses((prev) => prev.filter((e) => e.id !== id));
        return gone;
      },
      refreshExpenses: async () => {
        const rows = await attempt(() => expensesApi.directExpenses());
        if (rows) setExpenses(rows);
        return rows;
      },

      // Court fees, paid on a case's behalf.
      judicialExpenses,
      addJudicialExpense: async (expense) =>
        keepFee(await attempt(() => expensesApi.createCourtFee(expense))),
      refreshJudicialExpenses: async () => {
        const rows = await attempt(() => expensesApi.courtFees());
        if (rows) setJudicialExpenses(rows);
        return rows;
      },

      invoices,
      /** Raises a request; the server numbers it and sends it to its first review. */
      addInvoice: async (invoice) =>
        keepInvoice(await attempt(() => expensesApi.createInvoice(invoice))),
      /**
       * One step on a request's route (approve, return, reject, pay, payments,
       * resubmit). A request paid in full gives up its request number on the
       * server.
       */
      actOnInvoice: async (id, step, body) =>
        keepInvoice(await attempt(() => expensesApi.act(id, step, body))),
      refreshInvoices: async () => {
        const rows = await attempt(() => expensesApi.invoices());
        if (rows) setInvoices(rows);
        return rows;
      },
    };
  }, [expenses, invoices, judicialExpenses]);

  return (
    <ExpensesContext.Provider value={value}>{children}</ExpensesContext.Provider>
  );
}
