<?php

namespace App\Models;

use App\Casts\Money;
use App\Services\Permissions\Access;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** One employee's line of a month's payroll, with what it is made of. */
class PayrollLine extends Model
{
    /** The deductions, in the order the payslip lists them. */
    public const DEDUCTIONS = ['loan', 'advance', 'sick_leave', 'unpaid_leave', 'penalties', 'other_deduction'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        $money = array_fill_keys(['basic', ...Employee::ALLOWANCES, 'allowances', 'gross', ...self::DEDUCTIONS, 'deductions', 'net'], Money::class);

        return [...$money, 'details' => 'array', 'days_in_month' => 'integer', 'days_worked' => 'integer'];
    }

    public function payroll(): BelongsTo
    {
        return $this->belongsTo(Payroll::class);
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function separateSalary(): BelongsTo
    {
        return $this->belongsTo(SalaryPayment::class, 'separate_salary_id');
    }

    public function salaryPayment(): BelongsTo
    {
        return $this->belongsTo(SalaryPayment::class);
    }

    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        return Access::restrict($query, $user);
    }
}
