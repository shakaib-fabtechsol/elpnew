<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\Notice;
use App\Models\User;
use Illuminate\Support\Facades\Artisan;

/** Part II 6: clients' missing and expired contracts and powers of attorney, on the list and in the bell. */
class ClientPaperStateTest extends ApiTestCase
{
    private function client(array $columns = [], array $contracts = []): Client
    {
        static $n = 0;
        $n++;
        $client = Client::create([
            'client_no' => 'CL-90'.str_pad((string) $n, 2, '0', STR_PAD_LEFT),
            'type' => 'Company', 'name_en' => 'Client '.$n, 'status' => 'Active',
            'contract_type' => 'Standing Agreement',
            'poa_status' => 'Available', 'poa_no' => 'POA-'.$n, 'poa_expiry' => now()->addYear()->format('Y-m-d'),
            ...$columns,
        ]);
        foreach ($contracts as $contract) {
            $client->contracts()->create(['name' => 'Agreement', ...$contract]);
        }

        return $client;
    }

    public function test_the_list_says_where_each_contract_and_power_of_attorney_stands(): void
    {
        $valid = $this->client([], [['expiry_date' => now()->addYear()->format('Y-m-d')]]);
        $open = $this->client([], [['expiry_date' => null]]);
        $soon = $this->client(['poa_expiry' => now()->addDays(10)->format('Y-m-d')], [['expiry_date' => now()->addDays(10)->format('Y-m-d')]]);
        $expired = $this->client(['poa_expiry' => now()->subDay()->format('Y-m-d')], [['expiry_date' => now()->subDay()->format('Y-m-d')]]);
        $missing = $this->client(['contract_type' => 'No Contract Currently', 'poa_status' => 'Not Available', 'poa_no' => null, 'poa_expiry' => null]);
        $closed = $this->client([], [['expiry_date' => null, 'case_closed_at' => now()->subMonth()->format('Y-m-d')]]);

        $rows = collect($this->as('admin')->getJson($this->api('clients'))->assertOk()->json('data'))->keyBy('id');
        $state = fn (Client $client, string $paper) => $rows[$client->id][$paper]['state'];

        $this->assertSame('Valid', $state($valid, 'contractState'));
        $this->assertSame('Valid', $state($open, 'contractState'));
        $this->assertSame('Expiring Soon', $state($soon, 'contractState'));
        $this->assertSame('Expired', $state($expired, 'contractState'));
        $this->assertSame('Missing', $state($missing, 'contractState'));
        $this->assertSame('Expired', $state($closed, 'contractState'));

        $this->assertSame('Valid', $state($valid, 'poaState'));
        $this->assertSame('Expiring Soon', $state($soon, 'poaState'));
        $this->assertSame('Expired', $state($expired, 'poaState'));
        $this->assertSame('Missing', $state($missing, 'poaState'));
    }

    public function test_the_responsible_users_are_told_once_about_missing_and_expired_papers(): void
    {
        $this->client([], [['expiry_date' => now()->addYear()->format('Y-m-d')]]);
        $expired = $this->client(['poa_expiry' => now()->subDay()->format('Y-m-d')], [['expiry_date' => now()->subDay()->format('Y-m-d')]]);
        $missing = $this->client(['contract_type' => 'No Contract Currently', 'poa_status' => 'Not Available', 'poa_no' => null]);
        // An inactive client is nobody's worry.
        $this->client(['status' => 'Inactive', 'contract_type' => 'No Contract Currently']);

        Artisan::call('clients:check-papers');

        $admin = User::where('email', 'admin@sadeed.om')->firstOrFail();
        $mine = Notice::where('user_id', $admin->id)->get();
        $this->assertEqualsCanonicalizing(
            ['client-contract-expired', 'client-poa-expired', 'client-contract-missing', 'client-poa-missing'],
            $mine->pluck('kind')->all(),
        );
        $this->assertSame('/clients/'.$expired->id, $mine->firstWhere('kind', 'client-poa-expired')->href);
        $this->assertSame('/clients/'.$missing->id, $mine->firstWhere('kind', 'client-contract-missing')->href);

        // Somebody who does not manage clients hears nothing.
        $this->assertSame(0, Notice::where('user_id', User::where('email', 'aisha@sadeed.om')->value('id'))->count());

        // Run again: nothing new.
        $before = Notice::count();
        Artisan::call('clients:check-papers');
        $this->assertSame($before, Notice::count());

        // Renewed and lapsed again on a new date: told again.
        $expired->update(['poa_expiry' => now()->subDays(2)->format('Y-m-d')]);
        Artisan::call('clients:check-papers');
        $this->assertSame(2, Notice::where('user_id', $admin->id)->where('kind', 'client-poa-expired')->count());
    }
}
