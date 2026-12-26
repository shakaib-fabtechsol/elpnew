<?php

namespace App\Services\Timekeeper;

use App\Models\AuditLog;
use App\Models\Notice;
use App\Models\TimeEntry;
use App\Models\TimeEntryAmendment;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * The Timekeeper's rules, kept on the server so every device and browser
 * window sees the same timers (Global Header 2.3 E and F):
 *
 *  - any number of timers per person, only one of them running;
 *  - starting or resuming one pauses whichever was running, keeping its time;
 *  - paused periods are never counted, and nothing is rounded;
 *  - a saved session is a record of its own; a new one starts from zero.
 *
 * Each change locks the person's open timers first, so two devices acting at
 * the same moment cannot both leave a timer running.
 */
final class Timekeeper
{
    /** The person's open timers, the focused one first. */
    public function timers(User $user): Collection
    {
        $this->alertLongRunning($user);

        return TimeEntry::query()->open()->where('user_id', $user->id)
            ->orderByDesc('focused')->orderByDesc('updated_at')->get();
    }

    public function start(User $user, string $fileNo, ?string $description = null): TimeEntry
    {
        return DB::transaction(function () use ($user, $fileNo, $description) {
            $this->settleOthers($user);

            return TimeEntry::query()->create([
                'user_id' => $user->id,
                'employee_id' => $user->employee_id,
                'file_no' => trim($fileNo),
                'description' => $description,
                'status' => TimeEntry::RUNNING,
                'focused' => true,
                'work_date' => today(),
                'started_at' => now(),
                'resumed_at' => now(),
            ]);
        });
    }

    public function pause(TimeEntry $timer): TimeEntry
    {
        return DB::transaction(function () use ($timer) {
            $timer = $this->locked($timer);
            $this->mustBeOpen($timer);
            if ($timer->status === TimeEntry::RUNNING) {
                $this->stopClock($timer);
            }
            $this->focus($timer);

            return $timer->refresh();
        });
    }

    public function resume(TimeEntry $timer): TimeEntry
    {
        return DB::transaction(function () use ($timer) {
            $timer = $this->locked($timer);
            $this->mustBeOpen($timer);
            if ($timer->status === TimeEntry::PAUSED) {
                $this->settleOthers($timer->user, $timer->id);
                $timer->forceFill(['status' => TimeEntry::RUNNING, 'resumed_at' => now()])->save();
            }
            $this->focus($timer);

            return $timer->refresh();
        });
    }

    /** Stop & Save: the session becomes a time entry of its own. */
    public function save(TimeEntry $timer, array $details): TimeEntry
    {
        return DB::transaction(function () use ($timer, $details) {
            $timer = $this->locked($timer);
            $this->mustBeOpen($timer);
            $seconds = $timer->elapsed();
            $timer->forceFill([
                'description' => $details['description'] ?? $timer->description,
                'billable' => $details['billable'] ?? $timer->billable,
                'file_no' => $details['file_no'] ?? $timer->file_no,
                'status' => TimeEntry::SAVED,
                'focused' => false,
                'accumulated_seconds' => $seconds,
                'duration_seconds' => $seconds,
                'resumed_at' => null,
                'ended_at' => now(),
            ])->save();

            return $timer;
        });
    }

    public function discard(TimeEntry $timer): void
    {
        DB::transaction(function () use ($timer) {
            $timer = $this->locked($timer);
            $this->mustBeOpen($timer);
            $timer->forceFill(['status' => TimeEntry::DISCARDED, 'focused' => false, 'resumed_at' => null, 'ended_at' => now()])->save();
        });
    }

    /**
     * A saved entry changed: the change and its reason are kept beside it,
     * with what it was before (section 2.3 F).
     */
    public function amend(TimeEntry $entry, User $by, array $changes, string $reason): TimeEntry
    {
        return DB::transaction(function () use ($entry, $by, $changes, $reason) {
            $entry = TimeEntry::query()->lockForUpdate()->findOrFail($entry->id);
            abort_unless($entry->status === TimeEntry::SAVED, 422, 'Only a saved time entry can be amended.');
            $fields = ['file_no', 'description', 'billable', 'work_date', 'duration_seconds'];
            $before = collect($fields)->mapWithKeys(fn ($field) => [$field => $this->plain($entry->{$field})])->all();
            $entry->forceFill(array_intersect_key($changes, array_flip($fields)));
            $after = collect($fields)->mapWithKeys(fn ($field) => [$field => $this->plain($entry->{$field})])->all();
            if ($before === $after) {
                throw ValidationException::withMessages(['reason' => 'Nothing was changed.']);
            }
            $entry->accumulated_seconds = $entry->duration_seconds;
            $entry->save();
            TimeEntryAmendment::query()->create([
                'time_entry_id' => $entry->id,
                'user_id' => $by->id,
                'original_seconds' => (int) $before['duration_seconds'],
                'amended_seconds' => (int) $after['duration_seconds'],
                'before' => $before,
                'after' => $after,
                'reason' => $reason,
            ]);
            AuditLog::record($by, 'time_entry.amended', $entry, ['before' => $before, 'after' => $after, 'reason' => $reason]);

            return $entry->refresh();
        });
    }

    /** Pauses whichever of the person's timers is running, keeping its time, and unfocuses the rest. */
    private function settleOthers(User $user, ?int $except = null): void
    {
        $open = TimeEntry::query()->open()->where('user_id', $user->id)
            ->when($except, fn ($query) => $query->whereKeyNot($except))
            ->lockForUpdate()->get();
        foreach ($open as $other) {
            if ($other->status === TimeEntry::RUNNING) {
                $this->stopClock($other);
            }
            if ($other->focused) {
                $other->forceFill(['focused' => false])->save();
            }
        }
    }

    private function stopClock(TimeEntry $timer): void
    {
        $timer->forceFill([
            'accumulated_seconds' => $timer->elapsed(),
            'status' => TimeEntry::PAUSED,
            'resumed_at' => null,
        ])->save();
    }

    private function focus(TimeEntry $timer): void
    {
        TimeEntry::query()->open()->where('user_id', $timer->user_id)->whereKeyNot($timer->id)->update(['focused' => false]);
        if (! $timer->focused) {
            $timer->forceFill(['focused' => true])->save();
        }
    }

    private function locked(TimeEntry $timer): TimeEntry
    {
        // The person's open timers, locked in one order, then this one.
        TimeEntry::query()->open()->where('user_id', $timer->user_id)->orderBy('id')->lockForUpdate()->get();

        return TimeEntry::query()->findOrFail($timer->id);
    }

    private function mustBeOpen(TimeEntry $timer): void
    {
        abort_unless(in_array($timer->status, [TimeEntry::RUNNING, TimeEntry::PAUSED], true), 422, 'This timer has already been saved or discarded.');
    }

    /** A running timer past the long-running mark: its owner is told once. */
    private function alertLongRunning(User $user): void
    {
        $limit = (int) round(config('timekeeper.long_running_hours') * 3600);
        $running = TimeEntry::query()->where('user_id', $user->id)->where('status', TimeEntry::RUNNING)->whereNull('long_alerted_at')->first();
        if (! $running || $running->elapsed() < $limit) {
            return;
        }
        $running->forceFill(['long_alerted_at' => now()])->save();
        $hours = rtrim(rtrim(number_format($limit / 3600, 1), '0'), '.');
        Notice::send([$user], 'timer-long-running', 'Your timer on '.$running->file_no.' has been running for over '.$hours.' hours', 'Pause it or stop and save it if you are no longer working on this file.', '/time-entries');
    }

    private function plain(mixed $value): mixed
    {
        return $value instanceof \DateTimeInterface ? $value->format('Y-m-d') : $value;
    }
}
