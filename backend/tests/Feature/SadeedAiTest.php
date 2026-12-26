<?php

namespace Tests\Feature;

use App\Models\AiConversation;
use App\Models\AuditLog;
use App\Models\Task;
use App\Models\TimeEntry;
use Illuminate\Support\Facades\Http;

/**
 * SADEED AI (Global Header & Navigation 2.4; acceptance criteria 7 and 8)
 * and the central audit log (9.12).
 */
class SadeedAiTest extends ApiTestCase
{
    private function openai(array $answer): void
    {
        config(['services.openai.key' => 'test-openai-key', 'services.openai.model' => 'gpt-test']);
        Http::fake([
            'api.openai.com/*' => Http::response(['choices' => [['message' => ['role' => 'assistant', 'content' => json_encode($answer)], 'finish_reason' => 'stop']]]),
        ]);
    }

    public function test_without_ai_the_assistant_says_so_and_manual_create_still_works(): void
    {
        config(['services.openai.key' => null, 'services.gemini.key' => null]);
        $this->as('aisha');
        $this->postJson($this->api('ai/assistant'), ['message' => 'Summarise my day'])->assertOk()->assertJsonPath('data.available', false);
        $this->postJson($this->api('ai/smart-create'), ['text' => 'Remind me to call the client tomorrow'])->assertOk()->assertJsonPath('data.available', false);

        // Manual Create: the ordinary endpoints, untouched by AI.
        $this->postJson($this->api('tasks'), ['title' => 'Call the client', 'due_on' => now()->addDay()->toDateString()])->assertCreated();
        $this->postJson($this->api('timers'), ['file_no' => 'M4587'])->assertCreated();
    }

    public function test_a_conversation_from_the_header_is_tied_to_no_file_unless_one_is_named(): void
    {
        $this->openai(['answer' => 'Check the limitation period under the Civil Procedure Law.', 'fileNo' => 'M4587']);
        $this->as('aisha');
        $first = $this->postJson($this->api('ai/assistant'), ['message' => 'What should I check before filing an appeal?'])
            ->assertOk()->assertJsonPath('data.available', true)->json('data.conversation');
        // The model offered a file the person never named: not linked.
        $this->assertNull($first['fileNo']);

        $named = $this->postJson($this->api('ai/assistant'), ['message' => 'Summarise file M4587'])->assertOk()->json('data.conversation');
        $this->assertSame('M4587', $named['fileNo']);

        // Continuing one keeps it in the History, which is the person's own.
        $this->postJson($this->api('ai/assistant'), ['message' => 'And the deadline?', 'conversation_id' => $first['id']])->assertOk();
        $this->assertCount(4, AiConversation::find($first['id'])->messages);
        $this->assertCount(2, $this->getJson($this->api('ai/conversations'))->json('data'));

        $this->app['auth']->forgetGuards();
        $this->as('ahmed');
        $this->getJson($this->api('ai/conversations/'.$first['id']))->assertNotFound();
        $this->postJson($this->api('ai/assistant'), ['message' => 'x', 'conversation_id' => $first['id']])->assertNotFound();
    }

    public function test_smart_create_only_drafts_and_drops_what_it_could_not_read(): void
    {
        $this->openai([
            'kind' => 'task', 'title' => 'Call the expert', 'details' => null, 'fileNo' => 'M4587', 'date' => 'tomorrow', 'startTime' => null, 'endTime' => null,
            'priority' => 'high', 'appointmentKind' => null, 'location' => null, 'minutes' => null, 'billable' => true, 'recipientName' => null, 'missing' => ['date'],
        ]);
        $this->as('aisha');
        $draft = $this->postJson($this->api('ai/smart-create'), ['text' => 'Call the expert on M4587, high priority'])->assertOk()->json('data.draft');
        $this->assertSame('task', $draft['kind']);
        $this->assertNull($draft['date']);
        // Nothing was saved: a draft waits for review.
        $this->assertSame(0, Task::count());
    }

    public function test_time_entry_amendments_are_in_the_audit_log(): void
    {
        $this->as('aisha');
        $id = $this->postJson($this->api('timers'), ['file_no' => 'M4587'])->json('data.currentId');
        $this->travel(20)->minutes();
        $this->postJson($this->api('timers/'.$id.'/save'), ['description' => 'Research', 'billable' => true])->assertOk();
        $this->patchJson($this->api('time-entries/'.$id), ['billable' => false, 'reason' => 'Internal work'])->assertOk();

        $log = AuditLog::where('action', 'time_entry.amended')->sole();
        $this->assertSame('TimeEntry', $log->subject_type);
        $this->assertSame(TimeEntry::find($id)->id, $log->subject_id);
        $this->assertTrue($log->detail['before']['billable']);
        $this->assertFalse($log->detail['after']['billable']);
    }

    public function test_a_record_saved_from_an_ai_draft_is_logged_as_an_ai_operation(): void
    {
        $this->as('aisha');
        $this->postJson($this->api('tasks'), ['title' => 'Call the expert', 'via_ai' => true])->assertCreated();
        $this->postJson($this->api('tasks'), ['title' => 'Typed by hand'])->assertCreated();
        $this->assertSame(1, AuditLog::where('action', 'ai.created')->count());
        $this->assertSame('Task', AuditLog::where('action', 'ai.created')->value('subject_type'));
    }
}
