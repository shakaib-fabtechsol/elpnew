<?php

namespace Tests\Feature;

use App\Models\FirmBankAccount;
use App\Models\Notice;
use App\Models\User;
use App\Services\Duplicates\NameMatch;

/**
 * Part II 7: possible duplicates on Add Client, Add Employee and Add Business
 * Partner, and conflict of interest checks reviewed by an authorised lawyer.
 */
class DuplicateCheckTest extends ApiTestCase
{
    private function company(array $overrides = []): array
    {
        $bank = FirmBankAccount::firstOrCreate(['account_number' => '0301-123456-001'], ['bank_name' => 'Bank Muscat', 'account_name' => 'Y & S Associates', 'iban' => 'OM810270301123456001', 'swift' => 'BMUSOMRX']);

        return [
            'type' => 'Company', 'nameAr' => 'شركة النور للمقاولات', 'nameEn' => 'Al Noor Contracting LLC',
            'referenceNo' => '1010847265', 'languages' => ['Arabic'], 'emails' => ['client@alnoor.com'], 'phones' => ['+968 9123 4567'],
            'vatRegistered' => true, 'vatNo' => 'OM1100123456', 'vatExpiry' => now()->addYear()->format('Y-m-d'),
            'tin' => '201875421', 'tinExpiry' => now()->addYear()->format('Y-m-d'),
            'firmBankAccountId' => $bank->id, 'bankName' => 'Bank Dhofar', 'accountNo' => '0123456', 'iban' => 'OM0123', 'accountWithIban' => 'OM0123-0123456', 'swift' => 'BDOFOMRU',
            'contractType' => 'No Contract Currently', 'poaStatus' => 'Not Available',
            'conflictCheck' => ['result' => 'none'],
            ...$overrides,
        ];
    }

    public function test_names_are_compared_without_case_punctuation_legal_forms_or_arabic_variants(): void
    {
        $this->assertSame(NameMatch::normalise('AL-NOOR  Contracting L.L.C.'), NameMatch::normalise('Al Noor Contracting'));
        $this->assertSame(NameMatch::normalise('El Noor Contracting SAOG'), NameMatch::normalise('al noor contracting'));
        $this->assertSame(NameMatch::normalise('شركة النور للمقاولات ش.م.م'), NameMatch::normalise('النور للمقاولات'));
        $this->assertSame(NameMatch::normalise('أَحْمَد البلوشـي'), NameMatch::normalise('احمد البلوشي'));
        $this->assertSame(NameMatch::normalise('فاطمة'), NameMatch::normalise('فاطمه'));
        $this->assertSame(NameMatch::normalise('مصطفى'), NameMatch::normalise('مصطفي'));
        $this->assertSame('similar', NameMatch::compare(NameMatch::normalise('Ahmed Al Balushi'), NameMatch::normalise('Ahmad Al Balushi')));
        $this->assertSame('similar', NameMatch::compare(NameMatch::normalise('Balushi Ahmed'), NameMatch::normalise('Ahmed Balushi')));
        $this->assertNull(NameMatch::compare(NameMatch::normalise('Omantel'), NameMatch::normalise('Ooredoo')));
    }

    public function test_an_employee_is_matched_by_civil_id_and_by_a_near_name_in_either_language(): void
    {
        $this->as('admin')->postJson($this->api('employees/duplicate-check'), ['civilId' => (string) (10000000 + 3 * 7919)])
            ->assertOk()
            ->assertJsonPath('data.matches.0.id', 3)
            ->assertJsonPath('data.matches.0.reasons', ['Civil ID'])
            ->assertJsonPath('data.matches.0.blocking', true)
            ->assertJsonPath('data.matches.0.url', '/employees/3');

        $this->as('admin')->postJson($this->api('employees/duplicate-check'), ['name' => 'Ahmad Al-Balushi'])
            ->assertJsonPath('data.matches.0.id', 3)
            ->assertJsonPath('data.matches.0.strength', 'similar')
            ->assertJsonPath('data.matches.0.blocking', false);
        $this->as('admin')->postJson($this->api('employees/duplicate-check'), ['nameAr' => 'احمد البلوشى'])
            ->assertJsonPath('data.matches.0.id', 3)
            ->assertJsonPath('data.matches.0.reasons', ['Same name']);

        // The record itself, when it is being edited, is not its own duplicate.
        $this->as('admin')->postJson($this->api('employees/duplicate-check'), ['name' => 'Ahmed Al Balushi', 'except' => 3])
            ->assertJsonCount(0, 'data.matches');
    }

    public function test_a_business_partner_is_matched_by_vat_number_and_name(): void
    {
        $this->as('admin')->postJson($this->api('suppliers/duplicate-check'), ['vatNumber' => 'om 1102233'])
            ->assertJsonPath('data.matches.0.name', 'Al Maha Properties')
            ->assertJsonPath('data.matches.0.blocking', true);
        $this->as('admin')->postJson($this->api('suppliers/duplicate-check'), ['name' => 'Muscat Stationery'])
            ->assertJsonPath('data.matches.0.name', 'Muscat Stationery Est.')
            ->assertJsonPath('data.matches.0.blocking', false);
        $this->as('admin')->postJson($this->api('suppliers/duplicate-check'), ['name' => 'Something Quite Different'])
            ->assertJsonCount(0, 'data.matches');
    }

    public function test_a_possible_conflict_is_saved_only_once_seen_and_then_awaits_an_authorised_lawyer(): void
    {
        $first = $this->as('admin')->postJson($this->api('clients'), $this->company())->assertCreated()->json('data.id');
        // Nothing to review for a client with no match.
        $this->as('admin')->getJson($this->api('clients/'.$first.'/conflict-checks'))->assertJsonCount(0, 'data');

        // The same company under another spelling and the same VAT number.
        $again = $this->company(['nameEn' => 'AL-NOOR CONTRACTING', 'nameAr' => 'النور للمقاولات', 'referenceNo' => '999']);
        $this->as('admin')->postJson($this->api('clients/conflict-check'), ['nameEn' => 'Al Noor Contracting', 'vatNo' => 'OM1100123456'])
            ->assertJsonPath('data.result', 'previous')
            ->assertJsonPath('data.matches.0.id', $first);
        $this->as('admin')->postJson($this->api('clients'), $again)
            ->assertStatus(422)
            ->assertJsonValidationErrors(['conflictCheck'])
            ->assertJsonPath('matches.0.id', $first);

        $second = $this->as('admin')->postJson($this->api('clients'), [...$again, 'conflictCheck' => ['result' => 'previous', 'acknowledged' => true]])
            ->assertCreated()->json('data.id');
        $check = $this->as('admin')->getJson($this->api('clients/'.$second.'/conflict-checks'))
            ->assertJsonPath('data.0.status', 'pending')
            ->assertJsonPath('data.0.matches.0.id', $first)
            ->assertJsonPath('meta.canReview', true)
            ->json('data.0.id');

        // A lawyer without the Clients approve permission may not decide it.
        $this->as('aisha')->getJson($this->api('clients/'.$second.'/conflict-checks'))->assertJsonPath('meta.canReview', false);
        $this->as('aisha')->postJson($this->api('clients/'.$second.'/conflict-checks/'.$check.'/review'), ['decision' => 'cleared'])->assertForbidden();

        // Flagging asks for a note; clearing records who and when.
        $this->as('admin')->postJson($this->api('clients/'.$second.'/conflict-checks/'.$check.'/review'), ['decision' => 'flagged'])
            ->assertStatus(422)->assertJsonValidationErrors(['note']);
        $this->as('admin')->postJson($this->api('clients/'.$second.'/conflict-checks/'.$check.'/review'), ['decision' => 'cleared', 'note' => 'Same group, no adverse interest.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'cleared')
            ->assertJsonPath('data.reviewedBy', 'Mohammed Al Yahyaei');
    }

    public function test_a_possible_conflict_waits_with_the_reviewers_and_the_list_shows_its_decision(): void
    {
        $first = $this->as('admin')->postJson($this->api('clients'), $this->company())->assertCreated()->json('data.id');
        $again = $this->company(['nameEn' => 'AL-NOOR CONTRACTING', 'nameAr' => 'النور للمقاولات', 'referenceNo' => '999']);
        $second = $this->as('admin')->postJson($this->api('clients'), [...$again, 'conflictCheck' => ['result' => 'previous', 'acknowledged' => true]])
            ->assertCreated()->json('data.id');

        // Part II 12: whoever may decide is told; whoever may not is not.
        $admin = User::where('email', 'admin@sadeed.om')->firstOrFail();
        $this->assertTrue(Notice::where(['user_id' => $admin->id, 'kind' => 'client-conflict-review', 'href' => '/clients/'.$second])->exists());
        $aisha = User::whereHas('employee', fn ($q) => $q->where('name', 'like', 'Aisha%'))->firstOrFail();
        $this->assertFalse(Notice::where(['user_id' => $aisha->id, 'kind' => 'client-conflict-review'])->exists());
        $this->assertFalse(Notice::where('kind', 'client-conflict-review')->where('href', '/clients/'.$first)->exists());

        $row = fn () => collect($this->as('admin')->getJson($this->api('clients'))->json('data'))->firstWhere('id', $second);
        $this->assertSame('review', $row()['conflictCheck']['result']);

        // An edit does not wipe the review it is waiting on.
        $this->as('admin')->patchJson($this->api('clients/'.$second), ['conflictCheck' => ['result' => 'skipped']])->assertOk();
        $this->assertSame('review', $row()['conflictCheck']['result']);

        $check = $this->as('admin')->getJson($this->api('clients/'.$second.'/conflict-checks'))->json('data.0.id');
        $this->as('admin')->postJson($this->api('clients/'.$second.'/conflict-checks/'.$check.'/review'), ['decision' => 'flagged', 'note' => 'Acts against our client in case 12.'])->assertOk();
        $this->assertSame('flagged', $row()['conflictCheck']['result']);
    }

    public function test_a_party_named_on_another_clients_contract_is_a_possible_conflict(): void
    {
        $id = $this->as('admin')->postJson($this->api('clients'), $this->company())->json('data.id');
        $this->as('admin')->postJson($this->api('clients/'.$id.'/contracts'), ['kind' => 'Case-Specific', 'name' => 'Matter', 'fileNo' => 'F-12', 'party' => 'Gulf Star Trading LLC'])
            ->assertCreated();

        $this->as('admin')->postJson($this->api('clients/conflict-check'), ['nameEn' => 'Gulf Star'])
            ->assertJsonPath('data.result', 'previous')
            ->assertJsonPath('data.matches.0.kind', 'party')
            ->assertJsonPath('data.matches.0.id', $id);
    }
}
