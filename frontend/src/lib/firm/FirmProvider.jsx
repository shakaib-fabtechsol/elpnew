import { useCallback, useEffect, useMemo, useState } from "react";
import { useReseed } from "@/lib/api/useDataset";
import { FirmContext } from "./context";
import {
  initialFirmInfo,
  initialBranches,
  initialDocuments,
  initialBankAccounts,
  initialPayments,
  initialExpenses,
  initialTransfers,
  nextBranchNumber,
  nextDocumentId,
  nextTransferNo,
  syncBankAccounts,
} from "@/pages/firm/firmData";
import { firmApi } from "@/lib/api/modules/firm";
import { firmProfileApi } from "@/lib/api/modules/firmProfile";
import { attempt } from "@/lib/api/notice";

const nextId = (rows) => rows.reduce((max, r) => Math.max(max, r.id), 0) + 1;

export default function FirmProvider({ children }) {
  const [firmInfo, setFirmInfo] = useState(initialFirmInfo);
  const [branches, setBranches] = useState(initialBranches);
  const [documents, setDocuments] = useState(initialDocuments);
  // The owner or partners, and the papers the Firm Profile was set up from.
  const [partners, setPartners] = useState([]);
  const [firmDocuments, setFirmDocuments] = useState([]);
  const takeProfile = useCallback((profile) => {
    // The firm's details over the ones the app starts with: until a name is
    // saved the header keeps the one it had.
    setFirmInfo((prev) => ({ ...prev, ...profile.info, nameEn: profile.info.nameEn || prev.nameEn }));
    setPartners(profile.partners);
    setBranches(profile.branches);
    setFirmDocuments(profile.documents);
  }, []);
  // A copy of the list, so keeping the shared lists in step (below) never
  // empties the very array this state holds.
  const [bankAccounts, setBankAccounts] = useState(() => [...initialBankAccounts]);
  // A Retry on a table reloads "firm bank accounts"; take the fresh records in.
  useReseed("firm bank accounts", () => setBankAccounts([...initialBankAccounts]));
  // Payment forms read the accounts from firmData rather than from here;
  // kept in step on every change so a new account is offered at once.
  syncBankAccounts(bankAccounts);
  const [payments, setPayments] = useState(initialPayments);
  const [expenses, setExpenses] = useState(initialExpenses);
  const [transfers, setTransfers] = useState(initialTransfers);

  // The accounts come from the API once somebody has signed in.
  useEffect(() => {
    const loaded = (event) => setBankAccounts(event.detail || []);
    window.addEventListener("sadeed:bank-accounts", loaded);
    return () => window.removeEventListener("sadeed:bank-accounts", loaded);
  }, []);

  // The firm's record comes from the API once somebody has signed in.
  useEffect(() => {
    const loaded = (event) => event.detail && takeProfile(event.detail);
    window.addEventListener("sadeed:firm-profile", loaded);
    return () => window.removeEventListener("sadeed:firm-profile", loaded);
  }, [takeProfile]);

  const value = useMemo(
    () => ({
      firmInfo,
      branches,
      partners,
      firmDocuments,
      documents,
      bankAccounts,
      payments,
      expenses,
      transfers,

      // The Firm Profile's three steps, saved together on Finish. Returns the
      // saved profile, or null when the server refused (the reason is shown).
      saveFirmProfile: async (info, nextPartners, nextBranches) => {
        const saved = await attempt(() => firmProfileApi.save(info, nextPartners, nextBranches));
        if (saved) takeProfile(saved);
        return saved;
      },

      // A card's new paper replaces the one before, which is kept as an
      // earlier version (Part II 9); an Other Document replaces only the one
      // it was filed to replace.
      addFirmDocument: (document, replaces = null) =>
        setFirmDocuments((prev) => [
          ...prev.map((d) =>
            !d.replacedById && (document.type === "other" ? d.id === replaces : d.type === document.type)
              ? { ...d, replacedById: document.id }
              : d
          ),
          document,
        ]),

      updateFirmInfo: (changes) =>
        setFirmInfo((prev) => ({ ...prev, ...changes })),

      // The branch number is assigned by the system, never typed by the user,
      // and is stored on the record for the case-numbering logic to read.
      addBranch: (branch) =>
        setBranches((prev) => [
          ...prev,
          { ...branch, id: nextId(prev), branchNumber: nextBranchNumber(prev) },
        ]),

      // The number is the one thing a branch cannot change: case files are
      // filed under it, so it stays with the branch for good.
      updateBranch: (id, changes) =>
        setBranches((prev) =>
          prev.map((b) =>
            b.id === id ? { ...b, ...changes, branchNumber: b.branchNumber } : b
          )
        ),

      // A document is quoted by its reference, so it is given one here rather
      // than by whichever screen happens to be adding it.
      addDocument: (document) =>
        setDocuments((prev) => [
          ...prev,
          { ...document, id: nextId(prev), docId: nextDocumentId(prev) },
        ]),

      updateDocument: (id, changes) =>
        setDocuments((prev) =>
          prev.map((d) => (d.id === id ? { ...d, ...changes } : d))
        ),

      removeDocument: (id) =>
        setDocuments((prev) => prev.filter((d) => d.id !== id)),

      // Bank accounts are kept on the server: an account added here is
      // there after a reload and for everybody else. Each returns the saved
      // account, or null when the server refused (the reason is shown).
      addBankAccount: async (account) => {
        const saved = await attempt(() => firmApi.addBankAccount(account));
        if (saved) setBankAccounts((prev) => [...prev, saved]);
        return saved;
      },

      updateBankAccount: async (id, changes) => {
        const saved = await attempt(() => firmApi.updateBankAccount(id, changes));
        if (saved) setBankAccounts((prev) => prev.map((a) => (a.id === id ? saved : a)));
        return saved;
      },

      setAccountActive: async (id, active) => {
        const saved = await attempt(() => firmApi.updateBankAccount(id, { active }));
        if (saved) setBankAccounts((prev) => prev.map((a) => (a.id === id ? saved : a)));
        return saved;
      },

      addExpense: (expense) =>
        setExpenses((prev) => [...prev, { ...expense, id: nextId(prev) }]),

      addPayment: (payment) =>
        setPayments((prev) => [...prev, { ...payment, id: nextId(prev) }]),

      addTransfer: (transfer) =>
        setTransfers((prev) => [
          ...prev,
          { ...transfer, id: nextId(prev), transferNo: nextTransferNo(prev) },
        ]),
    }),
    [takeProfile, firmInfo, branches, partners, firmDocuments, documents, bankAccounts, payments, expenses, transfers]
  );

  return <FirmContext.Provider value={value}>{children}</FirmContext.Provider>;
}
