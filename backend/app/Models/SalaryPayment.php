<?php

namespace App\Models;

use App\Casts\Money;
use App\Services\Permissions\Access;
use App\Support\Numbering;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * One month's salary: a request under REQ-004 until it is transferred, when it
 * takes the next salary number (SAL-007). The net is never stored - it is the
 * figures beside it, and a stored total could disagree with them.
 */
class SalaryPayment extends Model
{
    public const PENDING = 'Pending';

    public const TRANSFERRED = 'Transferred';

    public const REJECTED = 'Rejected';

    protected $guarded = ['id', 'request_no', 'salary_no'];

    protected function casts(): array
    {
        return [
            'month' => 'integer',
            'year' => 'integer',
            'basic' => Money::class,
            'allowances' => Money::class,
            'loan_deducted' => Money::class,
            'advance_deducted' => Money::class,
            'administrative' => Money::class,
            'payment_date' => 'date:Y-m-d',
            'paid_to' => 'array',
        ];
    }

    protected static function booted(): void
    {
        static::creating(function (SalaryPayment $payment): void {
            $payment->request_no ??= Numbering::code('REQ');
        });
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    /** The salary advances this month's pay holds back - each exactly once. */
    public function advances(): HasMany
    {
        return $this->hasMany(SalaryAdvance::class);
    }

    /**
     * Takes in the advances due from this month: every granted advance whose
     * deduction month this is and that no other salary has taken. They are
     * linked to this salary and their total becomes its advance deduction, so
     * an advance granted after the salary was prepared is still caught before
     * the transfer, and one already deducted is never deducted again.
     */
    public function takeAdvances(): void
    {
        if ($this->status !== self::PENDING) {
            return;
        }

        SalaryAdvance::dueIn($this->employee_id, $this->year, $this->month)
            ->whereNull('salary_payment_id')
            ->update(['salary_payment_id' => $this->id]);

        $this->advance_deducted = round($this->advances()->get()->sum(fn (SalaryAdvance $a) => $a->grantedAmount()), 3);
        $this->save();
    }

    /** A rejected salary gives its advances back, for the month's next salary. */
    public function releaseAdvances(): void
    {
        $this->advances()->update(['salary_payment_id' => null]);
        $this->advance_deducted = 0;
        $this->save();
    }

    public function gross(): float
    {
        return round((float) $this->basic + (float) $this->allowances, 3);
    }

    public function deductions(): float
    {
        return round((float) $this->loan_deducted + (float) $this->advance_deducted + (float) $this->administrative, 3);
    }

    public function net(): float
    {
        return round($this->gross() - $this->deductions(), 3);
    }

    public function transfer(): void
    {
        $this->salary_no ??= Numbering::code('SAL');
        $this->status = self::TRANSFERRED;
        $this->paid_to ??= self::payee($this->relationLoaded('employee') ? $this->employee : Employee::find($this->employee_id));
    }

    /**
     * Who was paid and into which account, as their profile stood when the
     * money went out (Part II 8): the payslip and the paid request keep
     * saying this after the profile is changed.
     *
     * @return array{name:?string, empNo:?string, department:?string, position:?string, bankName:?string, accountNumber:?string}|null
     */
    public static function payee(?Employee $employee): ?array
    {
        return $employee ? [
            'name' => $employee->name,
            'empNo' => $employee->emp_no,
            'department' => $employee->department,
            'position' => $employee->position ?: $employee->occupation,
            'bankName' => $employee->bank_name,
            'accountNumber' => $employee->account_number,
        ] : null;
    }

    public function scopeVisibleTo(Builder $query, User $user): Builder
    {
        return Access::restrict($query, $user);
    }
}
