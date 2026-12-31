import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { placeOf, subPageOf } from "./navigation";

/**
 * The browser tab's title for each page: "Page | SADEED", or
 * "Page · Section | SADEED" where the page sits inside a section with its
 * own menu (Banking). Pages under a header tab take the tab's name - or the
 * name of the page inside it, where the tab holds several (Taxes > VAT) - so
 * a tab added to the navigation is named here without a line of its own; the
 * pages that are not tabs - a record, an add form, the reader's own pages -
 * are listed below.
 *
 * A record's tab never carries the person's or the client's name: the name
 * is shown on the profile itself only (the client's Standard Profile
 * Design), and a tab title is read off the screen by anyone nearby.
 */
const APP = "SADEED";

/** [pattern, title]: checked in order, the first that fits wins. */
const PAGES = [
  [/^\/login$/, "Sign In"],
  [/^\/dashboard$/, "My Dashboard"],
  [/^\/today$/, "Today"],
  [/^\/workspace$/, "My Workspace"],
  [/^\/time-entries$/, "Time Entries"],
  [/^\/calendar$/, "Calendar"],
  [/^\/inbox$/, "Inbox"],
  [/^\/settings\/personal$/, "Personal Settings"],

  // Human Resources
  [/^\/employees$/, "Employees"],
  [/^\/employees\/create$/, "Add Employee"],
  [/^\/employees\/[^/]+$/, "Employee Profile"],
  [/^\/offboarding\/[^/]+$/, "Offboarding Case"],
  [/^\/offboarding$/, "Offboarding"],

  // Clients and partners
  [/^\/clients\/create$/, "Add Client"],
  [/^\/clients\/[^/]+$/, "Client Profile"],
  [/^\/business-partners\/create$/, "Add Business Partner"],
  [/^\/business-partners\/[^/]+$/, "Business Partner"],

  // Finance
  [/^\/banking\/?$/, "Banking Dashboard · Banking"],
  [/^\/banking\/transactions$/, "Bank Transactions · Banking"],
  [/^\/banking\/accounts\/[^/]+$/, "Bank Account · Banking"],
  [/^\/banking\/accounts$/, "Bank Accounts · Banking"],
  [/^\/banking\/transfers$/, "Account Transfers · Banking"],
  [/^\/banking\/receipts$/, "Other Receipts · Banking"],
  [/^\/banking\/statements$/, "Bank Statements · Banking"],
  [/^\/settings\/bank\/[^/]+$/, "Edit Bank Account · Banking"],
  [/^\/expense-requests$/, "Payment Requests"],
  [/^\/expense-requests\/create$/, "New Payment Request"],
  [/^\/expenses\/create$/, "New Expense"],
  [/^\/court-fee-payments\/create$/, "New Court Fee Payment"],
  [/^\/court-fee-payments\/[^/]+$/, "Court Fee Payment"],

  // Litigation
  [/^\/litigation\/register$/, "Register Case"],
  [/^\/litigation\/new$/, "New Case File"],
  [/^\/litigation\/[^/]+$/, "Case File"],
  [/^\/litigation\/[^/]+\/hearing$/, "Hearing"],
  [/^\/litigation\/[^/]+\/judgement$/, "Judgement"],
  [/^\/litigation\/[^/]+\/execution$/, "Execution"],

  // Other pages
  [/^\/leases\/[^/]+$/, "Lease"],
  [/^\/leases$/, "Leases"],
  [/^\/assets\/[^/]+$/, "Asset"],
  [/^\/assets$/, "Assets"],
  [/^\/references$/, "References"],
  [/^\/archive$/, "Archive"],

  // The reader's own pages (the account menu)
  [/^\/my-profile$/, "My Profile"],
  [/^\/profile$/, "My Profile"],
  [/^\/settings\/password$/, "Change Password"],
  [/^\/settings\/system$/, "System Settings"],
];

/** The tab title for an address. */
export function pageTitle(pathname) {
  const listed = PAGES.find(([pattern]) => pattern.test(pathname));
  const place = listed ? null : placeOf(pathname);
  const name = listed ? listed[1] : subPageOf(pathname, place?.tab)?.name || place?.tab.name;
  return name ? name + " | " + APP : APP;
}

/** Keeps the browser tab's title in step with the open page. */
export function usePageTitle() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = pageTitle(pathname);
  }, [pathname]);
}
