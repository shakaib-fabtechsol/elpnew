<?php

use App\Http\Controllers\Api\AiCvController;
use App\Http\Controllers\Api\AiOverviewController;
use App\Http\Controllers\Api\AiSearchController;
use App\Http\Controllers\Api\AppointmentController;
use App\Http\Controllers\Api\AssistanceRequestController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\Banking\BankAccountBookController;
use App\Http\Controllers\Api\Banking\BankingDashboardController;
use App\Http\Controllers\Api\Banking\BankStatementController;
use App\Http\Controllers\Api\Banking\BankTransferController;
use App\Http\Controllers\Api\Banking\OtherReceiptController;
use App\Http\Controllers\Api\Banking\ReconciliationController;
use App\Http\Controllers\Api\BonusController;
use App\Http\Controllers\Api\CircularController;
use App\Http\Controllers\Api\CircularInsightController;
use App\Http\Controllers\Api\ClientController;
use App\Http\Controllers\Api\CommissionController;
use App\Http\Controllers\Api\CorrectionRequestController;
use App\Http\Controllers\Api\CourtFeeController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DirectExpenseController;
use App\Http\Controllers\Api\DraftController;
use App\Http\Controllers\Api\EmployeeAssetController;
use App\Http\Controllers\Api\EmployeeController;
use App\Http\Controllers\Api\EmployeeDocumentController;
use App\Http\Controllers\Api\EmployeeManagementController;
use App\Http\Controllers\Api\EmployeePaperController;
use App\Http\Controllers\Api\EmployeePermissionController;
use App\Http\Controllers\Api\EntitlementRequestController;
use App\Http\Controllers\Api\FinancialRequestController;
use App\Http\Controllers\Api\FirmBankAccountController;
use App\Http\Controllers\Api\FirmProfileController;
use App\Http\Controllers\Api\GeneralRequestController;
use App\Http\Controllers\Api\InvoiceAnalysisController;
use App\Http\Controllers\Api\InvoiceController;
use App\Http\Controllers\Api\LeaveController;
use App\Http\Controllers\Api\LoanController;
use App\Http\Controllers\Api\LookupController;
use App\Http\Controllers\Api\MessageController;
use App\Http\Controllers\Api\NoticeController;
use App\Http\Controllers\Api\NumberingController;
use App\Http\Controllers\Api\OffboardingController;
use App\Http\Controllers\Api\PaymentRequestController;
use App\Http\Controllers\Api\PayrollController;
use App\Http\Controllers\Api\PreferenceController;
use App\Http\Controllers\Api\SadeedAiController;
use App\Http\Controllers\Api\SearchController;
use App\Http\Controllers\Api\TaskController;
use App\Http\Controllers\Api\TimekeeperController;
use App\Http\Controllers\Api\ProfileHistoryController;
use App\Http\Controllers\Api\SalaryAdvanceController;
use App\Http\Controllers\Api\SalaryMethodController;
use App\Http\Controllers\Api\SalaryStructureController;
use App\Http\Controllers\Api\SalaryPaymentController;
use App\Http\Controllers\Api\SmartAddController;
use App\Http\Controllers\Api\SupplierController;
use App\Http\Controllers\Api\UnifiedRequestController;
use App\Http\Controllers\Api\ViolationController;
use App\Http\Middleware\EnsurePasswordChanged;
use Illuminate\Support\Facades\Route;

/*
| SADEED API v1. Every route but sign-in needs a Sanctum token:
|   Authorization: Bearer <token>
*/

Route::prefix('v1')->group(function () {
    Route::post('auth/login', [AuthController::class, 'login'])->middleware('throttle:10,1');
    Route::post('auth/recover', [AuthController::class, 'recover'])->middleware('throttle:5,1');

    Route::middleware(['auth:sanctum', EnsurePasswordChanged::class])->group(function () {
        Route::get('auth/me', [AuthController::class, 'me']);
        Route::post('auth/logout', [AuthController::class, 'logout']);
        Route::post('auth/password', [AuthController::class, 'changePassword'])->middleware('throttle:10,1');
        Route::get('auth/security-events', [AuthController::class, 'securityEvents']);
        Route::get('lookups', LookupController::class);

        /* ------------------------------- what each person keeps for themselves */
        Route::get('preferences', [PreferenceController::class, 'index']);
        Route::put('preferences', [PreferenceController::class, 'update']);
        Route::get('drafts', [DraftController::class, 'index']);
        Route::get('drafts/one', [DraftController::class, 'show']);
        Route::put('drafts', [DraftController::class, 'update']);
        Route::delete('drafts', [DraftController::class, 'destroy']);

        /* ----------------------------------------------- the firm's bank accounts */
        Route::get('bank-accounts', [FirmBankAccountController::class, 'index']);
        Route::post('bank-accounts', [FirmBankAccountController::class, 'store']);
        Route::patch('bank-accounts/{bankAccount}', [FirmBankAccountController::class, 'update']);

        /* ------------------------------------------------ Finance > Banking */
        Route::prefix('banking')->group(function () {
            Route::get('dashboard', BankingDashboardController::class);
            Route::get('accounts', [BankAccountBookController::class, 'index']);
            Route::get('accounts/{account}/entries', [BankAccountBookController::class, 'entries'])->whereNumber('account');
            Route::get('transfers', [BankTransferController::class, 'index']);
            Route::post('transfers', [BankTransferController::class, 'store']);
            Route::get('transfers/{transfer}/proof', [BankTransferController::class, 'proof'])->whereNumber('transfer');
            Route::get('receipts', [OtherReceiptController::class, 'index']);
            Route::post('receipts', [OtherReceiptController::class, 'store']);
            Route::get('receipts/{receipt}/attachment', [OtherReceiptController::class, 'attachment'])->whereNumber('receipt');
            Route::get('statements', [BankStatementController::class, 'index']);
            Route::post('statements', [BankStatementController::class, 'store'])->middleware('throttle:20,1');
            Route::get('statements/{statement}', [BankStatementController::class, 'show'])->whereNumber('statement');
            Route::get('statements/{statement}/file', [BankStatementController::class, 'file'])->whereNumber('statement');
            Route::get('reconciliation', [ReconciliationController::class, 'show']);
            Route::get('reconciliation/candidates', [ReconciliationController::class, 'candidates']);
            Route::get('reconciliation/history', [ReconciliationController::class, 'history']);
            Route::get('reconciliation/explain', [ReconciliationController::class, 'explain']);
            Route::post('reconciliation/match', [ReconciliationController::class, 'match']);
            Route::post('reconciliation/reject', [ReconciliationController::class, 'reject']);
            Route::post('reconciliation/note', [ReconciliationController::class, 'note']);
            Route::post('reconciliation/review', [ReconciliationController::class, 'review']);
            Route::post('reconciliation/add', [ReconciliationController::class, 'add']);
        });

        /* ------------------------------------------------ the Firm Profile */
        Route::get('firm', [FirmProfileController::class, 'show']);
        Route::get('firm/history', [ProfileHistoryController::class, 'firm']);
        Route::put('firm', [FirmProfileController::class, 'update']);
        Route::get('dashboard/firm', [DashboardController::class, 'index']);
        Route::get('dashboard/firm/{category}', [DashboardController::class, 'show']);
        Route::get('numbering', [NumberingController::class, 'show']);
        Route::put('numbering', [NumberingController::class, 'update']);
        Route::post('firm/documents', [FirmProfileController::class, 'storeDocument']);
        Route::get('firm/documents/{document}/download', [FirmProfileController::class, 'downloadDocument']);
        Route::put('firm/settings', [FirmProfileController::class, 'updateSettings']);
        Route::post('firm/papers/read', [FirmProfileController::class, 'readPaper'])->middleware('throttle:40,1');

        /* ------------------------------------------------------ employees */
        Route::get('employees/next-number', [EmployeeController::class, 'nextNumber']);
        Route::get('employees/short-name', [EmployeeController::class, 'shortName']);
        // Possible duplicates of an employee being added (Part II 7).
        Route::post('employees/duplicate-check', [EmployeeController::class, 'duplicateCheck'])->middleware('throttle:120,1');
        // Document Intake: one paper read by AI into the record's fields.
        Route::post('employees/papers/read', EmployeePaperController::class)->middleware('throttle:40,1');
        Route::apiResource('employees', EmployeeController::class);
        Route::get('employees/{employee}/history', [ProfileHistoryController::class, 'employee']);
        Route::get('employees/{employee}/salary-structures', [SalaryStructureController::class, 'index']);
        Route::get('employees/{employee}/salary-method', [SalaryMethodController::class, 'show']);
        Route::post('employees/{employee}/salary-method', [SalaryMethodController::class, 'update']);
        Route::post('employees/{employee}/salary-method/approve', [SalaryMethodController::class, 'approve']);
        Route::get('employees/{employee}/salary-method/document', [SalaryMethodController::class, 'document']);
        Route::get('employees/{employee}/requests-overview', [EmployeeController::class, 'requestsOverview']);
        Route::get('employees/{employee}/leave-balance', [LeaveController::class, 'balance']);

        Route::get('employees/{employee}/documents', [EmployeeDocumentController::class, 'index']);
        Route::post('employees/{employee}/documents', [EmployeeDocumentController::class, 'store']);
        Route::get('employees/{employee}/documents/{document}/download', [EmployeeDocumentController::class, 'download']);
        Route::delete('employees/{employee}/documents/{document}', [EmployeeDocumentController::class, 'destroy']);

        // Assigned assets: issued, then returned or disposed of - never deleted.
        Route::get('employees/{employee}/assets', [EmployeeAssetController::class, 'index']);
        Route::post('employees/{employee}/assets', [EmployeeAssetController::class, 'store']);
        Route::patch('employees/{employee}/assets/{asset}', [EmployeeAssetController::class, 'update']);

        /* ------------------------------------ employee offboarding (end of service) */
        Route::get('offboardings', [OffboardingController::class, 'index']);
        Route::post('offboardings', [OffboardingController::class, 'store']);
        Route::get('offboardings/{offboarding}', [OffboardingController::class, 'show']);
        Route::patch('offboardings/{offboarding}', [OffboardingController::class, 'update']);
        Route::post('offboardings/{offboarding}/decision', [OffboardingController::class, 'decide']);
        Route::patch('offboardings/{offboarding}/tasks/{task}', [OffboardingController::class, 'updateTask']);
        Route::put('offboardings/{offboarding}/interview', [OffboardingController::class, 'interview']);
        Route::post('offboardings/{offboarding}/complete', [OffboardingController::class, 'complete']);
        Route::post('offboardings/{offboarding}/cancel', [OffboardingController::class, 'cancel']);
        Route::post('offboardings/{offboarding}/settlement-paid', [OffboardingController::class, 'settlementPaid']);

        /* --------------------------------------------- employee management */
        Route::get('employees-standing', [EmployeeManagementController::class, 'standing']);
        Route::get('employees/{employee}/management', [EmployeeManagementController::class, 'show']);
        Route::post('employees/{employee}/management/insight', [EmployeeManagementController::class, 'insight'])->middleware('throttle:20,1');
        Route::post('employees/{employee}/evaluations', [EmployeeManagementController::class, 'storeEvaluation']);
        Route::put('employees/{employee}/evaluations/{evaluation}', [EmployeeManagementController::class, 'updateEvaluation']);
        Route::post('employees/{employee}/development', [EmployeeManagementController::class, 'storeAction']);
        Route::patch('employees/{employee}/development/{action}', [EmployeeManagementController::class, 'updateAction']);

        /* ---------------------------------------------- system permissions */
        // The catalogue alone, for Add Employee's System Permissions step.
        Route::get('permissions/catalog', [EmployeePermissionController::class, 'catalog']);
        Route::get('employees/{employee}/permissions', [EmployeePermissionController::class, 'show']);
        Route::put('employees/{employee}/permissions', [EmployeePermissionController::class, 'update']);
        Route::post('employees/{employee}/permissions/review', [EmployeePermissionController::class, 'review']);
        Route::post('employees/{employee}/permissions/assist', [EmployeePermissionController::class, 'assist'])->middleware('throttle:20,1');
        Route::post('employees/{employee}/permissions/account', [EmployeePermissionController::class, 'createAccount']);
        Route::patch('employees/{employee}/permissions/account', [EmployeePermissionController::class, 'updateAccount']);
        Route::post('employees/{employee}/permissions/account/reset', [EmployeePermissionController::class, 'resetPassword']);
        Route::post('employees/{employee}/permissions/delegations', [EmployeePermissionController::class, 'delegate']);
        Route::delete('employees/{employee}/permissions/delegations/{delegation}', [EmployeePermissionController::class, 'revoke']);

        Route::get('employees/{employee}/corrections', [CorrectionRequestController::class, 'index']);
        Route::post('employees/{employee}/corrections', [CorrectionRequestController::class, 'store']);
        Route::post('corrections/{correction}/decision', [CorrectionRequestController::class, 'decide']);

        /* ------------------------------------- requests on the SADEED workflow */
        $workflow = [
            'salary-advances' => SalaryAdvanceController::class,
            'loans' => LoanController::class,
            'assistance-requests' => AssistanceRequestController::class,
            'bonuses' => BonusController::class,
            'commissions' => CommissionController::class,
            'entitlements' => EntitlementRequestController::class,
        ];

        foreach ($workflow as $uri => $controller) {
            Route::get($uri, [$controller, 'index']);
            Route::post($uri, [$controller, 'store']);
            Route::get("$uri/{id}", [$controller, 'show'])->whereNumber('id');
            // POST as well as PUT: a resubmission can carry a file, and PHP
            // only reads multipart bodies on POST.
            Route::match(['put', 'post'], "$uri/{id}", [$controller, 'update'])->whereNumber('id');
            Route::delete("$uri/{id}", [$controller, 'destroy'])->whereNumber('id');
            Route::post("$uri/{id}/decision", [$controller, 'decide'])->whereNumber('id');
            Route::post("$uri/{id}/payment", [$controller, 'pay'])->whereNumber('id');
            Route::get("$uri/{id}/receipt", [$controller, 'receipt'])->whereNumber('id');
            Route::get("$uri/{id}/history", [$controller, 'history'])->whereNumber('id');
        }

        // Finance > Financial Requests: every money request above, in one list.
        Route::get('financial-requests', FinancialRequestController::class);

        // Finance > Payment Requests and Pending Disbursements: partners' invoices raised for payment.
        Route::get('payment-requests', [PaymentRequestController::class, 'index']);
        Route::post('payment-requests', [PaymentRequestController::class, 'store']);
        Route::get('payment-requests/{paymentRequest}', [PaymentRequestController::class, 'show'])->whereNumber('paymentRequest');
        Route::post('payment-requests/{paymentRequest}/approve', [PaymentRequestController::class, 'approve'])->whereNumber('paymentRequest');
        Route::post('payment-requests/{paymentRequest}/return', [PaymentRequestController::class, 'returnForCorrection'])->whereNumber('paymentRequest');
        Route::post('payment-requests/{paymentRequest}/reject', [PaymentRequestController::class, 'reject'])->whereNumber('paymentRequest');
        Route::post('payment-requests/{paymentRequest}/pay', [PaymentRequestController::class, 'pay'])->whereNumber('paymentRequest');
        Route::post('payment-requests/{paymentRequest}/payments', [PaymentRequestController::class, 'recordPayment'])->whereNumber('paymentRequest');
        Route::post('payment-requests/{paymentRequest}/resubmit', [PaymentRequestController::class, 'resubmit'])->whereNumber('paymentRequest');
        Route::get('payment-requests/{paymentRequest}/invoice', [PaymentRequestController::class, 'invoice'])->whereNumber('paymentRequest');
        Route::get('payment-requests/{paymentRequest}/payments/{payment}/document', [PaymentRequestController::class, 'paymentDocument'])->whereNumber(['paymentRequest', 'payment']);

        // Court Fee Payments: what the firm pays the courts on a case's behalf.
        Route::get('court-fees', [CourtFeeController::class, 'index']);
        Route::post('court-fees', [CourtFeeController::class, 'store']);
        Route::get('court-fees/{courtFee}', [CourtFeeController::class, 'show'])->whereNumber('courtFee');
        Route::post('court-fees/{courtFee}/approve', [CourtFeeController::class, 'approve'])->whereNumber('courtFee');
        Route::post('court-fees/{courtFee}/reject', [CourtFeeController::class, 'reject'])->whereNumber('courtFee');
        Route::get('court-fees/{courtFee}/receipt', [CourtFeeController::class, 'receipt'])->whereNumber('courtFee');

        // Expense Reports: expenses recorded directly, money already spent.
        Route::get('direct-expenses', [DirectExpenseController::class, 'index']);
        Route::post('direct-expenses', [DirectExpenseController::class, 'store']);
        Route::get('direct-expenses/{directExpense}', [DirectExpenseController::class, 'show'])->whereNumber('directExpense');
        Route::delete('direct-expenses/{directExpense}', [DirectExpenseController::class, 'destroy'])->whereNumber('directExpense');
        Route::get('direct-expenses/{directExpense}/receipt', [DirectExpenseController::class, 'receipt'])->whereNumber('directExpense');

        Route::post('loans/{id}/installments', [LoanController::class, 'recordInstallment'])->whereNumber('id');
        Route::post('invoices/analyze', InvoiceAnalysisController::class)->middleware('throttle:30,1');

        /* ------------------------------------ AI readings (no record is saved) */
        Route::post('ai/overview', AiOverviewController::class)->middleware('throttle:40,1');
        Route::post('ai/search', AiSearchController::class)->middleware('throttle:30,1');
        Route::post('ai/cv', AiCvController::class)->middleware('throttle:30,1');
        Route::post('ai/assistant', [SadeedAiController::class, 'assistant'])->middleware('throttle:30,1');
        Route::post('ai/smart-create', [SadeedAiController::class, 'smartCreate'])->middleware('throttle:30,1');
        Route::get('ai/conversations', [SadeedAiController::class, 'conversations']);
        Route::get('ai/conversations/{id}', [SadeedAiController::class, 'conversation'])->whereNumber('id');

        /* ------------------------------ the unified request (free text + AI) */
        Route::post('requests/interpret', [UnifiedRequestController::class, 'interpret'])->middleware('throttle:20,1');
        Route::post('requests/revise', [UnifiedRequestController::class, 'revise'])->middleware('throttle:20,1');
        Route::post('requests/retype', [UnifiedRequestController::class, 'retype']);
        Route::post('requests/submit', [UnifiedRequestController::class, 'submit']);
        /* -------------------------------------------------------- Smart Add */
        Route::post('smart-add/classify', SmartAddController::class)->middleware('throttle:30,1');

        /* -------------------------------------------------------- clients */
        Route::get('clients/next-number', [ClientController::class, 'nextNumber']);
        Route::post('clients/conflict-check', [ClientController::class, 'conflictCheck'])->middleware('throttle:60,1');
        Route::post('clients/papers/read', [ClientController::class, 'readPaper'])->middleware('throttle:40,1');
        Route::apiResource('clients', ClientController::class);
        Route::post('clients/{client}/documents', [ClientController::class, 'storeDocument']);
        Route::get('clients/{client}/documents/{document}/download', [ClientController::class, 'downloadDocument']);
        Route::delete('clients/{client}/documents/{document}', [ClientController::class, 'destroyDocument']);
        Route::post('clients/{client}/contracts', [ClientController::class, 'storeContract']);
        Route::patch('clients/{client}/contracts/{contract}', [ClientController::class, 'updateContract']);
        Route::delete('clients/{client}/contracts/{contract}', [ClientController::class, 'destroyContract']);
        Route::get('clients/{client}/cases', [ClientController::class, 'cases']);
        Route::get('clients/{client}/invoices', [ClientController::class, 'invoices']);
        Route::get('clients/{client}/status-check', [ClientController::class, 'statusCheck']);
        Route::get('clients/{client}/history', [ProfileHistoryController::class, 'client']);
        // Possible conflicts of interest and their review by an authorised lawyer (Part II 7).
        Route::get('clients/{client}/conflict-checks', [ClientController::class, 'conflictChecks']);
        Route::post('clients/{client}/conflict-checks/{check}/review', [ClientController::class, 'reviewConflict']);

        /* ------------------------------------------------ Finance > Invoices */
        Route::get('invoices', [InvoiceController::class, 'index']);
        Route::post('invoices/{invoice}/cancel', [InvoiceController::class, 'cancel'])->whereNumber('invoice');
        Route::get('invoices/{invoice}/history', [ProfileHistoryController::class, 'invoice'])->whereNumber('invoice');

        Route::get('suppliers', [SupplierController::class, 'index']);
        Route::post('suppliers', [SupplierController::class, 'store']);
        Route::post('suppliers/duplicate-check', [SupplierController::class, 'duplicateCheck'])->middleware('throttle:120,1');
        Route::patch('suppliers/{supplier}', [SupplierController::class, 'update']);
        Route::post('suppliers/papers/read', [SupplierController::class, 'readPaper'])->middleware('throttle:40,1');
        Route::post('suppliers/{supplier}/documents', [SupplierController::class, 'storeDocument']);
        Route::get('suppliers/{supplier}/documents/{document}/download', [SupplierController::class, 'downloadDocument']);
        Route::get('suppliers/{supplier}/transactions', [SupplierController::class, 'transactions']);
        Route::get('suppliers/{supplier}/history', [ProfileHistoryController::class, 'supplier']);

        /* ---------------------------------------------------------- leave */
        Route::get('leaves', [LeaveController::class, 'index']);
        Route::post('leaves', [LeaveController::class, 'store']);
        Route::get('leaves/{id}', [LeaveController::class, 'show'])->whereNumber('id');
        Route::match(['put', 'post'], 'leaves/{id}', [LeaveController::class, 'update'])->whereNumber('id');
        Route::delete('leaves/{id}', [LeaveController::class, 'destroy'])->whereNumber('id');
        Route::post('leaves/{id}/department-decision', [LeaveController::class, 'departmentDecision'])->whereNumber('id');
        Route::post('leaves/{id}/decision', [LeaveController::class, 'managementDecision'])->whereNumber('id');

        /* ----------------------------------------------------- violations */
        Route::get('violations', [ViolationController::class, 'index']);
        Route::post('violations', [ViolationController::class, 'store']);
        Route::get('violations/{id}', [ViolationController::class, 'show'])->whereNumber('id');
        Route::post('violations/{id}/acknowledge', [ViolationController::class, 'acknowledge'])->whereNumber('id');
        Route::post('violations/{id}/response', [ViolationController::class, 'respond'])->whereNumber('id');
        Route::post('violations/{id}/decision', [ViolationController::class, 'decide'])->whereNumber('id');
        Route::post('violations/{id}/appeal', [ViolationController::class, 'appeal'])->whereNumber('id');
        Route::post('violations/{id}/outcome', [ViolationController::class, 'outcome'])->whereNumber('id');

        /* ------------------------------ general requests / grievances / complaints */
        Route::get('general-requests', [GeneralRequestController::class, 'index']);
        Route::post('general-requests', [GeneralRequestController::class, 'store']);
        Route::get('general-requests/{id}', [GeneralRequestController::class, 'show'])->whereNumber('id');
        Route::post('general-requests/{id}/decision', [GeneralRequestController::class, 'decide'])->whereNumber('id');

        /* ------------------------------------------------- Finance > Payroll */
        Route::get('payroll', [PayrollController::class, 'show']);
        Route::get('payroll/intelligence', [PayrollController::class, 'intelligence']);
        Route::post('payroll/intelligence/explain', [PayrollController::class, 'explain'])->middleware('throttle:30,1');
        Route::post('payroll/calculate', [PayrollController::class, 'calculate']);
        Route::post('payroll/approve', [PayrollController::class, 'approve']);
        Route::post('payroll/pay', [PayrollController::class, 'pay']);
        Route::post('payroll/submit', [PayrollController::class, 'submit']);
        Route::post('payroll/return', [PayrollController::class, 'sendBack']);
        Route::post('payroll/reopen', [PayrollController::class, 'reopen']);
        Route::post('payroll/hold', [PayrollController::class, 'hold']);
        Route::post('payroll/release', [PayrollController::class, 'release']);
        Route::post('payroll/exported', [PayrollController::class, 'exported']);
        Route::get('payroll/lines/{line}/document', [PayrollController::class, 'document'])->whereNumber('line');

        /* ------------------------------- the Global Header's tools (v2.0) */
        Route::get('search', SearchController::class)->middleware('throttle:120,1');
        Route::get('timers', [TimekeeperController::class, 'timers']);
        Route::post('timers', [TimekeeperController::class, 'start'])->middleware('throttle:60,1');
        Route::post('timers/{timer}/pause', [TimekeeperController::class, 'pause']);
        Route::post('timers/{timer}/resume', [TimekeeperController::class, 'resume']);
        Route::post('timers/{timer}/toggle', [TimekeeperController::class, 'toggle']);
        Route::post('timers/{timer}/save', [TimekeeperController::class, 'save']);
        Route::delete('timers/{timer}', [TimekeeperController::class, 'discard']);
        Route::get('time-entries', [TimekeeperController::class, 'entries']);
        Route::patch('time-entries/{entry}', [TimekeeperController::class, 'amend']);
        Route::get('time-entries/{entry}/amendments', [TimekeeperController::class, 'amendments']);

        Route::get('tasks', [TaskController::class, 'index']);
        Route::get('tasks/summary', [TaskController::class, 'summary']);
        Route::post('tasks', [TaskController::class, 'store']);
        Route::patch('tasks/{task}', [TaskController::class, 'update']);
        Route::delete('tasks/{task}', [TaskController::class, 'destroy']);

        Route::get('appointments', [AppointmentController::class, 'index']);
        Route::post('appointments', [AppointmentController::class, 'store']);
        Route::patch('appointments/{appointment}', [AppointmentController::class, 'update']);
        Route::delete('appointments/{appointment}', [AppointmentController::class, 'destroy']);

        Route::get('messages', [MessageController::class, 'index']);
        Route::get('messages/summary', [MessageController::class, 'summary']);
        Route::get('messages/recipients', [MessageController::class, 'recipients']);
        Route::post('messages', [MessageController::class, 'store'])->middleware('throttle:60,1');
        Route::post('messages/{message}/read', [MessageController::class, 'read']);
        Route::patch('messages/{message}', [MessageController::class, 'associate']);
        Route::post('feedback', [MessageController::class, 'feedback'])->middleware('throttle:10,1');

        /* ---------------------------------------------------------- notices */
        Route::get('notices', [NoticeController::class, 'index']);
        Route::post('notices/read', [NoticeController::class, 'read']);

        /* -------------------------------------------------------- salaries */
        Route::get('salaries', [SalaryPaymentController::class, 'index']);
        Route::post('salaries', [SalaryPaymentController::class, 'store']);
        Route::get('salaries/{id}', [SalaryPaymentController::class, 'show'])->whereNumber('id');
        Route::post('salaries/{id}/transfer', [SalaryPaymentController::class, 'transfer'])->whereNumber('id');
        Route::get('salaries/{id}/receipt', [SalaryPaymentController::class, 'receipt'])->whereNumber('id');
        Route::post('salaries/{id}/reject', [SalaryPaymentController::class, 'reject'])->whereNumber('id');

        /* ------------------------------------------------------- circulars */
        Route::get('circulars-audit', [CircularController::class, 'audit']);
        Route::get('circulars', [CircularController::class, 'index']);
        Route::post('circulars', [CircularController::class, 'store']);
        Route::get('circulars/{id}', [CircularController::class, 'show'])->whereNumber('id');
        Route::post('circulars/{id}/revise', [CircularController::class, 'revise'])->whereNumber('id');
        Route::post('circulars/{id}/cancel', [CircularController::class, 'cancel'])->whereNumber('id');
        Route::post('circulars/{id}/acknowledge', [CircularController::class, 'acknowledge'])->whereNumber('id');
        // Understood and followed up: the AI brief, questions, who opened it, compliance.
        Route::post('circulars/{id}/brief', [CircularInsightController::class, 'brief'])->whereNumber('id')->middleware('throttle:30,1');
        Route::post('circulars/{id}/ask', [CircularInsightController::class, 'ask'])->whereNumber('id')->middleware('throttle:20,1');
        Route::post('circulars/{id}/read', [CircularInsightController::class, 'read'])->whereNumber('id');
        Route::get('circulars-compliance', [CircularInsightController::class, 'compliance']);
    });
});
