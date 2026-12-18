<?php

namespace Tests\Feature;

/** Part I 3.2, 5.2, 6.2: table and sidebar preferences and Save Draft, kept per person on the server. */
class PreferenceAndDraftTest extends ApiTestCase
{
    public function test_a_preference_is_kept_per_person_and_arrives_with_the_profile(): void
    {
        $layout = ['hidden' => ['branch' => true], 'order' => ['name', 'empNo'], 'rows' => 50];

        $this->as('admin')->putJson($this->api('preferences'), ['key' => 'table:/employees#employees', 'value' => $layout])->assertOk();

        $this->as('admin')->getJson($this->api('auth/me'))
            ->assertJsonPath('data.preferences', ['table:/employees#employees' => $layout]);
        // Somebody else's are their own.
        $this->as('aisha')->getJson($this->api('preferences'))->assertExactJson(['data' => []]);
    }

    public function test_a_null_value_forgets_the_preference(): void
    {
        $this->as('admin')->putJson($this->api('preferences'), ['key' => 'sidebar:collapsed', 'value' => true])->assertOk();
        $this->as('admin')->putJson($this->api('preferences'), ['key' => 'sidebar:collapsed', 'value' => null])->assertOk();

        $this->as('admin')->getJson($this->api('preferences'))->assertExactJson(['data' => []]);
    }

    public function test_a_draft_is_saved_read_and_discarded_by_its_author_only(): void
    {
        $this->as('aisha')->putJson($this->api('drafts'), [
            'key' => 'request:advance', 'label' => 'Salary Advance', 'payload' => ['amount' => 300, 'reason' => 'School fees', 'note' => '', 'name' => ' Aisha '],
        ])->assertOk()->assertJsonPath('data.payload.amount', 300);

        // Blank and spaced text come back exactly as typed, not as null or trimmed.
        $this->as('aisha')->getJson($this->api('drafts/one?key=request:advance'))
            ->assertJsonPath('data.payload.note', '')
            ->assertJsonPath('data.payload.name', ' Aisha ');

        $this->as('aisha')->getJson($this->api('drafts/one?key=request:advance'))->assertJsonPath('data.label', 'Salary Advance');
        $this->as('admin')->getJson($this->api('drafts/one?key=request:advance'))->assertJsonPath('data', null);
        $this->as('aisha')->getJson($this->api('drafts'))->assertJsonCount(1, 'data');

        $this->as('aisha')->deleteJson($this->api('drafts?key=request:advance'))->assertOk();
        $this->as('aisha')->getJson($this->api('drafts/one?key=request:advance'))->assertJsonPath('data', null);
    }
}
