<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\Notice;
use App\Models\User;
use App\Services\Permissions\Access;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Part V 19.2: a salary paid in cash or by cheque, rather than by bank
 * transfer, needs the reason, a supporting document and an approval - and is
 * never treated as WPS-compliant.
 *
 *   GET  employees/{employee}/salary-method            payroll.view
 *   POST employees/{employee}/salary-method            payroll.edit      {reason, document?}
 *   POST employees/{employee}/salary-method/approve    salaries.approve
 *   GET  employees/{employee}/salary-method/document   payroll.view
 */
class SalaryMethodController extends Controller
{
    public function show(Request $request, Employee $employee): JsonResponse
    {
        $this->may($request, $employee, 'payroll.view');

        return response()->json(['data' => self::shape($employee)]);
    }

    /** The reason and the document. Saving them asks for approval again. */
    public function update(Request $request, Employee $employee): JsonResponse
    {
        $this->may($request, $employee, 'payroll.edit');
        if (! $employee->paidOutsideBank()) {
            throw ValidationException::withMessages(['reason' => 'A justification is only needed for a salary paid in cash or by cheque.']);
        }
        $data = $request->validate([
            'reason' => ['required', 'string', 'max:1000'],
            'document' => [$employee->salary_method_document ? 'nullable' : 'required', 'file', 'mimes:pdf,jpg,jpeg,png', 'max:10240'],
        ], [
            'reason.required' => 'Give the reason the salary is not paid by bank transfer.',
            'document.required' => 'Attach the supporting document.',
        ]);

        $changes = ['salary_method_reason' => trim($data['reason']), 'salary_method_approved_by' => null, 'salary_method_approved_at' => null];
        if ($file = $request->file('document')) {
            $changes['salary_method_document'] = $file->store('employees/salary-method', 'local');
            $changes['salary_method_document_name'] = $file->getClientOriginalName();
        }
        $employee->forceFill($changes)->save();

        $approvers = User::query()->with('employee')->get()
            ->filter(fn (User $user) => $user->id !== $request->user()->id && Access::allows($user, 'salaries.approve'));
        Notice::send($approvers, 'salary-method-approval', 'Approve '.strtolower($employee->salary_payment_method).' salary: '.$employee->name,
            trim($data['reason']), '/employees/'.$employee->id);

        return response()->json(['data' => self::shape($employee->refresh())]);
    }

    public function approve(Request $request, Employee $employee): JsonResponse
    {
        $this->may($request, $employee, 'salaries.approve');
        if (! $employee->paidOutsideBank()) {
            throw ValidationException::withMessages(['method' => 'Only a salary paid in cash or by cheque is approved here.']);
        }
        if (blank($employee->salary_method_reason) || blank($employee->salary_method_document)) {
            throw ValidationException::withMessages(['method' => 'The reason and the supporting document are needed before it can be approved.']);
        }
        $employee->forceFill(['salary_method_approved_by' => $request->user()->id, 'salary_method_approved_at' => now()])->save();

        return response()->json(['data' => self::shape($employee->refresh())]);
    }

    public function document(Request $request, Employee $employee): StreamedResponse
    {
        $this->may($request, $employee, 'payroll.view');
        abort_unless($employee->salary_method_document && Storage::disk('local')->exists($employee->salary_method_document), 404);

        return Storage::disk('local')->download($employee->salary_method_document, $employee->salary_method_document_name ?: 'supporting-document');
    }

    private function may(Request $request, Employee $employee, string $permission): void
    {
        Gate::authorize('permission', $permission);
        Gate::authorize('view-employee', $employee);
    }

    public static function shape(Employee $employee): array
    {
        $approver = $employee->salary_method_approved_by ? User::find($employee->salary_method_approved_by) : null;

        return [
            'method' => $employee->salary_payment_method ?? 'Bank Transfer',
            'outsideBank' => $employee->paidOutsideBank(),
            'wps' => ! $employee->paidOutsideBank(),
            'reason' => $employee->salary_method_reason,
            'documentName' => $employee->salary_method_document_name,
            'hasDocument' => filled($employee->salary_method_document),
            'approved' => $employee->outsideBankApproved(),
            'approvedBy' => $approver?->name,
            'approvedAt' => $employee->salary_method_approved_at?->toIso8601String(),
        ];
    }
}
