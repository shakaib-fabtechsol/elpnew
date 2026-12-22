<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Employee;
use App\Models\SalaryStructure;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/**
 * GET employees/{employee}/salary-structures - the employee's pay from each
 * effective date, newest first (Part V 19.4). One's own, or with
 * payroll.view on a record one's access reaches.
 */
class SalaryStructureController extends Controller
{
    public function index(Request $request, Employee $employee): JsonResponse
    {
        if ($request->user()->employee_id !== $employee->id) {
            Gate::authorize('permission', 'payroll.view');
            Gate::authorize('view-employee', $employee);
        }
        $today = now()->toDateString();
        $all = $employee->salaryStructures()->with('recorder')->get();
        $current = $all->filter(fn (SalaryStructure $s) => $s->effective_from->format('Y-m-d') <= $today)->last() ?? $all->first();

        return response()->json(['data' => $all->reverse()->values()->map(fn (SalaryStructure $s) => [
            'id' => $s->id,
            'effectiveFrom' => $s->effective_from->format('Y-m-d'),
            'state' => $s->is($current) ? 'Current' : ($s->effective_from->format('Y-m-d') > $today ? 'Upcoming' : 'Previous'),
            'basic' => (float) $s->salary,
            'allowances' => $s->allowances(),
            'gross' => $s->gross(),
            'otherDeduction' => (float) $s->other_deduction,
            'recordedBy' => $s->recorder?->name,
            'recordedAt' => $s->updated_at?->toIso8601String(),
        ])]);
    }
}
