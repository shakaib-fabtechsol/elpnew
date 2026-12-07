import { useCallback, useEffect, useState } from "react";
import { Landmark } from "lucide-react";
import { amountValue, CURRENCY } from "@/lib/money";
import { can } from "@/lib/access";
import { CURRENT_USER } from "@/pages/dashboard/dashboardData";
import { bankInitials } from "@/pages/firm/firmData";
import { cn } from "@/lib/utils";

/**
 * What Banking's pages share: who may do what, how a bank and an account are
 * named, how money and dates are written, and loading a list from the API.
 */

/** System Permissions > Finance > Banking (management always has it). */
export const mayView = () => CURRENT_USER.role === "admin" || can("banking.view", "banking.create", "banking.edit");
export const mayCreate = () => CURRENT_USER.role === "admin" || can("banking.create");
export const mayEdit = () => CURRENT_USER.role === "admin" || can("banking.edit");

/** The banks' names as they write them in Arabic, shown over the English one. */
const ARABIC = {
  "Bank Muscat": "بنك مسقط",
  "National Bank of Oman": "البنك الوطني العماني",
  "Bank Dhofar": "بنك ظفار",
  "Oman Arab Bank": "البنك العربي العماني",
  "Sohar International": "صحار الدولي",
  "Ahli Bank": "البنك الأهلي",
  "Bank Nizwa": "بنك نزوى",
  "Alizz Islamic Bank": "بنك العز الإسلامي",
};
export const arabicName = (bankName) => ARABIC[bankName] || "";

/** "NBO", the way statements and lists name a bank short. */
export const bankShort = (bankName) => bankInitials(bankName || "");

/** The bank's own mark where one was uploaded, else its initials in the same square. */
export function BankMark({ account, size = "size-9", className }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-container-border bg-white text-[11px] font-bold text-primary",
        size,
        className
      )}
      aria-hidden="true"
    >
      {account?.logo ? (
        <img src={account.logo} alt="" className="size-full object-contain" />
      ) : account ? (
        bankShort(account.bankName)
      ) : (
        <Landmark className="size-4" />
      )}
    </span>
  );
}

/** The bank's name over its account number, as every Banking table names an account. */
export function AccountCell({ account, short = false }) {
  if (!account) return <span className="text-muted-foreground">-</span>;
  return (
    <span className="flex items-center gap-2.5">
      <Landmark className="size-5 shrink-0 text-primary/70" strokeWidth={1.5} aria-hidden="true" />
      <span className="min-w-0 leading-tight">
        <span className="block truncate font-semibold text-primary">
          {short ? bankShort(account.bankName) : account.bankName}
        </span>
        <span className="block whitespace-nowrap text-xs text-muted-foreground">A/C: {account.accountNumber}</span>
      </span>
    </span>
  );
}

/** "NBO – 012345678901", for pickers. */
export const accountOption = (account) => bankShort(account.bankName) + " – " + account.accountNumber;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthLabel = (ym) => MONTHS[Number(ym.slice(5, 7)) - 1] + " " + ym.slice(0, 4);

/** "30 Nov 2026". */
export const longDate = (iso) =>
  iso ? String(iso).slice(8, 10) + " " + monthLabel(String(iso).slice(0, 7)) : "-";

/** "03 Dec 2026, 10:24 AM". */
export const dateTime = (iso) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
    : "-";

/** "Nov 2026" from "2026-11". */

/** "+25,000.000" / "-15.000", coloured by direction. */
export function SignedAmount({ value, className }) {
  const n = Number(value || 0);
  return (
    <span
      className={cn(
        "numeric-value whitespace-nowrap font-semibold",
        n > 0 ? "text-emerald-700" : n < 0 ? "text-red-600" : "text-primary",
        className
      )}
    >
      {(n > 0 ? "+" : n < 0 ? "-" : "") + amountValue(Math.abs(n))}
    </span>
  );
}

/** A large figure with the currency after it, smaller. */
export function Figure({ value, className }) {
  return (
    <span className={cn("currency-value numeric-value font-bold text-primary", className)}>
      <span>{amountValue(value)}</span>
      <span className="text-[0.55em] font-semibold">{CURRENCY}</span>
    </span>
  );
}

/** Today as YYYY-MM-DD, in local time. */
export const todayIso = () => {
  const d = new Date();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
};

/**
 * One list from the API, with the state a table shows while it comes:
 * { data, status: "loading" | "ready" | "failed", reload }.
 */
export function useLoad(loader, deps = []) {
  const [state, setState] = useState({ data: null, status: "loading" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(loader, deps);
  const reload = useCallback(async () => {
    setState((prev) => ({ ...prev, status: prev.data ? prev.status : "loading" }));
    try {
      const data = await run();
      setState({ data, status: "ready" });
      return data;
    } catch {
      setState((prev) => ({ ...prev, status: "failed" }));
      return null;
    }
  }, [run]);
  useEffect(() => {
    let live = true;
    run()
      .then((data) => live && setState({ data, status: "ready" }))
      .catch(() => live && setState((prev) => ({ ...prev, status: "failed" })));
    return () => {
      live = false;
    };
  }, [run]);
  return { ...state, reload };
}
