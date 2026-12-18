<?php

namespace Tests\Feature;

use App\Models\Client;
use App\Models\ClientDocument;
use App\Models\FirmProfile;
use App\Models\Supplier;
use App\Models\SupplierDocument;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

/** Part II 9: replaced papers kept as earlier versions, and the firm's own expiry reminder window. */
class DocumentVersionTest extends ApiTestCase
{
    private function file(string $name): UploadedFile
    {
        return UploadedFile::fake()->create($name, 40, 'application/pdf');
    }

    private function client(): Client
    {
        return Client::create(['client_no' => 'CL-9901', 'type' => 'Company', 'name_en' => 'Versioned LLC', 'status' => 'Active']);
    }

    public function test_replacing_a_client_paper_keeps_the_old_copy_as_a_version(): void
    {
        Storage::fake('local');
        $client = $this->client();
        $post = fn (array $body) => $this->as('admin')->post($this->api("clients/{$client->id}/documents"), $body, ['Accept' => 'application/json']);

        $old = $post(['type' => 'Other', 'file' => $this->file('lease-2025.pdf')])->assertCreated()->json('data.id');
        $new = $post(['type' => 'Other', 'file' => $this->file('lease-2026.pdf'), 'replaces' => $old])
            ->assertCreated()
            ->assertJsonPath('data.replacedById', null)
            ->assertJsonPath('data.uploadedByName', User::where('email', 'admin@sadeed.om')->value('name'))
            ->json('data.id');

        $this->assertSame($new, ClientDocument::find($old)->replaced_by_id);
        // Still on file, still downloadable.
        $this->as('admin')->get($this->api("clients/{$client->id}/documents/$old/download"))->assertOk();

        $papers = collect($this->as('admin')->getJson($this->api("clients/{$client->id}"))->json('data.documents'))->keyBy('id');
        $this->assertSame($new, $papers[$old]['replacedById']);

        // A replaced copy cannot be replaced again, nor by another type.
        $post(['type' => 'Other', 'file' => $this->file('x.pdf'), 'replaces' => $old])->assertUnprocessable()->assertJsonValidationErrors('replaces');
        $post(['type' => 'Contract', 'file' => $this->file('x.pdf'), 'replaces' => $new])->assertUnprocessable()->assertJsonValidationErrors('replaces');

        // Deleting the current copy brings the one before back.
        $this->as('admin')->deleteJson($this->api("clients/{$client->id}/documents/$new"))->assertNoContent();
        $this->assertNull(ClientDocument::find($old)->replaced_by_id);
    }

    public function test_only_current_copies_count_towards_the_documents_status(): void
    {
        Storage::fake('local');
        $client = $this->client();
        $old = $client->documents()->create(['type' => 'VAT Certificate', 'file_name' => 'a.pdf', 'file_path' => 'a.pdf', 'expiry' => now()->subMonth(), 'uploaded_at' => now()->subYear()]);
        $new = $client->documents()->create(['type' => 'VAT Certificate', 'file_name' => 'b.pdf', 'file_path' => 'b.pdf', 'expiry' => now()->addYear(), 'uploaded_at' => now()->subYears(2)]);
        $old->replaceWith($new);

        $this->assertSame(0, $client->fresh()->documentState()['expired']);
    }

    public function test_a_partner_paper_is_replaced_on_its_own_file_only(): void
    {
        Storage::fake('local');
        [$one, $two] = Supplier::query()->orderBy('id')->take(2)->get()->all();
        $type = Supplier::DOCUMENT_TYPES[$one->partner_type][0];
        $old = $this->as('admin')->post($this->api("suppliers/{$one->id}/documents"), ['type' => $type, 'file' => $this->file('cr.pdf')], ['Accept' => 'application/json'])
            ->assertCreated()->json('data.id');

        $this->as('admin')->post($this->api("suppliers/{$two->id}/documents"), ['type' => Supplier::DOCUMENT_TYPES[$two->partner_type][0], 'file' => $this->file('cr.pdf'), 'replaces' => $old], ['Accept' => 'application/json'])
            ->assertUnprocessable()->assertJsonValidationErrors('replaces');

        $new = $this->as('admin')->post($this->api("suppliers/{$one->id}/documents"), ['type' => $type, 'file' => $this->file('cr-renewed.pdf'), 'replaces' => $old], ['Accept' => 'application/json'])
            ->assertCreated()->json('data.id');
        $this->assertSame($new, SupplierDocument::find($old)->replaced_by_id);
        $listed = collect($this->as('admin')->getJson($this->api('suppliers'))->json('data'))->firstWhere('id', $one->id);
        $this->assertSame($new, collect($listed['documents'])->firstWhere('id', $old)['replacedById']);
    }

    public function test_the_firm_sets_how_early_papers_are_brought_up(): void
    {
        $this->as('admin')->getJson($this->api('firm'))->assertJsonPath('data.expiryReminderDays', FirmProfile::DEFAULT_EXPIRY_REMINDER_DAYS);

        $this->as('aisha')->putJson($this->api('firm/settings'), ['expiryReminderDays' => 60])->assertForbidden();
        $this->as('admin')->putJson($this->api('firm/settings'), ['expiryReminderDays' => 0])->assertUnprocessable();
        $this->as('admin')->putJson($this->api('firm/settings'), ['expiryReminderDays' => 60])->assertOk()->assertJsonPath('data.expiryReminderDays', 60);

        // A paper 45 days from expiry is now Expiring Soon; it was not at 30.
        $client = $this->client();
        $client->documents()->create(['type' => 'VAT Certificate', 'file_name' => 'v.pdf', 'file_path' => 'v.pdf', 'expiry' => now()->addDays(45), 'uploaded_at' => now()]);
        $this->assertSame(1, $client->fresh()->documentState()['expiring']);
    }
}
