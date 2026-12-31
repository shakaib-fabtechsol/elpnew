import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import MainLayout from "@/components/layout/MainLayout";
import LanguageProvider from "@/lib/language/LanguageProvider";
import CircularsProvider from "@/lib/circulars/CircularsProvider";
import CircularGate from "@/components/layout/CircularGate";
import FirmProvider from "@/lib/firm/FirmProvider";
import ExpensesProvider from "@/lib/expenses/ExpensesProvider";
import SuppliersProvider from "@/lib/suppliers/SuppliersProvider";
import ClientsProvider from "@/lib/clients/ClientsProvider";
import LeasesProvider from "@/lib/leases/LeasesProvider";
import AssetsProvider from "@/lib/assets/AssetsProvider";
import TaxesProvider from "@/lib/taxes/TaxesProvider";
import LeavesProvider from "@/lib/leaves/LeavesProvider";
import BonusesProvider from "@/lib/bonuses/BonusesProvider";
import AdvancesProvider from "@/lib/advances/AdvancesProvider";
import ViolationsProvider from "@/lib/violations/ViolationsProvider";
import { LitigationProvider } from "@/context/LitigationContext";
import SessionGate from "@/lib/api/SessionGate";
import { GlobalLoader } from "@/components/shared/Loader";

// Root Pages
import Dashboard from "@/pages/Dashboard";
import References from "@/pages/References";
import Reports from "@/pages/Reports";

// Profile Module
import ProfileInfo from "@/pages/profile/ProfileInfo";
import Tasks from "@/pages/profile/Tasks";
import Today from "@/pages/today/Today";
import MyWorkspace from "@/pages/workspace/MyWorkspace";
import TimeEntries from "@/pages/time/TimeEntries";
import CalendarPage from "@/pages/calendar/CalendarPage";
import InboxPage from "@/pages/inbox/InboxPage";
import PersonalSettings from "@/pages/settings/PersonalSettings";
import { useLandingPage } from "@/lib/landing";

// Clients Module
import ClientsList from "@/pages/clients/ClientsList";
import ClientPage from "@/pages/clients/ClientPage";

// Company Settings
import LawFirmProfile from "@/pages/firm/LawFirmProfile";
import BankEdit from "@/pages/firm/BankEdit";
import ChangePassword from "@/pages/settings/ChangePassword";
import SystemSettings from "@/pages/settings/SystemSettings";

// Expenses
import ExpensesPage from "@/pages/expenses/ExpensesPage";
import ExpenseForm from "@/pages/expenses/ExpenseForm";
import GeneralInvoices from "@/pages/expenses/GeneralInvoices";
import CourtFeePayments from "@/pages/expenses/CourtFeePayments";
import JudicialExpenseForm from "@/pages/expenses/JudicialExpenseForm";
import CourtFeeDetails from "@/pages/expenses/CourtFeeDetails";
import NewInvoice from "@/pages/expenses/NewInvoice";

// Suppliers
import SuppliersPage from "@/pages/suppliers/SuppliersPage";
import SupplierForm from "@/pages/suppliers/SupplierForm";

// Leases
import LeasesPage from "@/pages/leases/LeasesPage";
import LeaseDetails from "@/pages/leases/LeaseDetails";

// Assets
import AssetsPage from "@/pages/assets/AssetsPage";
import AssetDetails from "@/pages/assets/AssetDetails";

// Taxes
import IncomeTaxPage from "@/pages/taxes/IncomeTaxPage";
import VatPage from "@/pages/taxes/VatPage";

// Corporate Module
import CorporateList from "@/pages/corporate/CorporateList";

// Employees Module
import EmployeesList from "@/pages/employees/EmployeesList";
import EmployeeForm from "@/pages/employees/EmployeeForm";
import OffboardingList from "@/pages/offboarding/OffboardingList";
import OffboardingCase from "@/pages/offboarding/OffboardingCase";

// Finance Module
import InvoicesList from "@/pages/finance/InvoicesList";
import NotFound from "@/pages/errors/NotFound";
import BankingPage from "@/pages/banking/BankingPage";
import FinancialRequests from "@/pages/finance/FinancialRequests";
import AccountingSection, { AccountingHome } from "@/pages/finance/AccountingSection";
import TaxesSection, { TaxesHome } from "@/pages/finance/TaxesSection";
import PayrollPage from "@/pages/payroll/PayrollPage";
import CommissionsPage from "@/pages/firm/CommissionsPage";

// Litigation Module
import LitigationList from "@/pages/litigation/LitigationList";
import Registration from "@/pages/litigation/Registration";
import CaseDetail from "@/pages/litigation/CaseDetail";
import CourtHearing from "@/pages/litigation/CourtHearing";
import PostJudgement from "@/pages/litigation/PostJudgement";
import Execution from "@/pages/litigation/Execution";

/** Suppliers are Business Partners now: an old /suppliers link lands on its new address. */
// The index page: wherever the person chose to land in Personal Settings.
function Landing() {
  return <Navigate to={useLandingPage()} replace />;
}

function FormerSuppliersLink() {
  const { pathname, search } = useLocation();
  return <Navigate to={pathname.replace(/^\/suppliers/, "/business-partners") + search} replace />;
}

function App() {
  return (
    <BrowserRouter>
    {/* The page loader, drawn here for anything that calls pageLoader.show(). */}
    <GlobalLoader />
    <LanguageProvider>
    <FirmProvider>
    {/* Nobody gets past here without signing in, and the providers below
        start from the records the API has just loaded. */}
    <SessionGate>
    <CircularsProvider>
      {/* Nothing can be done until every circular addressed to the signed-in
          person has been acknowledged. */}
      <CircularGate />
      <ExpensesProvider>
        <SuppliersProvider>
          <ClientsProvider>
          <LeasesProvider>
          <AssetsProvider>
          <TaxesProvider>
          <LeavesProvider>
          <BonusesProvider>
          <AdvancesProvider>
          <ViolationsProvider>
          <LitigationProvider>
          <Routes>
            <Route path="/" element={<MainLayout />}>
              {/* Each person opens on their own landing page: Today or My Workspace */}
              <Route index element={<Landing />} />
              <Route path="today" element={<Today />} />
              <Route path="workspace" element={<MyWorkspace />} />
              <Route path="time-entries" element={<TimeEntries />} />
              <Route path="calendar" element={<CalendarPage />} />
              <Route path="inbox" element={<InboxPage />} />
              <Route path="settings/personal" element={<PersonalSettings />} />

              {/* Company Settings */}
              <Route path="settings/firm" element={<LawFirmProfile />} />
              <Route path="settings/bank/:id" element={<BankEdit />} />
              <Route path="settings/password" element={<ChangePassword />} />
              <Route path="settings/system" element={<SystemSettings />} />

              {/* Expenses */}
              <Route path="business-partners" element={<SuppliersPage />} />
              <Route path="business-partners/create" element={<SupplierForm />} />
              <Route path="business-partners/:id" element={<SupplierForm />} />
              <Route path="suppliers/*" element={<FormerSuppliersLink />} />

              {/* Leases */}
              <Route path="leases" element={<LeasesPage />} />
              <Route path="leases/:id" element={<LeaseDetails />} />

              {/* Assets */}
              <Route path="assets" element={<AssetsPage />} />
              <Route path="assets/:id" element={<AssetDetails />} />

              {/* Finance > Taxes: Income Tax and VAT under the tab's side menu. */}
              <Route path="taxes" element={<TaxesSection />}>
                <Route index element={<TaxesHome />} />
                <Route path="income-tax" element={<IncomeTaxPage />} />
                <Route path="vat" element={<VatPage />} />
              </Route>
              <Route path="expenses/create" element={<ExpenseForm />} />
              <Route path="expense-requests" element={<GeneralInvoices />} />
              <Route
                path="partner-disbursements"
                element={<GeneralInvoices partnersOnly />}
              />
              <Route
                path="court-fee-payments"
                element={<CourtFeePayments />}
              />
              <Route
                path="court-fee-payments/create"
                element={<JudicialExpenseForm />}
              />
              {/* Kept below /create so the literal path wins over the id */}
              <Route
                path="court-fee-payments/:id"
                element={<CourtFeeDetails />}
              />
              <Route
                path="expense-requests/create"
                element={<NewInvoice />}
              />

              {/* Root Pages */}
              <Route path="dashboard" element={<Dashboard />} />
              <Route path="references" element={<References />} />
              <Route path="reports" element={<Reports />} />

              {/* Profile Module */}
              <Route path="profile" element={<ProfileInfo />} />
              <Route path="profile/tasks" element={<Tasks />} />

              {/* Clients Module */}
              <Route path="clients" element={<ClientsList />} />
              <Route path="clients/create" element={<ClientsList />} />
              <Route path="clients/:id" element={<ClientPage />} />

              {/* Corporate Module */}
              <Route path="corporate" element={<CorporateList />} />

              {/* Employees Module */}
              <Route path="employees" element={<EmployeesList />} />
              {/* Add Employee is a pop-up over the list, at its own address. */}
              <Route path="employees/create" element={<EmployeesList adding />} />
              {/* Adding and editing are the same page; only the data differs. */}
              <Route path="employees/:id" element={<EmployeeForm />} />
              {/* The same page again, opened on whoever is signed in. */}
              <Route path="my-profile" element={<EmployeeForm self />} />
              {/* Employee Offboarding: End of Service cases */}
              <Route path="offboarding" element={<OffboardingList />} />
              <Route path="offboarding/:id" element={<OffboardingCase />} />

              {/* Finance Module */}
              {/* Financial Requests: every request for money in one list. Payment
                  Request, Pending Disbursements and Court Fee Payment (above)
                  keep their own pages under it. */}
              <Route path="financial-requests" element={<FinancialRequests />} />
              <Route path="finance" element={<InvoicesList />} />
              <Route path="payroll/*" element={<PayrollPage />} />
              {/* Accounting Records: the firm's books under the tab's side menu,
                  each at the address it always had. */}
              <Route element={<AccountingSection />}>
                <Route path="accounting" element={<AccountingHome />} />
                <Route path="banking/*" element={<BankingPage />} />
                <Route path="commissions" element={<CommissionsPage />} />
                <Route path="expenses" element={<ExpensesPage />} />
              </Route>

              {/* Litigation Module */}
              <Route path="litigation" element={<LitigationList />} />
              <Route path="litigation/register" element={<Registration />} />
              {/* The case file: opened from its file number, with the case options down the side */}
              <Route path="litigation/:id" element={<CaseDetail />} />
              <Route path="litigation/:id/hearing" element={<CourtHearing />} />
              <Route
                path="litigation/:id/judgement"
                element={<PostJudgement />}
              />
              <Route path="litigation/:id/execution" element={<Execution />} />

              {/* Archive - placeholder */}
              <Route path="archive" element={<Dashboard />} />
              {/* Any other address: a page that says so, not a blank screen. */}
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
          </LitigationProvider>
          </ViolationsProvider>
          </AdvancesProvider>
          </BonusesProvider>
          </LeavesProvider>
          </TaxesProvider>
          </AssetsProvider>
          </LeasesProvider>
          </ClientsProvider>
        </SuppliersProvider>
      </ExpensesProvider>
    </CircularsProvider>
    </SessionGate>
    </FirmProvider>
    </LanguageProvider>
    </BrowserRouter>
  );
}

export default App;
