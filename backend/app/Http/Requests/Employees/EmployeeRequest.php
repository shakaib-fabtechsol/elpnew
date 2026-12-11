<?php

namespace App\Http\Requests\Employees;

use App\Http\Requests\ApiRequest;
use App\Models\Employee;
use App\Support\ShortName;
use Illuminate\Validation\Rule;

/**
 * The employee record. On create the few things a record cannot exist without
 * are required; on update (PATCH) only what is sent is checked and changed.
 */
class EmployeeRequest extends ApiRequest
{
    /**
     * The departments a record may name: the firm's three circles
     * (lib/constants.js DEPARTMENTS). The older department names were moved
     * onto these by a migration and are no longer taken.
     */
    public const JUDICIAL = 'Judicial';
    public const ADMINISTRATIVE = 'Administrative';
    public const FINANCIAL = 'Financial / Accounting';
    public const DEPARTMENTS = [self::JUDICIAL, self::ADMINISTRATIVE, self::FINANCIAL];

    /** A lawyer's level, as older records say it and as the grade on the form now says it. */
    public const PRACTICE_LEVELS = [
        'Trainee Lawyer', 'Primary Lawyer', 'Appeal Lawyer', 'Supreme Court Lawyer', 'Non-Practicing Lawyers Register',
        'Primary Court Lawyer', 'Appeal Court Lawyer', 'Non-Practicing Lawyer',
    ];

    /** Adding and changing a record each need their permission - checked before the body is. */
    public function authorize(): bool
    {
        return (bool) $this->user()?->can('permission', $this->isMethod('post') ? 'employees.create' : 'employees.edit');
    }

    /**
     * IBAN and SWIFT codes are written in capitals; one typed in small
     * letters is the same code, so it is put into capitals rather than
     * refused.
     */
    protected function prepareForValidation(): void
    {
        foreach (['iban', 'swiftCode'] as $key) {
            if (is_string($this->input($key))) {
                $this->merge([$key => strtoupper(trim($this->input($key)))]);
            }
        }
    }

    public function rules(): array
    {
        $creating = $this->isMethod('post');
        $req = $creating ? 'required' : 'sometimes';
        $id = $this->route('employee');

        $date = ['nullable', 'date_format:Y-m-d'];
        $money = ['nullable', 'numeric', 'min:0'];
        $text = fn (int $max = 255) => ['nullable', 'string', 'max:'.$max];

        return [
            'employeeName' => [$req, 'string', 'max:255'],
            'arabicName' => $text(),
            // Left empty, the record works its own out (see Employee). Typed,
            // it must be one nobody else goes by - that is all it is for.
            'shortName' => [...$text(120), function (string $attribute, mixed $value, \Closure $fail) use ($id) {
                $exceptId = $id instanceof Employee ? $id->id : (is_numeric($id) ? (int) $id : null);
                $other = filled($value) ? ShortName::heldBy((string) $value, 'short_name', $exceptId) : null;
                if ($other) {
                    $fullName = $this->input('employeeName') ?: ($id instanceof Employee ? $id->name : null);
                    $suggestion = ShortName::unique($fullName, 'short_name', $exceptId);
                    $fail('Another employee ('.$other->name.', '.$other->emp_no.') already uses this short name.'
                        .($suggestion && mb_strtolower($suggestion) !== mb_strtolower((string) $value) ? ' Suggested: '.$suggestion.'.' : ''));
                }
            }],
            'shortNameAr' => $text(120),
            'nationality' => $text(60),
            'gender' => ['nullable', Rule::in(['Male', 'Female'])],
            'dateOfBirth' => [...$date, 'before:today'],

            'civilId' => [...$text(40), Rule::unique('employees', 'civil_id')->ignore($id)->whereNull('deleted_at')],
            'idExpiry' => $date,
            'passportNumber' => $text(40),
            'passportExpiry' => $date,
            'visaNo' => $text(40),
            'visaExpiry' => $date,
            'workPermitNo' => $text(40),
            'workPermitExpiry' => $date,
            'lawyerCardNo' => $text(40),
            'lawyerCardExpiry' => $date,

            'dialCode' => $text(8),
            'phone' => ['nullable', 'regex:/^[0-9 -]{6,20}$/'],
            'workDialCode' => $text(8),
            'workPhone' => ['nullable', 'regex:/^[0-9 -]{6,20}$/'],
            'workEmail' => ['nullable', 'email', 'max:255', Rule::unique('employees', 'work_email')->ignore($id)->whereNull('deleted_at')],
            'personalEmail' => ['nullable', 'email', 'max:255'],
            'address' => $text(1000),
            'emergencyName' => $text(),
            'emergencyRelationship' => $text(40),
            'emergencyDialCode' => $text(8),
            'emergencyPhone' => ['nullable', 'regex:/^[0-9 -]{6,20}$/'],

            'status' => ['nullable', Rule::in(['Active', 'Inactive'])],
            'branch' => $text(60),
            // Not asked on Add Employee (the client's sheets have no such
            // field): left out on create, it is set as the record is made -
            // see columns(). Once a record has one, a change cannot empty it.
            'dateOfJoining' => [$creating ? 'nullable' : 'sometimes', 'date_format:Y-m-d'],
            'employmentType' => ['nullable', Rule::in(['Full-Time', 'Part-Time', 'Temporary'])],
            'employmentEndDate' => [
                ...$date,
                Rule::when($this->filled('dateOfJoining'), 'after_or_equal:dateOfJoining'),
                Rule::when($this->filled('contractStartDate'), 'after:contractStartDate'),
            ],
            'category' => $text(60),
            'jobLevel' => $text(60),
            'department' => [$req, Rule::in(self::DEPARTMENTS)],
            'occupation' => [$req, 'string', 'max:80'],
            'practiceLevel' => ['nullable', Rule::in(self::PRACTICE_LEVELS)],
            'position' => $text(80),
            'grade' => $text(40),

            // Leaving: an inactive record says when and why.
            'lastWorkingDate' => [...$date, 'required_if:status,Inactive'],
            'decisionMaker' => [...$text(40), 'required_if:status,Inactive'],
            'reasonForLeaving' => $text(80),
            'managementReason' => $text(80),

            'contractType' => ['nullable', Rule::in(['Fixed-term', 'Indefinite-term'])],
            'contractStartDate' => $date,
            // A temporary contract's end comes after its start (employmentEndDate above).
            // A trainee's training period, apart from any contract.
            'trainingStart' => $date,
            'trainingEnd' => [...$date, Rule::when($this->filled('trainingStart'), 'after:trainingStart')],
            'probationPeriod' => $text(20),
            'noticePeriod' => $text(20),
            'annualLeaveDays' => ['nullable', 'integer', 'between:0,365'],

            // Asked first on Add Employee; they decide which papers and steps apply.
            'professionalClassification' => ['nullable', Rule::in(['Lawyer', 'Non-Lawyer'])],
            'staffCategory' => ['nullable', Rule::in(['Permanent', 'Intern / Trainee'])],
            'paid' => ['nullable', 'boolean'],

            // Personal Information: education, languages, and the CV as a paragraph.
            'highestEducation' => ['nullable', Rule::in(self::EDUCATION_LEVELS)],
            'languages' => ['nullable', 'array', 'max:12'],
            'languages.*' => ['string', 'max:30'],
            'cvSummary' => ['nullable', 'string', 'max:3000'],

            // An unpaid employee (a trainee without a salary) has none to give.
            'salary' => [
                $creating ? Rule::requiredIf(fn () => $this->input('paid') !== false) : 'sometimes',
                'nullable', 'numeric', $this->input('paid') === false ? 'min:0' : 'gt:0',
            ],
            'special' => $money, 'housing' => $money, 'phoneAllowance' => $money, 'transport' => $money,
            'electricity' => $money, 'water' => $money, 'loan' => $money, 'salaryAdvance' => $money,
            'disciplinary' => $money, 'otherDeduction' => $money, 'administrative' => $money,
            'salaryEffectiveDate' => $date,
            'salaryPaymentMethod' => ['nullable', Rule::in(Employee::SALARY_PAYMENT_METHODS)],

            'bankName' => $text(60),
            'accountHolder' => $text(),
            'accountNumber' => ['nullable', 'regex:/^[0-9 ]{6,40}$/'],
            'iban' => ['nullable', 'regex:/^[A-Z]{2}[0-9A-Z ]{10,32}$/'],
            'swiftCode' => ['nullable', 'regex:/^[A-Z0-9]{8}([A-Z0-9]{3})?$/'],

            'socialProtection' => ['nullable', 'boolean'],
            'spRegistrationNo' => $text(40),
            'spRegistrationDate' => $date,
        ];
    }

    /** The levels Personal Information offers, lowest first. */
    public const EDUCATION_LEVELS = [
        'Secondary School', 'Diploma', 'Bachelor\'s Degree', 'Master\'s Degree', 'Doctorate (PhD)', 'Other',
    ];

    public function messages(): array
    {
        return [
            'trainingEnd.after' => 'The training end date must be after its start date.',
            'employmentEndDate.after' => 'The contract end date must be after its start date.',
            'lastWorkingDate.required_if' => 'An inactive employee needs a last working day.',
            'decisionMaker.required_if' => 'Say whose decision the leaving was.',
            'iban.regex' => 'Enter a valid IBAN: two letters, then 10 to 32 letters or digits (e.g. OM81 0270 3120 4567 8901 234).',
            'swiftCode.regex' => 'Enter a valid SWIFT code: 8 or 11 letters or digits (e.g. BMUSOMRX).',
            'accountNumber.regex' => 'Enter a valid account number: digits only, at least 6.',
            'phone.regex' => 'Enter a valid phone number: 6 to 20 digits.',
            'workPhone.regex' => 'Enter a valid work phone number: 6 to 20 digits.',
            'emergencyPhone.regex' => 'Enter a valid emergency phone number: 6 to 20 digits.',
        ];
    }

    /** The form calls the names employeeName / arabicName; the record name / name_ar. */
    public function columns(): array
    {
        $data = parent::columns();

        foreach (['employee_name' => 'name', 'arabic_name' => 'name_ar'] as $from => $to) {
            if (array_key_exists($from, $data)) {
                $data[$to] = $data[$from];
                unset($data[$from]);
            }
        }

        // Left alone when empty: "not answered" is not "No" (see below).
        if (isset($data['social_protection'])) {
            $data['social_protection'] = (bool) $data['social_protection'];
        }
        if (isset($data['paid'])) {
            $data['paid'] = (bool) $data['paid'];
        }
        // No salary on an unpaid record is a salary of nothing.
        if (array_key_exists('salary', $data) && $data['salary'] === null) {
            $data['salary'] = 0;
        }

        // These columns always hold a value. Sent empty, they are left out:
        // a new record then takes the column's default (Active, +968, 30
        // days...) and an existing one keeps what it has.
        foreach (['status', 'salary_payment_method', 'dial_code', 'work_dial_code', 'emergency_dial_code', 'annual_leave_days', 'social_protection', 'paid'] as $key) {
            if (array_key_exists($key, $data) && $data[$key] === null) {
                unset($data[$key]);
            }
        }

        // The Date of Joining, when a new record is made without one: the
        // day a trainee's training starts, the day a temporary contract
        // starts, otherwise the day the record is created.
        if ($this->isMethod('post') && empty($data['date_of_joining'])) {
            $data['date_of_joining'] = match (true) {
                ($data['staff_category'] ?? null) === 'Intern / Trainee' && filled($data['training_start'] ?? null) => $data['training_start'],
                ($data['contract_type'] ?? null) === 'Fixed-term' && filled($data['contract_start_date'] ?? null) => $data['contract_start_date'],
                default => now()->toDateString(),
            };
        }

        // Empty money fields are zero, not "nothing".
        foreach ([...Employee::ALLOWANCES, ...Employee::DEDUCTIONS] as $key) {
            if (array_key_exists($key, $data) && $data[$key] === null) {
                $data[$key] = 0;
            }
        }

        return $data;
    }
}
