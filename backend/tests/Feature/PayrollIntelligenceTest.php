<?php

namespace Tests\Feature;

use App\Models\BankStatementLine;
use App\Models\Employee;
use App\Models\FirmBankAccount;
use App\Models\SalaryPayment;
use App\Services\Ai\AiClient;
use App\Services\Ai\NullAiClient;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/**
 * Payroll Intelligence (Part V 19.16): the engine's findings, each linked to
 * its record; why the month differs from the last; the cost trend; and the
 * AI's reading of them, which may cite only findings that exist.
 */
class PayrollIntelligenceTest extends ApiTestCase
{
    private function read(string $month = '2026-10', string $who = 'admin'): array
    {
        return $this->as($who)->getJson($this->api('payroll/intelligence?month='.$month))->assertOk()->json('data');
    }

    private function areas(array $reading, string $area): array
    {
        return collect($reading['findings'])->where('area', $area)->values()->all();
    }

    public function test_findings_cover_social_protection_compliance_and_duplicate_payments(): void
    {
        $omani = Employee::query()->where('nationality', 'Omani')->where('status', 'Active')->firstOrFail();
        $omani->update(['social_protection' => false]);
        $expat = Employee::query()->where('status', 'Active')->whereKeyNot($omani->id)->firstOrFail();
        $expat->update(['nationality' => 'Indian', 'social_protection' => true, 'visa_expiry' => '2026-09-01']);
        foreach (['SAL-T-1', 'SAL-T-2'] as $no) {
            (new SalaryPayment)->forceFill(['request_no' => $no, 'salary_no' => $no, 'employee_id' => $omani->id, 'year' => 2026, 'month' => 10, 'basic' => 500, 'status' => SalaryPayment::PENDING])->save();
        }

        $reading = $this->read();

        $social = collect($this->areas($reading, 'Social protection'));
        $this->assertNotNull($social->firstWhere('title', $omani->name));
        $this->assertNotNull($social->firstWhere('title', $expat->name));
        $this->assertSame('/employees/'.$omani->id, $social->firstWhere('title', $omani->name)['link']['href']);

        $visa = collect($this->areas($reading, 'Compliance'))->firstWhere('title', $expat->name);
        $this->assertStringContainsString('Visa expired on 01/09/2026', $visa['text']);

        $duplicate = collect($this->areas($reading, 'Duplicate payment'))->where('level', 'error')->firstWhere('title', $omani->name);
        $this->assertStringContainsString('SAL-T-1, SAL-T-2', $duplicate['text']);

        // Every finding has its own id.
        $ids = collect($reading['findings'])->pluck('id');
        $this->assertSame($ids->unique()->count(), $ids->count());

        // A lawyer has no payroll, so no intelligence on it.
        $this->as('aisha')->getJson($this->api('payroll/intelligence?month=2026-10'))->assertForbidden();
    }

    public function test_the_month_is_explained_against_the_last_and_its_cost_trended(): void
    {
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk();
        $raised = Employee::find(2);
        $raised->update(['housing' => (float) $raised->housing + 50]);

        $reading = $this->read('2026-11');
        $d = $reading['differences'];
        $this->assertSame('October 2026', $d['previousLabel']);
        // The parts add up to the whole move.
        $this->assertEqualsWithDelta($d['change'], $d['joined']['net'] + $d['left']['net'] + $d['changed']['net'], 0.002);
        $this->assertEqualsWithDelta($d['net'] - $d['previousNet'], $d['change'], 0.0005);
        $this->assertContains(2, collect($d['largest'])->pluck('employeeId')->all());

        $this->assertSame(['2026-10', '2026-11'], collect($reading['trend'])->pluck('month')->all());
        // A month with nothing before it has nothing to explain.
        $this->assertNull($this->read('2026-10')['differences']);
    }

    public function test_an_unreconciled_payroll_transfer_is_matched_to_the_statement_line_that_looks_like_it(): void
    {
        Storage::fake('local');
        $this->as('accounts')->postJson($this->api('payroll/calculate'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/submit'), ['month' => '2026-10'])->assertOk();
        $this->as('admin')->postJson($this->api('payroll/approve'), ['month' => '2026-10'])->assertOk();
        $account = FirmBankAccount::create(['bank_name' => 'Bank Dhofar', 'account_name' => 'The Firm Payroll', 'account_number' => '0200555444321']);
        $paid = $this->as('accounts')->postJson($this->api('payroll/pay'), [
            'month' => '2026-10', 'paidOn' => '2026-10-07', 'bankAccountId' => $account->id, 'reference' => 'TRF-001',
        ])->assertOk()->json('data');

        // Not on a statement yet.
        $match = $this->areas($this->read(), 'Bank match')[0];
        $this->assertStringContainsString('not yet on a bank statement', $match['text']);

        // The bank shows the same debit two days later, without the reference.
        $total = number_format(collect($paid['lines'])->sum('net'), 3, '.', '');
        $csv = "Statement Period: 01/10/2026 to 09/10/2026\nOpening Balance,,,,,50000.000\n"
            ."Date,Description,Reference,Debit,Credit,Balance\n"
            ."09/10/2026,Bulk transfer,,{$total},,1.000\n";
        $this->as('accounts')->post($this->api('banking/statements'), [
            'accountId' => $account->id,
            'file' => UploadedFile::fake()->createWithContent('Oct.csv', $csv),
        ], ['Accept' => 'application/json'])->assertCreated();
        // Left for someone to confirm: a suggestion, not a match.
        $line = BankStatementLine::firstOrFail();
        $line->update(['match_status' => BankStatementLine::POSSIBLE_MATCH, 'suggested_key' => $line->matched_key ?? $line->suggested_key, 'matched_key' => null]);

        $match = $this->areas($this->read(), 'Bank match')[0];
        $this->assertStringContainsString('"Bulk transfer"', $match['text']);
        $this->assertSame('/banking/statements', $match['link']['href']);
    }

    public function test_the_ai_explains_cites_only_real_findings_and_answers_management_only(): void
    {
        Employee::query()->where('nationality', 'Omani')->firstOrFail()->update(['social_protection' => false]);
        $ai = new class implements AiClient
        {
            public ?array $facts = null;

            public function available(): bool
            {
                return true;
            }

            public function engine(): string
            {
                return 'gemini';
            }

            public function json(string $instructions, string $prompt, array $schema, ?UploadedFile $file = null): array
            {
                $this->facts = json_decode($prompt, true);

                return [
                    'summary' => 'One coverage gap to fix.',
                    'points' => [['text' => 'Coverage gap', 'refs' => ['F1', 'F999']]],
                    'answer' => $this->facts['question'] ? 'See [F1].' : null,
                ];
            }
        };
        $this->app->instance(AiClient::class, $ai);

        $answer = $this->as('admin')->postJson($this->api('payroll/intelligence/explain'), ['month' => '2026-10', 'question' => 'Who is missing social protection?'])
            ->assertOk()->json('data');
        $this->assertTrue($answer['available']);
        $this->assertSame(['F1'], $answer['points'][0]['refs']);
        $this->assertSame('See [F1].', $answer['answer']);
        // The AI is handed the engine's findings, not asked to find them.
        $this->assertNotEmpty($ai->facts['payroll']['findings']);

        // Accounting may read the explanation but not put questions.
        $this->as('accounts')->postJson($this->api('payroll/intelligence/explain'), ['month' => '2026-10'])->assertOk();
        $this->as('accounts')->postJson($this->api('payroll/intelligence/explain'), ['month' => '2026-10', 'question' => 'Why?'])->assertForbidden();

        // With no AI the engine's findings stand alone.
        $this->app->instance(AiClient::class, new NullAiClient);
        $this->as('admin')->postJson($this->api('payroll/intelligence/explain'), ['month' => '2026-10'])
            ->assertOk()->assertJsonPath('data.available', false);
    }
}
