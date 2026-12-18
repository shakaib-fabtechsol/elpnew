/**
 * The Firm Dashboard's four categories whose modules keep their records in
 * the browser for now (Part III 10.1): Cases, Legal Services, Taxes, and
 * Assets & Leases. Each is worked out here from the same sample records its
 * module's own pages show, in exactly the shape the server returns for the
 * other six, so the dashboard draws both the same way.
 *
 * Only what the records hold is counted. Where an indicator the client listed
 * has nothing behind it yet (claim amounts, recoveries, legal tasks and fees
 * on cases; fees on legal services) it is left out rather than shown as a
 * made-up zero; it joins once the module records it.
 *
 * Every figure links to its module's list with that list's own filter keys,
 * so a click opens the rows behind it (Part III 10.2).
 */
import { cases as sampleCases, CASE_STAGES, COURT_LEVELS, courtLevel } from "@/pages/litigation/litigationData";
import { corporateMatters } from "@/pages/corporate/corporateData";
import { clientInvoices as sampleClientInvoices } from "@/pages/clients/clientMockData";
import {
  initialLeases,
  installmentsOf,
  leaseState,
  LEASE_WARNING_DAYS,
  DUE_SOON_DAYS,
  shortDate,
} from "@/pages/leases/leaseData";
import {
  initialAssets,
  assetCost,
  assetState,
  netBookValue,
  ASSET_STATUS,
} from "@/pages/assets/assetData";
import {
  initialVatFilings,
  initialIncomeTaxReturns,
  vatRecords,
  vatReturnOf,
  vatReturnStatus,
  vatDueDate,
  periodKey,
  periodLabel,
  quarterStart,
  VAT_QUARTERS,
  incomeTaxOf,
  incomeTaxBalance,
  incomeTaxStatus,
  incomeTaxDueDate,
} from "@/pages/taxes/taxData";

/** Each category's title and the dashboard filters that apply to it. */
export const SAMPLE_CATEGORIES = {
  cases: { title: "Cases", filters: ["branch", "period", "client"] },
  "legal-services": { title: "Legal Services", filters: ["period", "client"] },
  // The firm files one VAT and one income tax return: no branch divides them.
  taxes: { title: "Taxes", filters: ["period"] },
  "assets-leases": { title: "Assets & Leases", filters: ["branch", "period"] },
};

/* ---------------------------------------------------------------- helpers */

const round3 = (value) => Math.round(Number(value || 0) * 1000) / 1000;
const total = (list, pick) => round3(list.reduce((sum, item) => sum + Number(pick(item) || 0), 0));
const within = (date, from, to) => Boolean(date) && date >= from && date <= to;
const plural = (count, one, many = one + "s") => count + " " + (count === 1 ? one : many);

/** A {to, query} link, without the empty keys (as Figures::link on the server). */
const link = (to, query = {}) => ({
  to,
  query: Object.fromEntries(
    Object.entries(query).filter(
      ([, value]) => value !== null && value !== undefined && value !== "" && !(Array.isArray(value) && !value.length)
    )
  ),
});

const balance = (key, label, value, format = "number", to = null, tone = null) => ({
  key, label, value, format, kind: "balance", previous: null, ...(tone && { tone }), ...(to && { link: to }),
});

const period = (key, label, value, previous, format = "number", to = null, tone = null) => ({
  key, label, value, format, kind: "period", previous, ...(tone && { tone }), ...(to && { link: to }),
});

const finding = (level, text, to = null) => ({ level, text, ...(to && { link: to }) });

const DAY = 24 * 60 * 60 * 1000;
const toDate = (iso) => {
  const [y, m, d] = String(iso).split("-").map(Number);
  return new Date(y, m - 1, d);
};
const toIso = (date) =>
  date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
const addDays = (iso, days) => toIso(new Date(toDate(iso).getTime() + days * DAY));
const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The months the period covers, each cut to the period: { label, from, to }. */
function monthsOf(from, to) {
  const months = [];
  for (let m = toDate(from); toIso(m) <= to; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const start = toIso(new Date(m.getFullYear(), m.getMonth(), 1));
    const end = toIso(new Date(m.getFullYear(), m.getMonth() + 1, 0));
    months.push({
      label: SHORT_MONTHS[m.getMonth()] + " " + m.getFullYear(),
      from: start < from ? from : start,
      to: end > to ? to : end,
    });
  }
  return months;
}

/** A client filter as the dashboard may give it: {id, name}, a name, or nothing. */
const clientName = (client) => (client && typeof client === "object" ? client.name : client) || null;
const sameName = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

/** A count per value, in the order given, then the values the records hold that the order lacks. */
function countBy(rows, valueOf, order = []) {
  const counts = new Map(order.map((value) => [value, 0]));
  rows.forEach((row) => {
    const value = valueOf(row) || "Other";
    counts.set(value, (counts.get(value) || 0) + 1);
  });
  return [...counts.entries()];
}

/* ------------------------------------------------------------------ cases */

/**
 * Cases (Part III 10.1): active and closed cases, how many were opened in the
 * period against the one before, where they stand (stages, court levels,
 * enforcement), and the cases that have sat at one stage too long.
 *
 * A case carries no date for its last activity, closing or judgment, so
 * "open" and "closed" are as the records stand today, and only cases opened
 * by the as-of day are counted.
 */
function casesCategory(filters, sources) {
  const branchName = filters.branch?.name || null;
  const client = clientName(filters.client);
  const scope = (sources.cases || sampleCases).filter(
    (k) => (!branchName || sameName(k.branch, branchName)) && (!client || sameName(k.client, client))
  );
  const known = scope.filter((k) => k.opened_at <= filters.asOf);
  const base = { branch: branchName, client };
  const list = (query = {}) => link("/litigation", { ...base, ...query });

  const active = known.filter((k) => k.status === "Active");
  const closed = known.filter((k) => k.status === "Closed");
  const opened = scope.filter((k) => within(k.opened_at, filters.from, filters.to));
  const openedBefore = scope.filter((k) => within(k.opened_at, filters.previousFrom, filters.previousTo));
  const execution = active.filter((k) => k.stage === "Execution");
  const higher = active.filter((k) => courtLevel(k) !== "Primary");

  const kpis = [
    balance("active-cases", "Active Cases", active.length, "number", list({ status: "Active" })),
    balance("closed-cases", "Closed Cases", closed.length, "number", list({ status: "Closed" })),
    period("new-cases", "New Cases", opened.length, openedBefore.length, "number", list({ from: filters.from, to: filters.to })),
    balance("enforcement-files", "Enforcement Files", execution.length, "number", list({ status: "Active", stage: "Execution" })),
    balance("higher-courts", "Before Appeal or Supreme Court", higher.length, "number"),
  ];

  const charts = [
    {
      key: "cases-by-stage",
      title: "Active Cases by Stage",
      type: "bars",
      format: "number",
      series: [{
        name: "Cases",
        points: countBy(active, (k) => k.stage, CASE_STAGES.filter((s) => s !== "Closed")).map(([stage, value]) => ({
          label: stage, value, link: list({ status: "Active", stage }),
        })),
      }],
    },
    {
      key: "cases-by-level",
      title: "Active Cases by Court Level",
      type: "donut",
      format: "number",
      series: [{
        name: "Cases",
        points: countBy(active, courtLevel, COURT_LEVELS).map(([level, value]) => ({
          label: level, value, link: list({ status: "Active", level }),
        })),
      }],
    },
    {
      key: "new-cases-by-month",
      title: "New Cases by Month",
      type: "columns",
      format: "number",
      series: [{
        name: "New Cases",
        points: monthsOf(filters.from, filters.to).map((m) => ({
          label: m.label,
          value: scope.filter((k) => within(k.opened_at, m.from, m.to)).length,
          link: list({ from: m.from, to: m.to }),
        })),
      }],
    },
    {
      key: "cases-by-type",
      title: "Active Cases by Type",
      type: "donut",
      format: "number",
      series: [{
        name: "Cases",
        points: countBy(active, (k) => k.case_type).map(([type, value]) => ({
          label: type, value, link: list({ status: "Active", type }),
        })),
      }],
    },
  ];
  if (!branchName) {
    charts.push({
      key: "cases-by-branch",
      title: "Active Cases by Branch",
      type: "bars",
      format: "number",
      series: [{
        name: "Cases",
        points: countBy(active, (k) => k.branch).map(([branch, value]) => ({
          label: branch, value, link: link("/litigation", { client, status: "Active", branch }),
        })),
      }],
    });
  }

  const caseRow = (k) => ({
    caseNo: k.case_no,
    client: k.client,
    type: k.case_type,
    court: k.court,
    stage: k.stage,
    opened: shortDate(k.opened_at),
    link: link("/litigation/" + k.id + "/hearing"),
  });
  const caseColumns = [
    { key: "caseNo", label: "File No." },
    { key: "client", label: "Client" },
    { key: "type", label: "Type" },
    { key: "court", label: "Court" },
    { key: "stage", label: "Stage" },
    { key: "opened", label: "Opened" },
  ];
  const tables = [
    {
      key: "new-cases",
      title: "Cases Opened in the Period",
      columns: caseColumns,
      rows: [...opened].sort((a, b) => b.opened_at.localeCompare(a.opened_at)).map(caseRow),
      link: list({ from: filters.from, to: filters.to }),
    },
    {
      key: "enforcement",
      title: "Enforcement Files",
      columns: caseColumns,
      rows: [...execution].sort((a, b) => a.opened_at.localeCompare(b.opened_at)).map(caseRow),
      link: list({ status: "Active", stage: "Execution" }),
    },
  ];

  // Stuck at a stage: still at Registration a month after opening, or a
  // judgment issued on a case opened three months ago with no appeal or
  // execution under way.
  const findings = [];
  const stuck = active.filter((k) => k.stage === "Registration" && k.opened_at < addDays(filters.asOf, -30));
  if (stuck.length) {
    findings.push(finding("attention",
      plural(stuck.length, "case") + " still at Registration more than 30 days after " + (stuck.length === 1 ? "it was" : "they were") + " opened.",
      list({ status: "Active", stage: "Registration" })));
  }
  const judged = active.filter((k) => k.stage === "Judgment Issued" && k.opened_at < addDays(filters.asOf, -90));
  if (judged.length) {
    findings.push(finding("watch",
      plural(judged.length, "case") + " with a judgment issued and neither appealed nor in execution, opened more than 90 days ago.",
      list({ status: "Active", stage: "Judgment Issued" })));
  }
  if (openedBefore.length && opened.length < openedBefore.length) {
    findings.push(finding("watch",
      "New cases fell to " + opened.length + " from " + openedBefore.length + " in the period before.",
      list({ from: filters.from, to: filters.to })));
  }

  return { kpis, charts, tables, findings };
}

/* --------------------------------------------------------- legal services */

/**
 * Legal Services (Part III 10.1): consultations, contracts, ongoing and
 * completed matters, from the matters list (/corporate). The matters carry no
 * fees and no branch yet, so neither is shown or filtered by.
 */
function legalServicesCategory(filters, sources) {
  const client = clientName(filters.client);
  const scope = (sources.matters || corporateMatters).filter((m) => !client || sameName(m.client, client));
  const known = scope.filter((m) => !m.created_date || m.created_date <= filters.asOf);
  const list = link("/corporate");
  const isKind = (word) => (m) => new RegExp(word, "i").test(m.matter_type || "");

  const ongoing = known.filter((m) => m.status !== "Completed");
  const completed = known.filter((m) => m.status === "Completed");
  const opened = scope.filter((m) => within(m.created_date, filters.from, filters.to));
  const openedBefore = scope.filter((m) => within(m.created_date, filters.previousFrom, filters.previousTo));

  const kpis = [
    period("new-matters", "New Matters", opened.length, openedBefore.length, "number", list),
    period("consultations", "Consultations", opened.filter(isKind("consult")).length, openedBefore.filter(isKind("consult")).length, "number", list),
    period("contracts", "Contracts", opened.filter(isKind("contract")).length, openedBefore.filter(isKind("contract")).length, "number", list),
    balance("ongoing", "Ongoing Services", ongoing.length, "number", list),
    balance("completed", "Completed Services", completed.length, "number", list),
  ];

  const charts = [
    {
      key: "matters-by-type",
      title: "Matters by Type",
      type: "donut",
      format: "number",
      series: [{ name: "Matters", points: countBy(known, (m) => m.matter_type).map(([label, value]) => ({ label, value, link: list })) }],
    },
    {
      key: "matters-by-month",
      title: "New Matters by Month",
      type: "columns",
      format: "number",
      series: [{
        name: "New Matters",
        points: monthsOf(filters.from, filters.to).map((m) => ({
          label: m.label,
          value: scope.filter((one) => within(one.created_date, m.from, m.to)).length,
          link: list,
        })),
      }],
    },
  ];

  const tables = [{
    key: "ongoing",
    title: "Ongoing Matters",
    columns: [
      { key: "ref", label: "Reference No." },
      { key: "client", label: "Client" },
      { key: "type", label: "Matter Type" },
      { key: "created", label: "Created" },
      { key: "status", label: "Status" },
    ],
    rows: ongoing.map((m) => ({
      ref: m.ref_no, client: m.client, type: m.matter_type, created: shortDate(m.created_date), status: m.status, link: list,
    })),
    link: list,
  }];

  return { kpis, charts, tables, findings: [] };
}

/* ------------------------------------------------------------------ taxes */

/**
 * Taxes (Part III 10.1): VAT charged and paid in the period against the one
 * before, the returns due, upcoming deadlines and what is still owed, worked
 * out with the Taxes pages' own rules (taxData.js), so the figures here are
 * the figures there.
 */
function taxesCategory(filters, sources) {
  const asOf = filters.asOf;
  const records = vatRecords({
    clientInvoices: sources.clientInvoices || sampleClientInvoices,
    clients: sources.clients || [],
    invoices: sources.invoices || [],
    leases: sources.leases || initialLeases,
    assets: sources.assets || initialAssets,
    today: asOf,
  });
  const vatFilings = sources.vatFilings || initialVatFilings;
  const returnsList = sources.incomeTaxReturns || initialIncomeTaxReturns;
  const vatIn = (from, to, direction) =>
    total(records.filter((r) => r.direction === direction && within(r.date, from, to)), (r) => r.vat);
  const year = filters.to.slice(0, 4);
  const vatLink = (query = {}) => link("/taxes/vat", { year, ...query });
  const incomeLink = (query = {}) => link("/taxes/income-tax", query);

  // Every VAT quarter from the first record (or this year) up to the as-of
  // day that has VAT on it, with where its return stands. A quarter with no
  // VAT record at all is left out: the sample data holds no filings either,
  // and counting every empty quarter as an unfiled return would raise a risk
  // the records do not show.
  const firstYear = Math.min(Number(asOf.slice(0, 4)), ...records.map((r) => Number(r.date.slice(0, 4))));
  const quarters = [];
  for (let y = firstYear; y <= Number(asOf.slice(0, 4)); y++) {
    VAT_QUARTERS.forEach((q) => {
      if (quarterStart(y, q) > asOf) return;
      const figures = vatReturnOf(records, y, q);
      const filing = vatFilings[periodKey(y, q)];
      if (!figures.output && !figures.input && !filing) return;
      quarters.push({ ...figures, filing, status: vatReturnStatus(y, q, filing, asOf), due: vatDueDate(y, q) });
    });
  }
  const vatOwed = quarters.filter((q) => q.status === "due" || q.status === "overdue");
  const vatOverdue = vatOwed.filter((q) => q.status === "overdue");

  const incomeReturns = returnsList.map((r) => ({
    ...r, tax: incomeTaxOf(r), balance: incomeTaxBalance(r), status: incomeTaxStatus(r, asOf), due: incomeTaxDueDate(r.year),
  }));
  const incomeOwed = incomeReturns.filter((r) => r.status !== "open" && r.balance > 0);
  const incomeOverdue = incomeReturns.filter((r) => r.status === "overdue");

  // Deadlines not yet met: VAT returns still to file and income tax still
  // owed, nearest first.
  const deadlines = [
    ...quarters.filter((q) => q.status !== "filed").map((q) => ({
      tax: "VAT", period: periodLabel(q.year, q.quarter), due: q.due, amount: Math.max(q.net, 0),
      link: vatLink({ year: q.year, quarter: q.quarter }),
    })),
    ...incomeReturns.filter((r) => r.status !== "settled").map((r) => ({
      tax: "Income Tax", period: String(r.year), due: r.due, amount: Math.max(r.status === "balance" ? r.balance : r.tax, 0),
      link: incomeLink({ year: r.year }),
    })),
  ].sort((a, b) => a.due.localeCompare(b.due));
  const upcoming = deadlines.filter((d) => d.due >= asOf && d.due <= addDays(asOf, 60));

  const incomeBalance = total(incomeOwed, (r) => r.balance);
  const outstanding = round3(total(vatOwed, (q) => Math.max(q.net, 0)) + incomeBalance);
  const netOf = (from, to) => round3(vatIn(from, to, "Output") - vatIn(from, to, "Input"));

  const kpis = [
    period("output-vat", "VAT Charged", vatIn(filters.from, filters.to, "Output"), vatIn(filters.previousFrom, filters.previousTo, "Output"), "money", vatLink()),
    period("input-vat", "VAT Paid", vatIn(filters.from, filters.to, "Input"), vatIn(filters.previousFrom, filters.previousTo, "Input"), "money", vatLink()),
    period("net-vat", "Net VAT", netOf(filters.from, filters.to), netOf(filters.previousFrom, filters.previousTo), "money", vatLink()),
    balance("outstanding-tax", "Outstanding Tax Liabilities", outstanding, "money", null, outstanding > 0 ? "bad" : "good"),
    balance("income-tax-balance", "Income Tax Owed", incomeBalance, "money", incomeLink()),
    balance("upcoming-deadlines", "Deadlines in the Next 60 Days", upcoming.length, "number"),
  ];

  const byYear = [...incomeReturns].sort((a, b) => a.year - b.year);
  const charts = [
    {
      key: "vat-by-quarter",
      title: "VAT by Quarter, " + year,
      type: "columns",
      format: "money",
      series: ["Output", "Input"].map((direction) => ({
        name: direction === "Output" ? "VAT Charged" : "VAT Paid",
        points: VAT_QUARTERS.map((q) => {
          const figures = vatReturnOf(records, year, q);
          return { label: periodLabel(year, q), value: direction === "Output" ? figures.output : figures.input, link: vatLink({ quarter: q }) };
        }),
      })),
    },
    {
      key: "income-tax-by-year",
      title: "Income Tax by Year",
      type: "bars",
      format: "money",
      series: [
        { name: "Tax", points: byYear.map((r) => ({ label: String(r.year), value: r.tax, link: incomeLink({ year: r.year }) })) },
        { name: "Paid", points: byYear.map((r) => ({ label: String(r.year), value: round3(r.paidAmount), link: incomeLink({ year: r.year }) })) },
      ],
    },
  ];

  const tables = [{
    key: "deadlines",
    title: "Tax Deadlines Not Yet Met",
    columns: [
      { key: "tax", label: "Tax" },
      { key: "period", label: "Period" },
      { key: "dueDate", label: "Due Date" },
      { key: "amount", label: "Amount", format: "money" },
    ],
    rows: deadlines.map((d) => ({ tax: d.tax, period: d.period, dueDate: shortDate(d.due), amount: d.amount, link: d.link })),
  }];

  const findings = [];
  if (vatOverdue.length) {
    findings.push(finding("risk",
      plural(vatOverdue.length, "VAT return") + " past " + (vatOverdue.length === 1 ? "its" : "their") + " due date and not filed (" +
        vatOverdue.map((q) => periodLabel(q.year, q.quarter)).join(", ") + ").",
      vatLink({ year: vatOverdue[0].year, quarter: vatOverdue[0].quarter })));
  }
  if (incomeOverdue.length) {
    findings.push(finding("risk",
      "Income tax return not filed and past its due date for " + incomeOverdue.map((r) => r.year).join(", ") + ".",
      incomeLink({ status: "overdue" })));
  }
  const balanceDue = incomeReturns.filter((r) => r.status === "balance");
  if (balanceDue.length) {
    findings.push(finding("attention",
      "Income tax filed but not fully paid for " + balanceDue.map((r) => r.year).join(", ") + ".",
      incomeLink({ status: "balance" })));
  }
  upcoming
    .filter((d) => d.due <= addDays(asOf, 14))
    .forEach((d) => findings.push(finding("watch", d.tax + " for " + d.period + " is due on " + shortDate(d.due) + ".", d.link)));

  return { kpis, charts, tables, findings };
}

/* ------------------------------------------------------- assets & leases */

/**
 * Assets & Leases (Part III 10.1): the assets the firm holds and what they
 * are worth, what the leases still commit it to, the installments coming due
 * and the contracts running out, read with the Assets and Leases pages' own
 * rules as of the as-of day.
 */
function assetsLeasesCategory(filters, sources) {
  const asOf = filters.asOf;
  const branchId = filters.branch?.id ?? null;
  const inBranch = (record) => branchId === null || String(record.branchId) === String(branchId);
  const assets = (sources.assets || initialAssets).filter(inBranch);
  const leases = (sources.leases || initialLeases).filter(inBranch);
  const assetsLink = (query = {}) => link("/assets", { branch: branchId, ...query });
  const leasesLink = (query = {}) => link("/leases", { branch: branchId, ...query });

  const held = assets.filter((a) => (a.purchaseDate || "") <= asOf && ["active", "maintenance"].includes(assetState(a)));
  const bought = (from, to) => assets.filter((a) => within(a.purchaseDate, from, to));

  const schedule = leases.flatMap((lease) => installmentsOf(lease, asOf).map((row) => ({ lease, row })));
  const open = schedule.filter(({ row }) => !row.payment && row.status !== "cancelled");
  const overdue = open.filter(({ row }) => row.due < asOf);
  const dueSoon = open.filter(({ row }) => row.due >= asOf && row.due <= addDays(asOf, DUE_SOON_DAYS));
  const paidIn = (from, to) => total(schedule.filter(({ row }) => within(row.payment?.paidOn, from, to)), ({ row }) => row.amount);
  const states = leases.map((lease) => ({ lease, state: leaseState(lease, asOf) }));
  const running = states.filter((s) => s.state === "active" || s.state === "soon");
  const expiring = states.filter((s) => s.state === "soon");

  const kpis = [
    balance("assets-held", "Assets in Use", held.length, "number", assetsLink()),
    balance("net-book-value", "Net Book Value", total(held, (a) => netBookValue(a, asOf)), "money", assetsLink()),
    period("asset-purchases", "Asset Purchases",
      total(bought(filters.from, filters.to), assetCost), total(bought(filters.previousFrom, filters.previousTo), assetCost),
      "money", assetsLink({ from: filters.from, to: filters.to })),
    balance("active-leases", "Active Leases", running.length, "number", leasesLink()),
    balance("lease-commitments", "Lease Commitments", total(open.filter(({ row }) => row.due >= asOf), ({ row }) => row.amount), "money", leasesLink()),
    balance("upcoming-payments", "Payments Due in " + DUE_SOON_DAYS + " Days", total(dueSoon, ({ row }) => row.amount), "money", leasesLink({ due: 1 })),
    period("rent-paid", "Rent Paid", paidIn(filters.from, filters.to), paidIn(filters.previousFrom, filters.previousTo), "money", leasesLink()),
    balance("expiring-leases", "Leases Expiring in " + LEASE_WARNING_DAYS + " Days", expiring.length, "number",
      leasesLink({ state: "soon" }), expiring.length ? "bad" : null),
  ];

  const months = monthsOf(filters.from, filters.to);
  const charts = [
    {
      key: "lease-installments-by-month",
      title: "Lease Installments by Month",
      type: "columns",
      format: "money",
      series: [
        {
          name: "Due",
          points: months.map((m) => ({
            label: m.label,
            value: total(schedule.filter(({ row }) => row.status !== "cancelled" && within(row.due, m.from, m.to)), ({ row }) => row.amount),
            link: leasesLink(),
          })),
        },
        { name: "Paid", points: months.map((m) => ({ label: m.label, value: paidIn(m.from, m.to), link: leasesLink() })) },
      ],
    },
    {
      key: "assets-by-category",
      title: "Net Book Value by Category",
      type: "donut",
      format: "money",
      series: [{
        name: "Net Book Value",
        points: [...new Set(held.map((a) => a.category || "Other"))].map((category) => ({
          label: category,
          value: total(held.filter((a) => (a.category || "Other") === category), (a) => netBookValue(a, asOf)),
          link: assetsLink({ category }),
        })),
      }],
    },
    {
      key: "assets-by-status",
      title: "Assets by Status",
      type: "bars",
      format: "number",
      series: [{
        name: "Assets",
        points: Object.keys(ASSET_STATUS).map((state) => ({
          label: ASSET_STATUS[state].label,
          value: assets.filter((a) => assetState(a) === state).length,
          link: assetsLink({ state }),
        })),
      }],
    },
  ];

  const installmentRow = ({ lease, row }) => ({
    contract: lease.contractNo || "-",
    landlord: lease.landlord || "-",
    installment: row.no,
    dueDate: shortDate(row.due),
    amount: row.amount,
    link: link("/leases/" + lease.id),
  });
  const tables = [
    {
      key: "upcoming-payments",
      title: "Lease Payments Overdue or Due Soon",
      columns: [
        { key: "contract", label: "Contract No." },
        { key: "landlord", label: "Landlord" },
        { key: "installment", label: "Installment", format: "number" },
        { key: "dueDate", label: "Due Date" },
        { key: "amount", label: "Amount", format: "money" },
      ],
      rows: [...overdue, ...dueSoon].sort((a, b) => a.row.due.localeCompare(b.row.due)).map(installmentRow),
      link: leasesLink({ due: 1 }),
    },
    {
      key: "expiring-leases",
      title: "Contracts Expiring",
      columns: [
        { key: "contract", label: "Contract No." },
        { key: "landlord", label: "Landlord" },
        { key: "endDate", label: "End Date" },
      ],
      rows: [...expiring]
        .sort((a, b) => a.lease.end.localeCompare(b.lease.end))
        .map(({ lease }) => ({
          contract: lease.contractNo || "-", landlord: lease.landlord || "-", endDate: shortDate(lease.end), link: link("/leases/" + lease.id),
        })),
      link: leasesLink({ state: "soon" }),
    },
  ];

  const findings = [];
  if (overdue.length) {
    findings.push(finding("risk",
      plural(overdue.length, "lease installment") + " past due and unpaid (OMR " + total(overdue, ({ row }) => row.amount).toFixed(3) + ").",
      leasesLink({ due: 1 })));
  }
  expiring.forEach(({ lease }) =>
    findings.push(finding("attention",
      "Lease " + (lease.contractNo || "with " + (lease.landlord || "a landlord")) + " ends on " + shortDate(lease.end) + ": renew it or give notice.",
      link("/leases/" + lease.id))));
  const lapsed = states.filter((s) => s.state === "expired" && s.lease.end >= addDays(asOf, -90));
  if (lapsed.length) {
    findings.push(finding("watch", plural(lapsed.length, "lease") + " ended in the last 90 days.", leasesLink({ state: "expired" })));
  }
  const pending = states.filter((s) => s.state === "pending");
  if (pending.length) {
    findings.push(finding("watch", plural(pending.length, "lease") + " without contract dates entered.", leasesLink({ state: "pending" })));
  }
  const maintenance = assets.filter((a) => assetState(a) === "maintenance");
  if (maintenance.length) {
    findings.push(finding("watch", plural(maintenance.length, "asset") + " under maintenance.", assetsLink({ state: "maintenance" })));
  }
  const noInvoice = assets.filter((a) => assetState(a) === "pending");
  if (noInvoice.length) {
    findings.push(finding("watch", plural(noInvoice.length, "asset") + " without a purchase invoice recorded.", assetsLink({ state: "pending" })));
  }

  return { kpis, charts, tables, findings };
}

/* ---------------------------------------------------------------- builder */

const BUILDERS = {
  cases: casesCategory,
  "legal-services": legalServicesCategory,
  taxes: taxesCategory,
  "assets-leases": assetsLeasesCategory,
};

/**
 * One sample category's figures for the dashboard's filters, in the server's
 * shape, marked `sample: true`.
 *
 * `filters`: { branch: {id, name} | null, from, to, previousFrom, previousTo,
 * asOf, client, department, employee }. `client` is best given as {id, name}:
 * the sample records name their clients rather than number them.
 *
 * `sources` (optional) passes the records a module holds in this session -
 * { leases, assets, vatFilings, incomeTaxReturns, invoices, clients,
 * clientInvoices, cases, matters } from their providers - so a lease added
 * today counts at once; any left out are read from the module's sample data.
 */
export function buildSampleCategory(key, filters, sources = {}) {
  const build = BUILDERS[key];
  if (!build) throw new Error("No sample category " + key);
  return { ...build(filters, sources || {}), sample: true };
}
