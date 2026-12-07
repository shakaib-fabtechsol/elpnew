<?php

namespace Tests\Feature;

use App\Models\BankStatement;
use App\Services\Ai\AiClient;
use App\Services\Ai\AiUnavailable;
use App\Services\Ai\NullAiClient;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;

/**
 * Bank Transactions' AI reading: where the statement and SADEED differ, why
 * each row does, and an expense or income for a line SADEED lacks. What the
 * AI answers is checked against the rows; with no AI the rules' reading stands.
 */
class BankingAiDifferencesTest extends ApiTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
    }

    /** An AI that gives the answer it is handed (or fails with the code), and counts its calls. */
    private function fakeAi(?callable $answer, int $failWith = 0): object
    {
        $ai = new class($answer, $failWith) implements AiClient
        {
            public int $calls = 0;

            public ?array $facts = null;

            public function __construct(private $answer, private int $failWith) {}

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
                $this->calls++;
                $this->facts = json_decode($prompt, true);
                if ($this->failWith) {
                    throw new AiUnavailable('down', $this->failWith);
                }

                return ($this->answer)($this->facts);
            }
        };
        $this->app->instance(AiClient::class, $ai);

        return $ai;
    }

    private function explain(int $statementId): array
    {
        return $this->as('admin')->getJson($this->api('banking/reconciliation/explain?statementId='.$statementId))->assertOk()->json('data');
    }

    private function rows(int $statementId): Collection
    {
        return collect($this->as('admin')->getJson($this->api('banking/reconciliation?statementId='.$statementId))->assertOk()->json('data.rows'));
    }

    public function test_the_ai_reads_the_differences_and_its_answer_is_checked_against_the_rows(): void
    {
        $statement = BankStatement::firstOrFail();
        $rows = $this->rows($statement->id);
        $charge = $rows->firstWhere('status', 'missing_in_sadeed');
        $mismatch = $rows->firstWhere('status', 'amount_mismatch');

        $ai = $this->fakeAi(fn ($facts) => [
            'overview' => 'The bank deducted a fee nobody entered, and one bonus was typed short by 25.000.',
            'findings' => [
                ['rowId' => $charge['id'], 'reason' => 'A monthly fee the bank took.', 'kind' => 'expense', 'category' => 'Bank Charges', 'suggestionReason' => 'A bank fee.'],
                // Not a line that can be added: no expense or income is kept.
                ['rowId' => $mismatch['id'], 'reason' => 'Check the bonus amount.', 'kind' => 'income', 'category' => null, 'suggestionReason' => 'x'],
                // A row that does not exist is dropped, and a category off the list becomes Other.
                ['rowId' => 'line:999999', 'reason' => 'Made up.', 'kind' => 'expense', 'category' => null, 'suggestionReason' => null],
            ],
        ]);

        $reading = $this->explain($statement->id);

        $this->assertSame('gemini', $reading['engine']);
        $this->assertStringContainsString('typed short by 25.000', $reading['overview']);
        $this->assertSame(['kind' => 'expense', 'category' => 'Bank Charges', 'reason' => 'A bank fee.'], $reading['rows'][$charge['id']]['suggestion']);
        $this->assertSame('Check the bonus amount.', $reading['rows'][$mismatch['id']]['reason']);
        $this->assertNull($reading['rows'][$mismatch['id']]['suggestion']);
        $this->assertArrayNotHasKey('line:999999', $reading['rows']);

        // The AI is given the server's figures and only the rows that differ.
        $this->assertMatchesRegularExpression('/^\d{1,3}(,\d{3})*\.\d{3}$/', $ai->facts['bankBalanceAtClosingDate']);
        $this->assertMatchesRegularExpression('/^\d{2} [A-Z][a-z]{2} \d{4}$/', $ai->facts['rows'][0]['date']);
        $this->assertMatchesRegularExpression('/^\d[\d,]*\.\d{3} (in|out)$/', $ai->facts['rows'][0]['bankAmount']);
        $this->assertNotContains('matched', array_column($ai->facts['rows'], 'status'));

        // Asked again with nothing changed, the kept answer is given.
        $this->explain($statement->id);
        $this->assertSame(1, $ai->calls);
    }

    public function test_after_a_line_is_added_the_ai_is_asked_again(): void
    {
        $statement = BankStatement::firstOrFail();
        $ai = $this->fakeAi(fn () => ['overview' => 'Read.', 'findings' => []]);
        $this->explain($statement->id);

        $charge = $this->rows($statement->id)->firstWhere('status', 'missing_in_sadeed');
        $this->as('admin')->postJson($this->api('banking/reconciliation/add'), ['statementId' => $statement->id, 'lineId' => $charge['lineId'], 'kind' => 'expense'])->assertOk();
        $this->explain($statement->id);

        $this->assertSame(2, $ai->calls);
    }

    public function test_without_ai_or_when_it_is_down_the_systems_own_reading_stands(): void
    {
        $statement = BankStatement::firstOrFail();

        $this->app->instance(AiClient::class, new NullAiClient);
        $off = $this->explain($statement->id);
        $this->assertSame('rules', $off['engine']);
        $this->assertStringStartsWith('Difference of', $off['overview']);
        $this->assertSame([], $off['rows']);
        $this->assertStringContainsString('AI is not switched on', $off['notes'][0]);

        $this->fakeAi(null, 429);
        $this->assertStringContainsString('usage limit', $this->explain($statement->id)['notes'][0]);

        $this->fakeAi(null, 500);
        $down = $this->explain($statement->id);
        $this->assertSame('rules', $down['engine']);
        $this->assertStringContainsString('could not be reached', $down['notes'][0]);
    }

    public function test_reading_needs_banking_access(): void
    {
        $statement = BankStatement::firstOrFail();
        $this->as('aisha')->getJson($this->api('banking/reconciliation/explain?statementId='.$statement->id))->assertForbidden();
    }
}
