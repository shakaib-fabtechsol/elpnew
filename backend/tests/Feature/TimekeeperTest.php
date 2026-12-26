<?php

namespace Tests\Feature;

use App\Models\Notice;
use App\Models\TimeEntry;
use App\Models\TimeEntryAmendment;
use App\Models\User;

/**
 * The Timekeeper (Global Header & Navigation 2.3 and its acceptance
 * criteria 2-6 and 22): many timers, one running per person, paused time
 * never counted, kept on the server, amendments kept with their reasons.
 */
class TimekeeperTest extends ApiTestCase
{
    private function timer(string $file): array
    {
        $state = $this->postJson($this->api('timers'), ['file_no' => $file])->assertCreated()->json('data');

        return collect($state['timers'])->firstWhere('fileNo', $file);
    }

    public function test_starting_a_second_timer_pauses_the_first_without_losing_its_time(): void
    {
        $this->as('aisha');
        $first = $this->timer('M4587');
        $this->travel(30)->minutes();
        $this->timer('M1000');

        $paused = TimeEntry::find($first['id']);
        $this->assertSame(TimeEntry::PAUSED, $paused->status);
        $this->assertSame(1800, $paused->elapsed());

        // Only one runs, and it is the one the header shows.
        $state = $this->getJson($this->api('timers'))->json('data');
        $this->assertCount(1, collect($state['timers'])->where('status', 'running'));
        $this->assertSame('M1000', collect($state['timers'])->firstWhere('id', $state['currentId'])['fileNo']);

        // Back to the first: it carries on from 30 minutes, the paused time left out.
        $this->travel(10)->minutes();
        $this->postJson($this->api('timers/'.$first['id'].'/resume'))->assertOk();
        $this->travel(5)->minutes();
        $this->assertSame(2100, TimeEntry::find($first['id'])->elapsed());
        $this->assertSame(TimeEntry::PAUSED, TimeEntry::where('file_no', 'M1000')->first()->status);
    }

    public function test_clicking_the_timer_twice_pauses_then_resumes_it(): void
    {
        $this->as('aisha');
        $timer = $this->timer('M4587');
        $this->travel(2)->minutes();

        $this->postJson($this->api('timers/'.$timer['id'].'/toggle'))->assertOk();
        $this->assertSame(TimeEntry::PAUSED, TimeEntry::find($timer['id'])->status);
        $this->travel(20)->minutes();

        $state = $this->postJson($this->api('timers/'.$timer['id'].'/toggle'))->assertOk()->json('data');
        $this->assertSame('running', $state['timers'][0]['status']);
        // Still the session in the header, paused, not cleared.
        $this->assertSame($timer['id'], $state['currentId']);
        $this->travel(1)->minutes();
        $this->assertSame(180, TimeEntry::find($timer['id'])->elapsed());
    }

    public function test_a_timer_is_kept_on_the_server_across_devices_and_closed_browsers(): void
    {
        $this->as('aisha');
        $timer = $this->timer('M4587');
        $this->travel(15)->minutes();

        // Another device: the same running timer, recovered, and starting one
        // there pauses this one - never two running at once.
        $this->app['auth']->forgetGuards();
        $this->as('aisha');
        $state = $this->getJson($this->api('timers'))->json('data');
        $this->assertSame($timer['id'], $state['currentId']);
        $this->assertSame(900, $state['timers'][0]['seconds']);

        $this->timer('M2000');
        $this->assertSame(1, TimeEntry::where('user_id', User::where('email', 'aisha@sadeed.om')->value('id'))->where('status', 'running')->count());

        // Somebody else cannot see or touch it.
        $this->app['auth']->forgetGuards();
        $this->as('ahmed');
        $this->assertSame([], $this->getJson($this->api('timers'))->json('data.timers'));
        $this->postJson($this->api('timers/'.$timer['id'].'/pause'))->assertNotFound();
    }

    public function test_stop_and_save_keeps_the_session_and_clears_the_header(): void
    {
        $this->as('aisha');
        $timer = $this->timer('M4587');
        $this->travel(47)->minutes();
        $this->travel(13)->seconds();

        $this->postJson($this->api('timers/'.$timer['id'].'/save'), ['billable' => true])->assertUnprocessable()->assertJsonValidationErrors('description');
        $state = $this->postJson($this->api('timers/'.$timer['id'].'/save'), ['description' => 'Drafted the appeal memorandum', 'billable' => true])->assertOk()->json('data');

        $this->assertNull($state['currentId']);
        $this->assertSame([], $state['timers']);
        // Actual seconds, not rounded.
        $this->assertSame(2833, $state['saved']['seconds']);
        $this->assertSame('saved', $state['saved']['status']);

        // A new session on the same file starts from zero.
        $next = $this->timer('M4587');
        $this->assertSame(0, $next['seconds']);
        $this->assertSame(2833, $this->getJson($this->api('time-entries?file_no=M4587'))->json('data.totalSeconds'));
    }

    public function test_discarding_drops_the_session(): void
    {
        $this->as('aisha');
        $timer = $this->timer('M4587');
        $this->deleteJson($this->api('timers/'.$timer['id']))->assertOk()->assertJsonPath('data.timers', []);
        $this->assertSame(TimeEntry::DISCARDED, TimeEntry::find($timer['id'])->status);
        $this->assertSame([], $this->getJson($this->api('time-entries'))->json('data.entries'));
    }

    public function test_an_amendment_keeps_the_original_the_change_and_the_reason(): void
    {
        $this->as('aisha');
        $timer = $this->timer('M4587');
        $this->travel(60)->minutes();
        $this->postJson($this->api('timers/'.$timer['id'].'/save'), ['description' => 'Client meeting', 'billable' => true])->assertOk();

        $this->patchJson($this->api('time-entries/'.$timer['id']), ['duration_seconds' => 2700])->assertUnprocessable()->assertJsonValidationErrors('reason');
        $this->patchJson($this->api('time-entries/'.$timer['id']), ['duration_seconds' => 2700, 'reason' => 'Left the timer running over lunch'])
            ->assertOk()->assertJsonPath('data.seconds', 2700);

        $amendment = TimeEntryAmendment::sole();
        $this->assertSame(3600, $amendment->original_seconds);
        $this->assertSame(2700, $amendment->amended_seconds);
        $this->assertSame('Left the timer running over lunch', $amendment->reason);
        $this->assertSame(User::where('email', 'aisha@sadeed.om')->value('id'), $amendment->user_id);
        $this->assertNotNull($amendment->created_at);

        // Another employee may not amend it without the permission; an administrator may.
        $this->app['auth']->forgetGuards();
        $this->as('ahmed');
        $this->patchJson($this->api('time-entries/'.$timer['id']), ['duration_seconds' => 100, 'reason' => 'x'])->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->as('admin');
        $this->getJson($this->api('time-entries/'.$timer['id'].'/amendments'))->assertOk()->assertJsonCount(1, 'data');
        $this->assertSame(1, collect($this->getJson($this->api('time-entries?all=1'))->json('data.entries'))->count());
    }

    public function test_a_long_running_timer_is_reported_once(): void
    {
        config(['timekeeper.long_running_hours' => 4]);
        $this->as('aisha');
        $this->timer('M4587');
        $this->travel(5)->hours();
        $this->getJson($this->api('timers'))->assertOk();
        $this->getJson($this->api('timers'))->assertOk();

        $this->assertSame(1, Notice::where('kind', 'timer-long-running')->count());
    }
}
