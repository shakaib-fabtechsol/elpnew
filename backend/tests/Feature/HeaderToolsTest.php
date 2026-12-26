<?php

namespace Tests\Feature;

use App\Models\Employee;
use App\Models\Message;
use App\Models\Notice;
use App\Models\Task;
use App\Models\User;

/**
 * The Global Header's Tasks, Calendar and Inbox tools, and the bell's
 * de-duplication (Global Header & Navigation 2.5-2.8, 9.13; acceptance
 * criteria 9, 10 and 11).
 */
class HeaderToolsTest extends ApiTestCase
{
    private function id(string $who): int
    {
        return User::where('email', $who.'@sadeed.om')->value('id');
    }

    public function test_the_tasks_popup_groups_one_central_list(): void
    {
        $this->as('aisha');
        $today = now()->toDateString();
        $this->postJson($this->api('tasks'), ['title' => 'File the defence', 'due_on' => $today])->assertCreated();
        $this->postJson($this->api('tasks'), ['title' => 'Call the expert', 'due_on' => now()->subDays(2)->toDateString(), 'kind' => 'follow_up'])->assertCreated();
        $this->postJson($this->api('tasks'), ['title' => 'Prepare the bundle', 'due_on' => now()->addDays(3)->toDateString()])->assertCreated();

        $summary = $this->getJson($this->api('tasks/summary'))->assertOk()->json('data');
        $this->assertSame(['File the defence'], array_column($summary['today'], 'title'));
        $this->assertSame(['Call the expert'], array_column($summary['overdue'], 'title'));
        $this->assertTrue($summary['overdue'][0]['overdue']);
        $this->assertSame(['Prepare the bundle'], array_column($summary['upcoming'], 'title'));

        // Completed from anywhere (Today, the popup, the page): the one record changes.
        $task = Task::where('title', 'File the defence')->first();
        $this->patchJson($this->api('tasks/'.$task->id), ['status' => 'completed'])->assertOk()->assertJsonPath('data.status', 'completed');
        $this->assertSame([], $this->getJson($this->api('tasks/summary'))->json('data.today'));
        $this->assertSame('completed', collect($this->getJson($this->api('tasks'))->json('data.tasks'))->firstWhere('id', $task->id)['status']);
    }

    public function test_assigning_to_someone_else_needs_the_permission_and_tells_them(): void
    {
        $this->as('ahmed');
        $this->postJson($this->api('tasks'), ['title' => 'Review the draft', 'assignee_id' => $this->id('aisha')])->assertForbidden();

        $this->app['auth']->forgetGuards();
        $this->as('admin');
        $task = $this->postJson($this->api('tasks'), ['title' => 'Review the draft', 'assignee_id' => $this->id('aisha')])->assertCreated()->json('data');
        $notice = Notice::where('user_id', $this->id('aisha'))->where('kind', 'task-assigned')->sole();

        // Reading the notice is not completing the task (criterion 10).
        $this->app['auth']->forgetGuards();
        $this->as('aisha');
        $this->postJson($this->api('notices/read'))->assertOk();
        $this->assertNotNull($notice->refresh()->read_at);
        $this->assertSame('open', Task::find($task['id'])->status);

        // Nobody else sees it.
        $this->app['auth']->forgetGuards();
        $this->as('ahmed');
        $this->assertSame([], $this->getJson($this->api('tasks'))->json('data.tasks'));
        $this->patchJson($this->api('tasks/'.$task['id']), ['status' => 'completed'])->assertForbidden();
    }

    public function test_the_calendar_shows_todays_own_appointments_only(): void
    {
        $this->as('aisha');
        $this->postJson($this->api('appointments'), [
            'title' => 'Hearing - Commercial Court', 'kind' => 'hearing', 'file_no' => 'M4587',
            'starts_at' => now()->setTime(9, 0)->toIso8601String(), 'ends_at' => now()->setTime(10, 0)->toIso8601String(), 'location' => 'Commercial Court, Muscat',
        ])->assertCreated();
        $this->postJson($this->api('appointments'), [
            'title' => 'Tomorrow', 'kind' => 'meeting',
            'starts_at' => now()->addDay()->setTime(9, 0)->toIso8601String(), 'ends_at' => now()->addDay()->setTime(10, 0)->toIso8601String(),
        ])->assertCreated();
        $this->postJson($this->api('appointments'), ['title' => 'Bad', 'kind' => 'meeting', 'starts_at' => now()->toIso8601String(), 'ends_at' => now()->subHour()->toIso8601String()])
            ->assertUnprocessable();
        // A task with no time is never on the calendar.
        $this->postJson($this->api('tasks'), ['title' => 'Untimed task', 'due_on' => now()->toDateString()])->assertCreated();

        $today = $this->getJson($this->api('appointments'))->assertOk()->json('data');
        $this->assertSame(['Hearing - Commercial Court'], array_column($today, 'title'));

        $this->app['auth']->forgetGuards();
        $this->as('ahmed');
        $this->assertSame([], $this->getJson($this->api('appointments'))->json('data'));
    }

    public function test_the_inbox_keeps_internal_messages_and_says_external_ones_are_not_connected(): void
    {
        $this->as('aisha');
        $this->postJson($this->api('messages'), ['recipient_id' => $this->id('aisha'), 'body' => 'Me'])->assertUnprocessable();
        $this->postJson($this->api('messages'), ['recipient_id' => $this->id('ahmed'), 'subject' => 'Bundle', 'body' => 'The bundle is ready.', 'related_type' => 'case', 'related_ref' => 'M4587'])->assertCreated();

        $this->app['auth']->forgetGuards();
        $this->as('ahmed');
        $summary = $this->getJson($this->api('messages/summary'))->assertOk()->json('data');
        $this->assertSame(1, $summary['unread']['internal']);
        $this->assertSame(0, $summary['unread']['external']);
        $this->assertFalse($summary['channels']['email']['connected']);
        $this->assertFalse($summary['channels']['whatsapp']['connected']);

        $message = Message::sole();
        $this->postJson($this->api('messages/'.$message->id.'/read'))->assertOk()->assertJsonPath('data.read', true);
        $this->assertSame(0, $this->getJson($this->api('messages/summary'))->json('data.unread.internal'));

        // Not somebody else's to read.
        $this->app['auth']->forgetGuards();
        $this->as('accounts');
        $this->postJson($this->api('messages/'.$message->id.'/read'))->assertNotFound();
        $this->assertSame([], $this->getJson($this->api('messages'))->json('data.messages'));
    }

    public function test_the_same_notice_is_not_sent_twice_while_unread(): void
    {
        $user = User::where('email', 'aisha@sadeed.om')->first();
        Notice::send([$user], 'legal-alert', 'Appeal deadline in 3 days', null, '/litigation/1');
        Notice::send([$user], 'legal-alert', 'Appeal deadline in 3 days', null, '/litigation/1');
        $this->assertSame(1, Notice::where('user_id', $user->id)->count());

        // An escalation is a new notice.
        Notice::send([$user], 'legal-alert', 'Appeal deadline tomorrow', null, '/litigation/1');
        $this->assertSame(2, Notice::where('user_id', $user->id)->count());

        // Once read, the same event may be told again later.
        Notice::where('user_id', $user->id)->update(['read_at' => now()]);
        Notice::send([$user], 'legal-alert', 'Appeal deadline in 3 days', null, '/litigation/1');
        $this->assertSame(3, Notice::where('user_id', $user->id)->count());
    }

    public function test_search_lists_only_what_the_person_may_see(): void
    {
        $employee = Employee::query()->where('id', '!=', User::where('email', 'ahmed@sadeed.om')->value('employee_id'))->firstOrFail();
        $needle = substr($employee->name, 0, 4);

        $this->as('admin');
        $results = collect($this->getJson($this->api('search?q='.urlencode($needle)))->assertOk()->json('data'));
        $this->assertTrue($results->contains('key', 'employees:'.$employee->id));
        $hit = $results->firstWhere('key', 'employees:'.$employee->id);
        $this->assertSame('/employees/'.$employee->id, $hit['href']);
        $this->assertNotEmpty($hit['preview']);

        // An employee with only their own record's reach never sees another's,
        // in the list or its preview (criterion 1).
        $this->app['auth']->forgetGuards();
        $this->as('ahmed');
        $theirs = collect($this->getJson($this->api('search?q='.urlencode($needle)))->assertOk()->json('data'));
        $this->assertFalse($theirs->contains('key', 'employees:'.$employee->id));

        $this->getJson($this->api('search?q=a'))->assertUnprocessable();
    }

    public function test_feedback_reaches_the_administrators_inbox(): void
    {
        $this->as('ahmed');
        $this->postJson($this->api('feedback'), ['kind' => 'issue', 'body' => 'The payslip shows the wrong month.', 'page' => '/payroll'])
            ->assertCreated()->assertJsonPath('data.ok', true);
        $this->assertTrue(Message::where('recipient_id', $this->id('admin'))->where('subject', 'Issue report from '.User::find($this->id('ahmed'))->name)->exists());
    }
}
