<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * An employee's pay from one effective date until the next (Part V 19.4).
 */
class SalaryStructure extends Model
{
    /** The figures a structure holds: the basic salary, each allowance, the recurring deduction. */
    public const PAY = ['salary', ...Employee::ALLOWANCES, 'other_deduction'];

    protected $table = 'employee_salary_structures';

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['effective_from' => 'date:Y-m-d', ...array_fill_keys(self::PAY, 'float')];
    }

    public function employee(): BelongsTo
    {
        return $this->belongsTo(Employee::class);
    }

    public function recorder(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by');
    }

    public function allowances(): float
    {
        return round(array_sum(array_map(fn ($key) => (float) $this->{$key}, Employee::ALLOWANCES)), 3);
    }

    public function gross(): float
    {
        return round((float) $this->salary + $this->allowances(), 3);
    }
}
