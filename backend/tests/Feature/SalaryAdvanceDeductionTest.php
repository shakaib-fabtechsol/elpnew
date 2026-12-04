<?php

namespace Tests\Feature;

use App\Models\SalaryAdvance;
use App\Models\SalaryPayment;

/**
 * A salary advance is linked to the salary of its deduction month: that
 * salary holds it back once, and no other salary takes it again.
 */
class SalaryAdvanceDeductionTest extends ApiTestCase
{
    /** SA-2026-00013: Aisha's advance, 300 granted, to come out of October 2026. */
    private function october(): SalaryAdvance
    {
        return SalaryAdvance::where('request_no', 'SA-2026-00013')->firstOrFail();
    }

    private function prepare(int $month = 10)
    {
        return $this->as('accounts')->postJson($this->api('salaries'), ['employeeId' => 7, 'month' => $month, 'year' => 2026]);
    }

    public function test_the_salary_of_the_month_holds_the_advance_back_and_links_it(): void
    {
        $id = $this->prepare()
            ->assertCreated()
            ->assertJsonPath('data.advanceDeducted', 300)
            ->assertJsonPath('data.advances.0.requestNo', 'SA-2026-00013')
            ->assertJsonPath('data.advances.0.amount', 300)
            ->json('data.id');

        $this->assertSame($id, $this->october()->salary_payment_id);

        $payment = SalaryPayment::findOrFail($id);
        $this->assertEqualsWithDelta($payment->gross() - 300 - (float) $payment->loan_deducted - (float) $payment->administrative, $payment->net(), 0.001);

        $this->as('accounts')->getJson($this->api('salary-advances/'.$this->october()->id))
            ->assertOk()->assertJsonPath('data.salaryPaymentId', $id);
    }

    public function test_an_advance_granted_after_the_salary_was_prepared_is_taken_in_at_transfer(): void
    {
        $advance = $this->october();
        $advance->update(['deduct_month' => 'November', 'status' => 'Pending']);

        $id = $this->prepare(11)->assertCreated()->assertJsonPath('data.advanceDeducted', 0)->json('data.id');

        // Granted for November while the November salary waits.
        $advance->update(['status' => 'Approved']);
        $this->assertNull($advance->fresh()->salary_payment_id);
        $this->as('accounts')->postJson($this->api("salaries/$id/transfer"), ['paymentMethod' => 'Bank Transfer', 'paymentDate' => '2026-10-09', 'paymentReference' => 'TRX-A'])
            ->assertOk()
            ->assertJsonPath('data.status', 'Transferred')
            ->assertJsonPath('data.advanceDeducted', 300)
            ->assertJsonPath('data.advances.0.requestNo', 'SA-2026-00013');

        $this->assertSame($id, $advance->fresh()->salary_payment_id);
    }

    public function test_a_rejected_salary_gives_the_advance_back_and_it_is_never_counted_twice(): void
    {
        $first = $this->prepare()->assertCreated()->json('data.id');
        $this->as('accounts')->postJson($this->api("salaries/$first/reject"), ['reason' => 'Wrong figures.'])->assertOk();
        $this->assertNull($this->october()->salary_payment_id);

        $second = $this->prepare()->assertCreated()->assertJsonPath('data.advanceDeducted', 300)->json('data.id');
        $this->assertSame($second, $this->october()->salary_payment_id);
        $this->assertEqualsWithDelta(0.0, (float) SalaryPayment::findOrFail($first)->advance_deducted, 0.001);
    }

    public function test_an_advance_cannot_come_out_of_a_month_already_paid(): void
    {
        $id = $this->prepare(11)->assertCreated()->json('data.id');
        $this->as('accounts')->postJson($this->api("salaries/$id/transfer"), ['paymentMethod' => 'Bank Transfer', 'paymentDate' => '2026-10-09', 'paymentReference' => 'TRX-A'])->assertOk();

        $this->as('aisha')->postJson($this->api('salary-advances'), ['amount' => 100, 'deductMonth' => 'November', 'deductYear' => 2026])
            ->assertUnprocessable()->assertJsonValidationErrors('deductMonth');
        $this->as('aisha')->postJson($this->api('salary-advances'), ['amount' => 100, 'deductMonth' => 'December', 'deductYear' => 2026])
            ->assertCreated();
    }
}
