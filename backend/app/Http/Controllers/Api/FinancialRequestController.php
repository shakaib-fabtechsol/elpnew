<?php

namespace App\Http\Controllers\Api;

use App\Enums\Decision;
use App\Enums\RequestStatus;
use App\Http\Controllers\Controller;
use App\Models\AssistanceRequest;
use App\Models\Bonus;
use App\Models\CourtFee;
use App\Models\Employee;
use App\Models\EntitlementRequest;
use App\Models\Loan;
use App\Models\PaymentRequest;
use App\Models\SalaryAdvance;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Permissions\Access;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;

/**
 * Finance > Financial Requests: every request for money on the SADEED
 * workflow, of every kind, in one list - and the four figures above it.
 *
 *   GET /financial-requests   ?stage=administration|accounting|approved|rejected|processed
 *                             ?court=court|courtFee|litigation   (court payments only)
 *                             ?search=   (number, employee, type, description)
 *
 * Each request stays its own module's record (salary advances, loans,
 * financial assistance, allowances and entitlements, bonuses, payment
 * requests to business partners, court fee payments); this only reads them
 * together. Payment requests and court payments are listed for whoever may
 * view those modules, as far as each module's own list reaches. Nobody sees more than their record access reaches,
 * exactly as on each module's own list. A withdrawn request is not listed.
 *
 * Stages, as the page names them:
 *   administration  waiting on management (Pending, or Returned to the employee)
 *   accounting      approved, waiting on the financial department to pay
 *   approved        paid out
 *   rejected        refused
 */
class FinancialRequestController extends Controller
{
    public const STAGES = ['administration', 'accounting', 'approved', 'rejected'];

    /**
     * Who a request pays, as the Filters panel's Payee Type names them (the
     * client, 10 Dec 2026). A business partner is placed by the class it was
     * given (Part II 10), never by its business activity: Government entities
     * and courts are Government Entities, Suppliers are Suppliers, Service
     * Providers are Service Providers, CSR partners are Other Entities;
     * employees and the people they ask for are Individuals.
     */
    public const GOVERNMENT = 'Government Entities';

    public const SUPPLIERS = 'Suppliers';

    public const SERVICE_PROVIDERS = 'Service Providers';

    public const OTHER = 'Other Entities';

    public const INDIVIDUALS = 'Individuals';

    public const PAYEE_TYPES = [self::GOVERNMENT, self::SUPPLIERS, self::SERVICE_PROVIDERS, self::OTHER, self::INDIVIDUALS];

    public function __invoke(Request $request): JsonResponse
    {
        $user = $request->user();
        $rows = collect();

        $sources = [
            SalaryAdvance::class => 'requested_on',
            Loan::class => 'requested_on',
            AssistanceRequest::class => 'request_date',
            EntitlementRequest::class => 'request_date',
            Bonus::class => 'recorded_on',
        ];

        foreach ($sources as $model => $dateColumn) {
            $model::query()
                ->visibleTo($user)
                ->where('status', '!=', RequestStatus::Cancelled->value)
                // A loan words its status from what has been repaid.
                ->with($model === Loan::class ? ['employee', 'decider', 'payer', 'payments'] : ['employee', 'decider', 'payer'])
                ->orderByDesc($dateColumn)
                ->get()
                ->each(fn (Model $record) => $rows->push($this->row($record)));
        }

        $this->paymentRequestRows($user)->each(fn (array $row) => $rows->push($row));
        $this->courtFeeRows($user)->each(fn (array $row) => $rows->push($row));

        $rows = $rows->sortByDesc(fn (array $row) => $row['requestDate'].'|'.str_pad((string) $row['recordId'], 10, '0', STR_PAD_LEFT))->values();

        // The figures are the whole list the reader may see, whatever is filtered below.
        $totals = $this->totals($rows);

        $stage = $request->string('stage')->toString();
        if ($stage === 'processed') {
            $rows = $rows->whereIn('stage', ['approved', 'rejected'])->values();
        } elseif (in_array($stage, self::STAGES, true)) {
            $rows = $rows->where('stage', $stage)->values();
        }

        $court = $request->string('court')->toString();
        if (in_array($court, ['court', 'courtFee', 'litigation'], true)) {
            $rows = $rows->filter(fn (array $row) => $row['source'] === 'court' && ($court === 'court' || $row['court']['kind'] === $court))->values();
        }

        $term = mb_strtolower(trim($request->string('search')->toString()));
        if ($term !== '') {
            $rows = $rows->filter(fn (array $row) => str_contains(mb_strtolower(implode(' ', [
                $row['number'], $row['typeLabel'], $row['description'], $row['beneficiary'],
                $row['employee']['empNo'] ?? '', $row['employee']['name'] ?? '',
            ])), $term))->values();
        }

        return response()->json(['data' => $rows->all(), 'totals' => $totals, 'payees' => $this->payees($rows)]);
    }

    /** A business partner's Payee Type. */
    public static function payeeTypeOf(?Supplier $supplier): string
    {
        if (! $supplier) {
            return self::OTHER;
        }

        return match ($supplier->partner_type) {
            Supplier::GOVERNMENT => self::GOVERNMENT,
            Supplier::SUPPLIER => self::SUPPLIERS,
            Supplier::SERVICE_PROVIDER => self::SERVICE_PROVIDERS,
            default => self::OTHER,
        };
    }

    /**
     * The names registered under each Payee Type, for the Payee Name list:
     * the business partners of that type, the courts paid, the employees -
     * and any payee on the list itself, so every row can be found by name.
     */
    private function payees(Collection $rows): array
    {
        $names = array_fill_keys(self::PAYEE_TYPES, []);

        Supplier::query()->where('status', 'Active')->get(['name', 'partner_type', 'category'])
            ->each(function (Supplier $one) use (&$names) {
                $names[self::payeeTypeOf($one)][] = $one->name;
            });
        Employee::query()->where('status', 'Active')->pluck('name')
            ->each(function ($name) use (&$names) {
                $names[self::INDIVIDUALS][] = $name;
            });
        $rows->each(function (array $row) use (&$names) {
            if (($row['payee']['name'] ?? '') !== '') {
                $names[$row['payee']['type']][] = $row['payee']['name'];
            }
        });

        return collect($names)->map(fn (array $list) => collect($list)->filter()->unique()->sort(SORT_NATURAL | SORT_FLAG_CASE)->values()->all())->all();
    }

    /** Payment requests to business partners, once submitted. */
    private function paymentRequestRows(User $user): Collection
    {
        if (! Access::allows($user, 'paymentRequests.view')) {
            return collect();
        }

        return PaymentRequest::query()
            ->visibleTo($user)
            ->where('status', '!=', 'draft')
            ->with(['lines', 'payments.account', 'events', 'creator.employee', 'supplier'])
            ->get()
            ->map(function (PaymentRequest $one): array {
                $stage = match ($one->status) {
                    'approved', 'partiallyPaid' => 'accounting',
                    'paid' => 'approved',
                    'rejected' => 'rejected',
                    default => 'administration',
                };
                $decided = $stage !== 'administration';
                $last = $one->events->last();
                $first = $one->events->first();
                $total = $one->total();
                $employee = $one->creator?->employee;
                $payment = $one->payments->last();
                // The step management decided on, and the step the payment was recorded at, with what was written there.
                // Management decides by approving, rejecting or returning it - or, at the finance manager, by approving and paying in one step.
                $decisionEvent = $one->events->last(fn ($event) => in_array($event->to_status, ['approved', 'rejected', 'returned'], true)
                    || ($event->from_status === 'finance' && in_array($event->to_status, ['partiallyPaid', 'paid'], true)));
                $paidWithDecision = $decisionEvent && in_array($decisionEvent->to_status, ['partiallyPaid', 'paid'], true);
                $paidEvent = $one->events->last(fn ($event) => in_array($event->to_status, ['partiallyPaid', 'paid'], true));

                return [
                    'key' => 'invoice-'.$one->id,
                    'source' => 'invoice',
                    'recordId' => $one->id,
                    'number' => $one->request_no ?: $one->reference,
                    'type' => 'paymentRequest',
                    'typeLabel' => 'Payment Request',
                    'description' => $one->lines->pluck('description')->filter()->implode(', ') ?: $one->invoice_number,
                    'beneficiary' => $one->supplier_name,
                    'payee' => ['type' => self::payeeTypeOf($one->supplier), 'name' => $one->supplier?->name ?? $one->supplier_name ?? ''],
                    'employee' => [
                        'id' => $employee?->id,
                        'empNo' => $employee?->emp_no ?? '',
                        'name' => $one->created_by_name ?? '',
                        'department' => $employee?->department ?? '',
                    ],
                    'branch' => $one->branch ?: $employee?->branch,
                    'requestDate' => $this->day($first?->happened_on ?? $one->invoice_date),
                    // Requested | Approved | Paid kept apart (Part IV 13.12): less may be approved than was asked.
                    'requestedAmount' => $total,
                    'approvedAmount' => $decided && $stage !== 'rejected' ? $one->approvedAmount() : null,
                    'paidAmount' => $one->paid(),
                    'approvalNote' => $one->approval_note,
                    'status' => $one->status,
                    'statusLabel' => PaymentRequest::STATUS_LABELS[$one->status] ?? $one->status,
                    'stage' => $stage,
                    'approvedBy' => $decided ? ($decisionEvent ?? $last)?->by_name : null,
                    'approvedAt' => $decided ? $this->day(($decisionEvent ?? $last)?->happened_on) : null,
                    // Who decided and when, a return included (approvedBy is only for a decided request).
                    'decidedBy' => $decisionEvent?->by_name,
                    'decidedAt' => $this->day($decisionEvent?->happened_on),
                    'decision' => match ($decisionEvent?->to_status) {
                        null => null,
                        'rejected' => Decision::Reject->label(),
                        'returned' => Decision::Return->label(),
                        default => Decision::Full->label(),
                    },
                    // Approved and paid in one step: what was written there is about the payment.
                    'managementComment' => $paidWithDecision ? null : $decisionEvent?->reason,
                    'caseFileNo' => null,
                    // When each stage happened, to the minute (Part IV 11.2).
                    'times' => [
                        'submitted' => $this->stamp($first?->created_at ?? $one->created_at),
                        'decided' => $this->stamp($decisionEvent?->created_at),
                        'paid' => $this->stamp($paidEvent?->created_at),
                    ],
                    'disbursement' => $payment ? [
                        'method' => $payment->method,
                        'bank' => $payment->account?->bank_name ?? $payment->from_account,
                        'accountNo' => $payment->account?->account_number,
                        'bankAccount' => $payment->from_account,
                        'date' => $this->day($payment->paid_on),
                        'reference' => $payment->reference,
                        'hasReceipt' => (bool) $payment->document_path,
                        'by' => $paidEvent?->by_name,
                        'comment' => $paidEvent?->reason,
                    ] : null,
                    // Once approved it is an expense, read on Expenses; until then on its request page, opened at it.
                    'link' => in_array($one->status, ['approved', 'partiallyPaid', 'paid'], true)
                        ? '/expenses'
                        : ($one->skipsAccountant() ? '/partner-disbursements' : '/expense-requests').'?request='.$one->id,
                ];
            });
    }

    /**
     * Court payments: what the court itself charges (Court Fees) and what the
     * case costs besides (Litigation Expenses - expert, translation and
     * document expenses). Approved is paid: the payment is recorded with it.
     */
    private function courtFeeRows(User $user): Collection
    {
        if (! Access::allows($user, 'courtFees.view')) {
            return collect();
        }

        return CourtFee::query()
            ->visibleTo($user)
            ->with(['client', 'submitter.employee'])
            ->get()
            ->map(function (CourtFee $fee): array {
                $employee = $fee->submitter?->employee;
                $stage = match ($fee->status) {
                    'Approved' => 'approved',
                    'Rejected' => 'rejected',
                    default => 'administration',
                };
                $kind = $fee->kind();

                return [
                    'key' => 'court-'.$fee->id,
                    'source' => 'court',
                    'recordId' => $fee->id,
                    'number' => $fee->fee_no,
                    'type' => $kind,
                    'typeLabel' => $kind === 'litigation' ? 'Litigation Expense' : 'Court Fee',
                    'description' => implode(' · ', array_filter([$fee->expense_type, $fee->case_no ? 'Case '.$fee->case_no : null])),
                    'beneficiary' => $fee->court ?? '',
                    'payee' => ['type' => self::GOVERNMENT, 'name' => $fee->court ?? ''],
                    // The fee itself under the court's name (the sheet's "Case Filing Fee").
                    'feeKind' => $fee->expense_type ?: $fee->subcategory,
                    'employee' => [
                        'id' => $employee?->id,
                        'empNo' => $employee?->emp_no ?? '',
                        'name' => $fee->submitted_by_name ?? '',
                        'department' => $employee?->department ?? '',
                    ],
                    'branch' => $fee->branch ?: $employee?->branch,
                    'requestDate' => $this->day($fee->submitted_at?->timezone(config('app.timezone'))),
                    'requestedAmount' => (float) $fee->amount,
                    'approvedAmount' => $stage === 'approved' ? (float) $fee->amount : null,
                    // A court fee is paid when it is approved.
                    'paidAmount' => $stage === 'approved' ? (float) $fee->amount : 0.0,
                    'status' => $fee->status,
                    'statusLabel' => $fee->status,
                    'stage' => $stage,
                    'approvedBy' => $stage === 'approved' ? $fee->finance_approved_by_name : ($stage === 'rejected' ? $fee->rejected_by_name : null),
                    'approvedAt' => $stage === 'approved'
                        ? $this->day($fee->finance_approved_at?->timezone(config('app.timezone')))
                        : ($stage === 'rejected' ? $this->day($fee->rejected_at?->timezone(config('app.timezone'))) : null),
                    'decision' => match ($stage) { 'approved' => 'Full Approval', 'rejected' => 'Rejection', default => null },
                    'managementComment' => $stage === 'rejected' ? $fee->rejection_reason : null,
                    // The accountant checks the fee before finance approves it.
                    'accountant' => $fee->accountant_approved_at ? [
                        'by' => $fee->accountant_approved_by_name,
                        'at' => $this->day($fee->accountant_approved_at->timezone(config('app.timezone'))),
                    ] : null,
                    'caseFileNo' => $fee->case_no,
                    'court' => [
                        'kind' => $kind,
                        'level' => $fee->level ?? '',
                        'fileNo' => $fee->case_no,
                        'client' => $fee->client?->displayName() ?: $fee->client_name,
                        'clientId' => $fee->client_id,
                        'opponent' => $fee->opponent ?? '',
                    ],
                    'disbursement' => $stage === 'approved' ? [
                        'method' => $fee->payment_method ?? '',
                        'bank' => $fee->bank ?? '',
                        'accountNo' => $fee->account_no ?? '',
                        'date' => $this->day($fee->finance_approved_at?->timezone(config('app.timezone'))),
                        'reference' => null,
                        'hasReceipt' => (bool) $fee->receipt_path,
                        'by' => $fee->accountant_approved_by_name ?: $fee->finance_approved_by_name,
                        'comment' => null,
                    ] : null,
                    'times' => [
                        'submitted' => $this->stamp($fee->submitted_at),
                        'decided' => $this->stamp($stage === 'rejected' ? $fee->rejected_at : $fee->finance_approved_at),
                        'paid' => $this->stamp($stage === 'approved' ? $fee->finance_approved_at : null),
                    ],
                    'link' => '/court-fee-payments/'.$fee->id,
                ];
            });
    }

    /** One request, read the same way whatever module it came from. */
    private function row(Model $record): array
    {
        [$source, $type, $typeLabel, $description, $date] = $this->describe($record);
        $employee = $record->employee;
        $requested = round($record->requestedAmount(), 3);
        $granted = $record->status->isGranted() ? round($record->grantedAmount(), 3) : null;
        $paid = $record->status === RequestStatus::Paid;
        $beneficiary = $record instanceof AssistanceRequest && $record->beneficiary && $record->beneficiary !== 'Employee (Self)'
            ? $record->beneficiary
            : $employee?->name;

        return [
            'key' => $source.'-'.$record->id,
            'source' => $source,
            'recordId' => $record->id,
            'number' => $record->request_no,
            'type' => $type,
            'typeLabel' => $typeLabel,
            'description' => $description,
            'beneficiary' => $beneficiary,
            'payee' => ['type' => self::INDIVIDUALS, 'name' => $beneficiary ?? ''],
            'employee' => $employee ? [
                'id' => $employee->id,
                'empNo' => $employee->emp_no,
                'name' => $employee->name,
                'department' => $employee->department,
            ] : null,
            'branch' => $employee?->branch,
            'requestDate' => $this->day($date),
            'requestedAmount' => $requested,
            'approvedAmount' => $granted,
            'paidAmount' => $record->status === RequestStatus::Paid ? (float) $granted : 0.0,
            'status' => $record->status->value,
            'statusLabel' => $record->statusLabel(),
            'stage' => $this->stage($record->status),
            'approvedBy' => $record->decider?->name,
            'approvedAt' => $this->day($record->decided_at),
            'decision' => $record->decision?->label(),
            'managementComment' => $record->management_comment,
            'caseFileNo' => $record instanceof EntitlementRequest ? $record->case_file_no : null,
            'times' => [
                'submitted' => $this->stamp($record->created_at),
                'decided' => $this->stamp($record->decided_at),
                'paid' => $this->stamp($paid ? $record->paid_at : null),
            ],
            'disbursement' => $paid ? [
                'method' => $record->payment_method,
                'bankAccount' => $record->bank_account,
                'date' => $this->day($record->payment_date),
                'reference' => $record->payment_reference,
                'hasReceipt' => (bool) $record->payment_receipt,
                'by' => $record->payer?->name,
                'comment' => $record->finance_comment,
            ] : null,
        ];
    }

    /** [source, type, type label, description, request date] for one record. */
    private function describe(Model $record): array
    {
        return match (true) {
            $record instanceof SalaryAdvance => [
                'advance', 'salaryAdvance', 'Salary Advance',
                $this->firstOf($record->reason, $record->purpose_other, $record->purpose !== SalaryAdvance::OTHER_PURPOSE ? $record->purpose : null)
                    ?? 'Advance for '.$record->deduct_month.' '.$record->deduct_year.'.',
                $record->requested_on,
            ],
            $record instanceof Loan => [
                'loan', 'loan', 'Loan Request',
                $this->firstOf($record->comment) ?? $record->kind,
                $record->requested_on,
            ],
            $record instanceof AssistanceRequest => [
                'assistance', 'assistance', 'Financial Assistance',
                $this->firstOf($record->purpose, $record->notes) ?? $record->assistance_type,
                $record->request_date,
            ],
            $record instanceof EntitlementRequest => [
                'entitlement', $record->kind, $this->entitlementLabel($record->kind),
                $this->entitlementDescription($record),
                $record->request_date,
            ],
            $record instanceof Bonus => [
                'bonus', 'bonus', 'Bonus',
                $this->firstOf($record->notes, $record->bonus_type) ?? $record->bonus_subcategory,
                $record->recorded_on,
            ],
        };
    }

    private function entitlementLabel(string $kind): string
    {
        return [
            'leaveEncashment' => 'Leave Encashment',
            'overtime' => 'Overtime',
            'medical' => 'Medical Reimbursement',
            'transport' => 'Transport Allowance',
            'travel' => 'Travel Allowance',
            'airTicket' => 'Air Ticket Allowance',
            'notice' => 'Notice Pay',
            'endOfService' => 'End of Service',
        ][$kind] ?? 'Entitlement';
    }

    private function entitlementDescription(EntitlementRequest $record): string
    {
        $hours = rtrim(rtrim(number_format((float) $record->hours, 2, '.', ''), '0'), '.');
        $days = rtrim(rtrim(number_format((float) $record->days, 2, '.', ''), '0'), '.');

        return match ($record->kind) {
            'overtime' => $this->firstOf($record->reason) ?? $hours.' overtime hours'.($record->period ? ' ('.$record->period.')' : '').'.',
            'leaveEncashment' => $this->firstOf($record->reason) ?? $days.' leave days encashed'.($record->year ? ' ('.$record->year.')' : '').'.',
            default => $this->firstOf($record->reason, $record->invoice['purpose'] ?? null, $record->invoice['supplierName'] ?? null)
                ?? $this->entitlementLabel($record->kind),
        };
    }

    private function stage(RequestStatus $status): string
    {
        return match ($status) {
            RequestStatus::Approved => 'accounting',
            RequestStatus::Paid => 'approved',
            RequestStatus::Rejected => 'rejected',
            default => 'administration',
        };
    }

    /**
     * The cards: how many requests stand at each stage and what they come to -
     * what was asked for while it waits or was refused, what was granted once
     * management approved it.
     */
    private function totals(Collection $rows): array
    {
        $sum = fn (Collection $set, string $field) => round((float) $set->sum(fn (array $row) => $row[$field] ?? $row['requestedAmount']), 3);
        $figure = function (string $stage, string $field) use ($rows, $sum): array {
            $set = $rows->where('stage', $stage);

            return ['count' => $set->count(), 'amount' => $sum($set, $field)];
        };

        // Court Expenses: the court payments alone, whatever their stage, split into their two kinds.
        $court = $rows->where('source', 'court');
        $courtFigure = fn (Collection $set): array => ['count' => $set->count(), 'amount' => round((float) $set->sum('requestedAmount'), 3)];

        return [
            'administration' => $figure('administration', 'requestedAmount'),
            'accounting' => $figure('accounting', 'approvedAmount'),
            'approved' => $figure('approved', 'approvedAmount'),
            'rejected' => $figure('rejected', 'requestedAmount'),
            'court' => [
                ...$courtFigure($court),
                'courtFee' => $courtFigure($court->filter(fn (array $row) => $row['court']['kind'] === 'courtFee')),
                'litigation' => $courtFigure($court->filter(fn (array $row) => $row['court']['kind'] === 'litigation')),
            ],
        ];
    }

    private function firstOf(?string ...$values): ?string
    {
        foreach ($values as $value) {
            if ($value !== null && trim($value) !== '') {
                return trim($value);
            }
        }

        return null;
    }

    /** A moment as the screens show it: date and time, in the firm's time zone. */
    private function stamp(mixed $value): ?string
    {
        return $value instanceof CarbonInterface ? $value->copy()->timezone(config('app.timezone'))->toIso8601String() : null;
    }

    private function day(mixed $value): ?string
    {
        return $value instanceof CarbonInterface ? $value->toDateString() : ($value ? substr((string) $value, 0, 10) : null);
    }
}
