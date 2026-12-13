import { money } from "./money";
import { amountInWords } from "./amountInWords";

const escape = (text) =>
  String(text ?? "").replace(/[&<>"]/g, (one) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[one]);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "26/08/2026" */
const dayMonthYear = (value) => {
  if (!value) return "";
  const [year, month, day] = String(value).slice(0, 10).split("-");
  return `${day}/${month}/${year}`;
};

/** An account number with all but its last four digits hidden. */
const masked = (number) => {
  const digits = String(number || "").replace(/\s/g, "");
  return digits ? "•••• " + digits.slice(-4) : "";
};

const fact = (label, value) =>
  value ? `<div class="fact"><span>${escape(label)}</span><b>${escape(value)}</b></div>` : "";

const line = (label, value, note, strong) =>
  `<tr class="${strong ? "strong" : ""}"><td>${escape(label)}${note ? `<small>${escape(note)}</small>` : ""}</td>` +
  `<td class="num">${escape(money(value))}</td></tr>`;

/**
 * The payslip of one paid salary, on a sheet of its own, sent to the printer
 * (where it can be saved as a PDF).
 *
 * It is drawn from the salary as it was paid - the figures held on the
 * payment, never the employee's current pay - so a payslip printed next year
 * still says what was paid that month.
 *
 * `salary` is a row of the salary history; `employee` and `firm` say whose
 * payslip it is and who paid it.
 */
export function printPayslip(salary, employee = {}, firm = {}) {
  const page = window.open("", "_blank");
  if (!page) return;

  const period = (MONTHS[salary.month - 1] || "") + " " + salary.year;
  const basic = Number(salary.basic) || 0;
  const allowances = Number(salary.allowances) || 0;
  const installments = Number(salary.loanDeducted) || 0;
  const administrative = Number(salary.administrative) || 0;
  const gross = basic + allowances;
  const deductions = installments + administrative;
  const net = gross - deductions;
  const title = `Payslip ${salary.salaryNo || ""} - ${employee.name || salary.employee || ""} - ${period}`;
  const face = (weight) =>
    `@font-face{font-family:"SADEED Sans";font-weight:${weight};src:url("${window.location.origin}/fonts/SadeedSans-${weight}-latin.woff2") format("woff2")}`;

  page.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${escape(title)}</title><style>${face(400)}${face(700)}` +
      `@page{size:A4;margin:16mm}` +
      `body{font-family:"SADEED Sans",sans-serif;color:#354F6B;margin:0;padding:24px;font-size:13px}` +
      `header{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;border-bottom:2px solid #354F6B;padding-bottom:12px}` +
      `header h1{margin:0;font-size:20px}header p{margin:2px 0;font-size:12px;color:#64748b}` +
      `.ar{direction:rtl;text-align:end;font-size:16px;font-weight:700}` +
      `h2{font-size:16px;margin:20px 0 8px}` +
      `.facts{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 24px;border:1px solid #cbd5e1;border-radius:8px;padding:12px}` +
      `.fact{display:flex;justify-content:space-between;gap:12px}.fact span{color:#64748b}` +
      `table{width:100%;border-collapse:collapse;margin-top:8px}td{border-bottom:1px solid #e2e8f0;padding:8px}` +
      `td small{display:block;color:#64748b;font-size:11px}.num{text-align:end;white-space:nowrap}` +
      `tr.strong td{font-weight:700;border-top:2px solid #cbd5e1}` +
      `.net{margin-top:16px;border:2px solid #15803d;border-radius:8px;padding:12px;display:flex;justify-content:space-between;align-items:center}` +
      `.net b{font-size:18px;color:#15803d}.net small{display:block;color:#64748b}` +
      `footer{margin-top:32px;font-size:11px;color:#64748b;text-align:center}</style></head><body>` +
      `<header><div><h1>${escape(firm.nameEn || "")}</h1>` +
      (firm.address ? `<p>${escape(firm.address)}</p>` : "") +
      (firm.crNumber ? `<p>CR No. ${escape(firm.crNumber)}</p>` : "") +
      `</div>${firm.nameAr ? `<div class="ar">${escape(firm.nameAr)}</div>` : ""}</header>` +
      `<h2>Payslip · ${escape(period)}</h2>` +
      `<div class="facts">` +
      fact("Employee", employee.name || salary.employee) +
      fact("Employee No.", employee.empNo) +
      fact("Department", employee.department) +
      fact("Position", employee.position || employee.occupation) +
      fact("Salary No.", salary.salaryNo) +
      fact("Payment Date", dayMonthYear(salary.paymentDate)) +
      fact("Paid By", salary.method) +
      fact("Paid From", salary.bankAccount) +
      fact("Payment Reference", salary.reference) +
      fact("Employee's Bank", [employee.bankName, masked(employee.accountNumber)].filter(Boolean).join(" · ")) +
      `</div>` +
      `<h2>Earnings</h2><table>` +
      line("Basic Salary", basic) +
      line("Allowances", allowances) +
      line("Gross Salary", gross, "", true) +
      `</table>` +
      `<h2>Deductions</h2><table>` +
      line("Loan / Advance Installments", installments) +
      line("Administrative Deductions", administrative, salary.administrativeReason) +
      line("Total Deductions", deductions, "", true) +
      `</table>` +
      `<div class="net"><div>Net Salary Paid<small>${escape(amountInWords(net))}</small></div><b>${escape(money(net))}</b></div>` +
      `<footer>Issued by SADEED on ${escape(new Date().toLocaleDateString("en-GB"))}. This payslip records the salary as paid.</footer>` +
      `</body></html>`
  );
  page.document.close();
  page.onafterprint = () => page.close();
  page.document.fonts.ready.then(() => page.print());
}
