<?php

namespace App\Services\Payroll;

use App\Models\BankStatementLine;
use App\Models\Employee;
use App\Models\Payroll;
use App\Models\PayrollLine;
use App\Models\SalaryPayment;
use App\Models\User;
use App\Services\Ai\AiClient;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\Schema;
use App\Services\Banking\BookEntries;
use Carbon\CarbonImmutable;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;

/**
 * Payroll Intelligence (Part V 19.16): what in a month's payroll is worth a
 * second look, why it differs from the month before, how its cost moves,
 * and (with AI connected) a plain reading of all that and answers to
 * management's questions.
 *
 * The findings, the differences and the trend are the payroll engine's own,
 * worked out here from the records, each linked to the record it is about.
 * The AI is given them and only explains: it is told not to work out new
 * figures, it may cite only findings that exist (anything else it names is
 * dropped), and no statutory or financial figure comes from it. With no AI,
 * or none answering, the engine's findings stand on their own and say so.
 */
final class PayrollIntelligence
{
    /** Months of cost shown in the trend, this one included. */
    private const TREND_MONTHS = 6;

    /** Largest per-employee differences listed when explaining the month. */
    private const DRIVERS = 5;

    public function __construct(private AiClient $ai, private BookEntries $book) {}

    /**
     * The engine's reading of a month: `$data` is what the Payroll page shows
     * for it (PayrollController::show), so findings agree with the page.
     */
    public function read(array $data, User $user): array
    {
        $findings = collect($this->fromChecks($data))
            ->concat($this->duplicates($data, $user))
            ->concat($this->socialProtection($data))
            ->concat($this->visas($data))
            ->concat($this->bankMatches($data))
            ->values()
            ->map(fn (array $finding, int $i) => ['id' => 'F'.($i + 1), ...$finding])
            ->all();

        return [
            'month' => $data['month'],
            'label' => $data['label'],
            'findings' => $findings,
            'differences' => $this->differences($data),
            'trend' => $this->trend($data, $user),
        ];
    }

    /**
     * The AI's reading of the engine's: a short summary, each point tied to
     * the findings it rests on, and the answer to a question if one is asked.
     */
    public function explain(array $reading, ?string $question): array
    {
        if (! $this->ai->available()) {
            return ['available' => false, 'engine' => 'rules'];
        }
        $key = 'payroll-intelligence:'.sha1(json_encode([$this->ai->engine(), $reading, $question]));
        try {
            $answer = Cache::remember($key, now()->addHours(12), fn () => $this->ask($reading, $question));
        } catch (AiUnavailable) {
            return ['available' => false, 'engine' => 'rules'];
        }

        // Only findings that exist may be cited.
        $known = collect($reading['findings'])->pluck('id')->flip();
        $points = collect($answer['points'] ?? [])
            ->filter(fn ($point) => is_string($point['text'] ?? null) && trim($point['text']) !== '')
            ->map(fn ($point) => [
                'text' => trim($point['text']),
                'refs' => collect($point['refs'] ?? [])->filter(fn ($ref) => is_string($ref) && isset($known[$ref]))->unique()->values()->all(),
            ])
            ->take(8)->values()->all();

        return [
            'available' => true,
            'engine' => $this->ai->engine(),
            'summary' => trim((string) ($answer['summary'] ?? '')),
            'points' => $points,
            'question' => $question,
            'answer' => $question !== null ? trim((string) ($answer['answer'] ?? '')) : null,
        ];
    }

    private function ask(array $reading, ?string $question): array
    {
        return $this->ai->json(
            implode("\n", [
                'You explain a law firm\'s monthly payroll in Oman to its management, in plain English.',
                'You are given the payroll engine\'s findings (each with an id such as F3), how the month differs from the one before, and the cost trend. All amounts are in OMR.',
                'Use only those facts. Do not work out new salaries, deductions, contributions, gratuities or any other statutory figure: the payroll engine controls every calculation.',
                'summary: two or three sentences on the month and what most needs attention.',
                'points: up to six short points, most important first; refs lists the ids of the findings a point rests on (empty when it rests on the differences or the trend).',
                'answer: when a question is given, answer it from the facts in a few sentences, citing finding ids in brackets, and say plainly when the facts do not answer it; otherwise null.',
            ]),
            json_encode(['payroll' => $reading, 'question' => $question], JSON_UNESCAPED_UNICODE),
            Schema::object([
                'summary' => Schema::string(),
                'points' => Schema::list(Schema::object([
                    'text' => Schema::string(),
                    'refs' => Schema::list(Schema::string()),
                ])),
                'answer' => Schema::string(nullable: true),
            ]),
        );
    }

    /* ------------------------------------------------------------ findings */

    /** The page's own checks, sorted into what they point at. */
    private function fromChecks(array $data): array
    {
        $areas = [
            'change' => 'Unusual change', 'deductions' => 'Unusual deduction', 'duplicate' => 'Duplicate payment',
            'bank' => 'Compliance', 'method' => 'Compliance', 'terminated' => 'Compliance', 'net' => 'Compliance',
        ];

        return collect($data['checks'] ?? [])
            ->filter(fn (array $check) => isset($areas[$check['kind']]))
            ->map(fn (array $check) => [
                'area' => $areas[$check['kind']],
                'level' => $check['level'],
                'title' => $check['name'],
                'text' => $check['text'],
                'link' => ['label' => 'Employee record', 'href' => '/employees/'.$check['employeeId']],
            ])->values()->all();
    }

    /** More than one salary for the same person and month, outside what the payroll already guards. */
    private function duplicates(array $data, User $user): array
    {
        $month = CarbonImmutable::parse($data['month'].'-01');

        return SalaryPayment::query()->visibleTo($user)->with('employee')
            ->where('year', $month->year)->where('month', $month->month)
            ->where('status', '!=', SalaryPayment::REJECTED)
            ->get()
            ->groupBy('employee_id')
            ->filter(fn (Collection $salaries) => $salaries->count() > 1)
            ->map(fn (Collection $salaries) => [
                'area' => 'Duplicate payment',
                'level' => 'error',
                'title' => $salaries->first()->employee?->name ?? 'Employee',
                'text' => $salaries->count().' salaries for '.$data['label'].' ('.$salaries->map(fn ($s) => $s->salary_no ?: $s->request_no)->implode(', ').') totalling '
                    .number_format($salaries->sum(fn (SalaryPayment $s) => $s->net()), 3).' OMR - check one is not paid twice.',
                'link' => ['label' => 'Salaries', 'href' => '/finance/salaries'],
            ])->values()->all();
    }

    /** Coverage that does not agree with nationality: contributions, and who pays the gratuity, follow it. */
    private function socialProtection(array $data): array
    {
        $ids = collect($data['lines'] ?? [])->pluck('employeeId');

        return Employee::query()->whereIn('id', $ids)->get()
            ->map(function (Employee $employee) {
                $omani = $employee->nationality === 'Omani';
                if ($omani && ! $employee->social_protection) {
                    $text = 'Omani but not marked as covered by the Social Protection Fund - contributions may be missing.';
                } elseif (! $omani && $employee->social_protection) {
                    $text = ($employee->nationality ?: 'Nationality not recorded').' but marked as covered by the Social Protection Fund - the end-of-service benefit is then treated as paid by the Fund. Check the registration.';
                } else {
                    return null;
                }

                return [
                    'area' => 'Social protection', 'level' => 'warning', 'title' => $employee->name, 'text' => $text,
                    'link' => ['label' => 'Employee record', 'href' => '/employees/'.$employee->id],
                ];
            })->filter()->values()->all();
    }

    /** Paid while the visa (the basis for working) has run out. */
    private function visas(array $data): array
    {
        $end = CarbonImmutable::parse($data['month'].'-01')->endOfMonth();
        $ids = collect($data['lines'] ?? [])->pluck('employeeId');

        return Employee::query()->whereIn('id', $ids)->whereNotNull('visa_expiry')->whereDate('visa_expiry', '<', $end->format('Y-m-d'))->get()
            ->map(fn (Employee $employee) => [
                'area' => 'Compliance', 'level' => 'warning', 'title' => $employee->name,
                'text' => 'Visa expired on '.$employee->visa_expiry->format('d/m/Y').' - check the work permit before paying.',
                'link' => ['label' => 'Employee record', 'href' => '/employees/'.$employee->id],
            ])->values()->all();
    }

    /** A payroll transfer not yet matched, and the statement line that looks like it. */
    private function bankMatches(array $data): array
    {
        $paid = PayrollLine::query()->whereHas('payroll', fn ($q) => $q->where('month', $data['month']))
            ->whereNotNull('salary_payment_id')->pluck('salary_payment_id')->all();
        if (! $paid) {
            return [];
        }
        $entries = $this->book->all()->filter(fn (array $e) => array_intersect($e['salaryIds'] ?? [], $paid));
        $matched = BankStatementLine::query()->whereNotNull('matched_key')->pluck('matched_key')->flip();

        return $entries->reject(fn (array $e) => isset($matched[$e['key']]))
            ->map(function (array $entry) {
                $date = CarbonImmutable::parse($entry['date']);
                $line = BankStatementLine::query()->whereNull('matched_key')
                    ->whereHas('statement', fn ($q) => $q->where('account_id', $entry['accountId']))
                    ->where(fn ($q) => $q->where('suggested_key', $entry['key'])
                        ->orWhere(fn ($q) => $q->whereBetween('amount', [$entry['amount'] - 0.0005, $entry['amount'] + 0.0005])
                            ->whereBetween('line_date', [$date->subDays(7)->format('Y-m-d'), $date->addDays(7)->format('Y-m-d')])))
                    ->orderByRaw('suggested_key = ? desc', [$entry['key']])->first();

                return [
                    'area' => 'Bank match',
                    'level' => 'info',
                    'title' => $entry['title'],
                    'text' => $line
                        ? 'Not reconciled yet. The statement line of '.CarbonImmutable::parse($line->line_date)->format('d/m/Y').' "'.$line->description.'" ('.number_format((float) $line->amount, 3).' OMR) looks like this transfer of '.number_format($entry['amount'], 3).' OMR - confirm the match on the statement.'
                        : 'Paid '.$date->format('d/m/Y').' ('.number_format($entry['amount'], 3).' OMR) but not yet on a bank statement - import the statement to reconcile it.',
                    'link' => ['label' => 'Bank statements', 'href' => '/banking/statements'],
                ];
            })->values()->all();
    }

    /* ---------------------------------------------------- differences & trend */

    /** Why net pay moved from last month: who came, who went, and the biggest changes. */
    private function differences(array $data): ?array
    {
        $previous = $data['previous'] ?? [];
        if (empty($previous['exists'])) {
            return null;
        }
        $lines = collect($data['lines'] ?? []);
        $known = $lines->whereNotNull('previousNet');
        $joined = $lines->whereNull('previousNet');
        $leftNet = round((float) $previous['net'] - $known->sum('previousNet'), 3);
        $changed = $known->filter(fn ($line) => abs((float) $line['netChange']) >= 0.0005);

        return [
            'previousLabel' => $previous['label'],
            'previousNet' => (float) $previous['net'],
            'net' => (float) $data['totals']['net'],
            'change' => round((float) $data['totals']['net'] - (float) $previous['net'], 3),
            'joined' => ['count' => $joined->count(), 'net' => round($joined->sum('net'), 3), 'names' => $joined->pluck('name')->values()->all()],
            'left' => ['count' => count($previous['left'] ?? []), 'net' => -$leftNet, 'names' => $previous['left'] ?? []],
            'changed' => ['count' => $changed->count(), 'net' => round($changed->sum('netChange'), 3)],
            'largest' => $changed->sortByDesc(fn ($line) => abs((float) $line['netChange']))->take(self::DRIVERS)
                ->map(fn ($line) => [
                    'employeeId' => $line['employeeId'], 'name' => $line['name'], 'change' => (float) $line['netChange'],
                    'reasons' => $line['changeReasons'] ?? [],
                ])->values()->all(),
        ];
    }

    /** Cost by month: the approved payrolls before this one, and this one as it stands. */
    private function trend(array $data, User $user): array
    {
        $months = Payroll::query()
            ->whereIn('status', [Payroll::APPROVED, Payroll::PARTIALLY_PAID, Payroll::PAID])
            ->where('month', '<', $data['month'])
            ->orderByDesc('month')->limit(self::TREND_MONTHS - 1)->get()
            ->sortBy('month')
            ->map(function (Payroll $payroll) use ($user) {
                $lines = PayrollLine::where('payroll_id', $payroll->id)->visibleTo($user)->get();

                return [
                    'month' => $payroll->month,
                    'label' => CarbonImmutable::parse($payroll->month.'-01')->format('M Y'),
                    'employees' => $lines->count(),
                    'gross' => round($lines->sum('gross'), 3),
                    'deductions' => round($lines->sum('deductions'), 3),
                    'net' => round($lines->sum('net'), 3),
                ];
            })->values();

        return $months->push([
            'month' => $data['month'],
            'label' => CarbonImmutable::parse($data['month'].'-01')->format('M Y'),
            'employees' => $data['totals']['employees'],
            'gross' => $data['totals']['gross'],
            'deductions' => $data['totals']['deductions'],
            'net' => $data['totals']['net'],
        ])->all();
    }
}
