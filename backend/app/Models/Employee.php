<?php

namespace App\Models;

use App\Casts\Money;
use App\Support\Numbering;
use App\Support\ShortName;
use Illuminate\Database\Eloquent\Builder;
use App\Models\Concerns\HasPermanentId;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Employee extends Model
{
    use HasPermanentId, SoftDeletes;

    // Every change to the profile is kept (Part II 8).
    use Concerns\LogsProfileChanges;

    /** How a salary is paid; Bank Transfer unless said otherwise. */
    public const SALARY_PAYMENT_METHODS = ['Bank Transfer', 'Check', 'Cash'];

    /** The allowances that sit on top of basic pay. */
    public const ALLOWANCES = ['special', 'housing', 'phone_allowance', 'transport', 'electricity', 'water'];

    /** What is held back from a month's pay as a standing deduction. */
    public const DEDUCTIONS = ['loan', 'salary_advance', 'disciplinary', 'other_deduction', 'administrative'];

    protected $guarded = ['id', 'emp_no'];

    protected function casts(): array
    {
        $money = array_fill_keys(['salary', ...self::ALLOWANCES, ...self::DEDUCTIONS], Money::class);

        $dates = array_fill_keys([
            'date_of_birth', 'id_expiry', 'passport_expiry', 'visa_expiry', 'work_permit_expiry',
            'lawyer_card_expiry', 'date_of_joining', 'employment_end_date', 'last_working_date',
            'contract_start_date', 'training_start', 'training_end', 'salary_effective_date', 'sp_registration_date',
        ], 'date:Y-m-d');

        return [...$money, ...$dates, 'social_protection' => 'boolean', 'paid' => 'boolean', 'languages' => 'array', 'annual_leave_days' => 'integer', 'salary_method_approved_at' => 'datetime'];
    }

    protected static function booted(): void
    {
        // EMP0026: handed out by the server, never typed (Part II 17). It
        // stays with the employee through transfers, department changes and
        // leaving.
        static::creating(function (Employee $employee): void {
            $employee->emp_no ??= Numbering::record('EMP');
        });

        // The pay as entered, kept from its effective date (Part V 19.4).
        static::saved(function (Employee $employee): void {
            $changed = $employee->wasRecentlyCreated ? SalaryStructure::PAY : array_values(array_filter(SalaryStructure::PAY, fn ($key) => $employee->wasChanged($key)));
            if (! $changed && ! $employee->wasChanged('salary_effective_date')) {
                return;
            }
            $from = $employee->salary_effective_date?->format('Y-m-d') ?? now()->toDateString();
            $figures = collect(SalaryStructure::PAY)->mapWithKeys(fn ($key) => [$key => (float) $employee->{$key}])->all();
            SalaryStructure::updateOrCreate(['employee_id' => $employee->id, 'effective_from' => $from], [...$figures, 'recorded_by' => auth()->id()]);
            // What changed now carries into the changes already set for later.
            if ($changed) {
                SalaryStructure::where('employee_id', $employee->id)->where('effective_from', '>', $from)
                    ->update(array_intersect_key($figures, array_flip($changed)));
            }
            // The record shows the pay in force today; a later one waits in
            // its structure until its day comes (payroll:apply-salary-changes).
            $employee->unsetRelation('salaryStructures');
            if ($from > now()->toDateString()) {
                $employee->applyPayInForce();
            }
        });

        // A record saved without a short name is given one: first and family
        // name, lengthened only as far as it takes to be nobody else's. One
        // that is already there - worked out earlier or typed by hand - is
        // never replaced here, whatever happens to the full name.
        static::saving(function (Employee $employee): void {
            // Pay changed with no new effective date: it takes effect today,
            // so the structure in force until now is kept (Part V 19.4).
            if ($employee->exists && $employee->isDirty(SalaryStructure::PAY) && ! $employee->isDirty('salary_effective_date')) {
                $employee->salary_effective_date = now()->toDateString();
            }
            // A new payment method needs approving afresh (Part V 19.2).
            if ($employee->exists && $employee->isDirty('salary_payment_method')) {
                $employee->salary_method_approved_by = null;
                $employee->salary_method_approved_at = null;
            }
            foreach (['short_name' => 'name', 'short_name_ar' => 'name_ar'] as $short => $full) {
                if (blank($employee->getAttributes()[$short] ?? null) && filled($employee->getAttributes()[$full] ?? null)) {
                    $employee->{$short} = ShortName::unique($employee->{$full}, $short, $employee->id);
                }
            }
        });
    }

    public function salaryStructures(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(SalaryStructure::class)->orderBy('effective_from');
    }

    /**
     * The pay in force on a day: the latest structure that began by then, or
     * the earliest one for a day before any (Part V 19.4). One is made from
     * the record itself when none has been kept.
     */
    public function structureOn(string $date): SalaryStructure
    {
        $all = $this->relationLoaded('salaryStructures') ? $this->salaryStructures : $this->salaryStructures()->get();
        $found = $all->filter(fn (SalaryStructure $s) => $s->effective_from->format('Y-m-d') <= $date)->last() ?? $all->first();

        return $found ?? new SalaryStructure([
            'employee_id' => $this->id,
            'effective_from' => $this->salary_effective_date?->format('Y-m-d'),
            ...collect(SalaryStructure::PAY)->mapWithKeys(fn ($key) => [$key => (float) $this->{$key}])->all(),
        ]);
    }

    /** The record's pay set to the structure in force today, without logging it as an edit. */
    public function applyPayInForce(): bool
    {
        $today = $this->structureOn(now()->toDateString());
        $figures = collect(SalaryStructure::PAY)->mapWithKeys(fn ($key) => [$key => (float) $today->{$key}])->all();
        $current = collect(SalaryStructure::PAY)->mapWithKeys(fn ($key) => [$key => (float) $this->{$key}])->all();
        $date = $today->effective_from?->format('Y-m-d');
        if ($figures == $current && $this->salary_effective_date?->format('Y-m-d') === $date) {
            return false;
        }
        // Written straight to the row: inside a save's own events the model
        // still compares with the values from before that save, and would
        // skip what looks unchanged.
        $values = [...$figures, 'salary_effective_date' => $date];
        $this->newQueryWithoutScopes()->whereKey($this->getKey())->update($values);
        $this->forceFill($values)->syncOriginalAttributes(array_keys($values));

        return true;
    }

    /**
     * Paid outside the bank (cash or cheque) - never WPS-compliant - and
     * whether that has the reason, the document and the approval it needs
     * (Part V 19.2).
     */
    public function paidOutsideBank(): bool
    {
        return ($this->salary_payment_method ?? 'Bank Transfer') !== 'Bank Transfer';
    }

    public function outsideBankApproved(): bool
    {
        return filled($this->salary_method_reason) && filled($this->salary_method_document) && $this->salary_method_approved_at !== null;
    }

    /** The name lists, requests and approvals show; the full one where none was set. */
    public function displayName(): string
    {
        return $this->short_name ?: $this->name;
    }

    /* ------------------------------------------------------------- pay */

    public function totalAllowances(): float
    {
        return round(array_sum(array_map(fn ($key) => (float) $this->{$key}, self::ALLOWANCES)), 3);
    }

    public function totalDeductions(): float
    {
        return round(array_sum(array_map(fn ($key) => (float) $this->{$key}, self::DEDUCTIONS)), 3);
    }

    public function grossSalary(): float
    {
        return round((float) $this->salary + $this->totalAllowances(), 3);
    }

    public function netSalary(): float
    {
        return round($this->grossSalary() - $this->totalDeductions(), 3);
    }

    /* ------------------------------------------------------------ scopes */

    /** ?search= over number, both names, department, occupation, civil ID. */
    public function scopeSearch(Builder $query, ?string $term): Builder
    {
        if (! $term) {
            return $query;
        }

        return $query->where(function (Builder $q) use ($term): void {
            foreach (['emp_no', 'name', 'name_ar', 'department', 'occupation', 'civil_id', 'branch'] as $column) {
                $q->orWhere($column, 'like', '%'.$term.'%');
            }
        });
    }

    /* --------------------------------------------------------- relations */

    public function user(): HasOne
    {
        return $this->hasOne(User::class);
    }

    public function documents(): HasMany
    {
        return $this->hasMany(EmployeeDocument::class);
    }

    public function salaryAdvances(): HasMany
    {
        return $this->hasMany(SalaryAdvance::class);
    }

    public function loans(): HasMany
    {
        return $this->hasMany(Loan::class);
    }

    public function entitlements(): HasMany
    {
        return $this->hasMany(EntitlementRequest::class);
    }

    public function assistanceRequests(): HasMany
    {
        return $this->hasMany(AssistanceRequest::class);
    }

    public function bonuses(): HasMany
    {
        return $this->hasMany(Bonus::class);
    }

    public function commissions(): HasMany
    {
        return $this->hasMany(Commission::class);
    }

    public function leaves(): HasMany
    {
        return $this->hasMany(Leave::class);
    }

    public function violations(): HasMany
    {
        return $this->hasMany(Violation::class);
    }

    public function generalRequests(): HasMany
    {
        return $this->hasMany(GeneralRequest::class);
    }

    public function salaryPayments(): HasMany
    {
        return $this->hasMany(SalaryPayment::class);
    }
}
