<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\EntitlementRequest;
use App\Services\Invoices\DemoInvoiceReader;
use App\Services\Invoices\InvoiceReader;
use App\Services\Invoices\InvoiceRiskChecker;
use App\Services\Invoices\InvoiceUnreadable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Step 1 of an invoice-based request: the employee uploads the invoice, it is
 * read and checked, and the result fills the request for them to confirm.
 * Nothing is saved here - the request is filed on Submit.
 *
 * Kind "expense" is a business partner's invoice billed to the firm, read for
 * an expense request (Business Partner > Add Expense Request). It is nobody's
 * own claim, so no employee record is needed for it.
 */
class InvoiceAnalysisController extends Controller
{
    public const EXPENSE = 'expense';

    public function __invoke(Request $request, InvoiceReader $reader, InvoiceRiskChecker $risk): JsonResponse
    {
        $data = $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
            'kind' => ['required', Rule::in([...EntitlementRequest::INVOICE_KINDS, self::EXPENSE])],
            'employeeId' => ['nullable', 'integer'],
        ]);

        if ($data['kind'] === self::EXPENSE) {
            return $this->read($request, $reader, $risk, $data['kind'], null, null);
        }

        $user = $request->user();
        $employee = ($data['employeeId'] ?? null) && $user->can('manage')
            ? Employee::findOrFail($data['employeeId'])
            : $user->employee;
        abort_unless($employee, 422, 'Your account is not linked to an employee record.');

        $previous = EntitlementRequest::where('employee_id', $employee->id)
            ->where('kind', $data['kind'])
            ->whereNotNull('invoice')
            ->latest('request_date')
            ->value('invoice');

        return $this->read($request, $reader, $risk, $data['kind'], $employee->id, $previous);
    }

    private function read(Request $request, InvoiceReader $reader, InvoiceRiskChecker $risk, string $kind, ?int $employeeId, ?array $previous): JsonResponse
    {
        try {
            $invoice = $reader->read($request->file('file'), $kind, $previous);
        } catch (InvoiceUnreadable $unreadable) {
            // Said against the file, where the employee chose it.
            throw ValidationException::withMessages(['file' => $unreadable->getMessage()]);
        }

        return response()->json([
            'data' => [
                'invoice' => $invoice,
                'risk' => $risk->check($invoice, $kind, $employeeId),
                // Tells the screen this reading is a stand-in until the AI is connected.
                'demo' => $reader instanceof DemoInvoiceReader,
            ],
        ]);
    }
}
