<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\TimeEntry;
use App\Services\Permissions\Access;
use App\Services\Timekeeper\Timekeeper;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The Timekeeper (Global Header & Navigation 2.3).
 *
 *   GET    /timers                    the signed-in person's open timers
 *   POST   /timers                    start one { file_no, description? }
 *   POST   /timers/{id}/pause|resume  pause or resume it
 *   POST   /timers/{id}/toggle        the header's click: pause if running, else resume
 *   POST   /timers/{id}/save          Stop & Save { description, billable, file_no? }
 *   DELETE /timers/{id}               discard it
 *   GET    /time-entries              saved entries: one's own, or everyone's with timeEntries.view
 *   PATCH  /time-entries/{id}         amend one { ..., reason }
 *   GET    /time-entries/{id}/amendments
 */
class TimekeeperController extends Controller
{
    public function __construct(private Timekeeper $keeper) {}

    public function timers(Request $request): JsonResponse
    {
        return $this->state($request);
    }

    public function start(Request $request): JsonResponse
    {
        $data = $request->validate([
            'file_no' => ['required', 'string', 'max:60'],
            'description' => ['nullable', 'string', 'max:2000'],
        ]);
        $this->keeper->start($request->user(), $data['file_no'], $data['description'] ?? null);

        return $this->state($request, 201);
    }

    public function pause(Request $request, TimeEntry $timer): JsonResponse
    {
        $this->keeper->pause($this->own($request, $timer));

        return $this->state($request);
    }

    public function resume(Request $request, TimeEntry $timer): JsonResponse
    {
        $this->keeper->resume($this->own($request, $timer));

        return $this->state($request);
    }

    public function toggle(Request $request, TimeEntry $timer): JsonResponse
    {
        $timer = $this->own($request, $timer);
        $timer->status === TimeEntry::RUNNING ? $this->keeper->pause($timer) : $this->keeper->resume($timer);

        return $this->state($request);
    }

    public function save(Request $request, TimeEntry $timer): JsonResponse
    {
        $data = $request->validate([
            'description' => ['required', 'string', 'max:2000'],
            'billable' => ['required', 'boolean'],
            'file_no' => ['sometimes', 'string', 'max:60'],
        ], ['description.required' => 'Describe the work done before saving.']);
        $entry = $this->keeper->save($this->own($request, $timer), $data);

        return response()->json(['data' => [...$this->payload($request), 'saved' => $entry->load(['employee', 'user'])->toRow()]]);
    }

    public function discard(Request $request, TimeEntry $timer): JsonResponse
    {
        $this->keeper->discard($this->own($request, $timer));

        return $this->state($request);
    }

    public function entries(Request $request): JsonResponse
    {
        $data = $request->validate([
            'all' => ['sometimes', 'boolean'],
            'file_no' => ['sometimes', 'nullable', 'string', 'max:60'],
            'from' => ['sometimes', 'nullable', 'date'],
            'to' => ['sometimes', 'nullable', 'date'],
        ]);
        $user = $request->user();
        $everyone = ($data['all'] ?? false) && Access::allows($user, 'timeEntries.view');
        $entries = TimeEntry::query()->with(['employee', 'user', 'amendments'])
            ->where('status', TimeEntry::SAVED)
            ->when(! $everyone, fn ($query) => $query->where('user_id', $user->id))
            ->when($data['file_no'] ?? null, fn ($query, $file) => $query->where('file_no', $file))
            ->when($data['from'] ?? null, fn ($query, $from) => $query->whereDate('work_date', '>=', $from))
            ->when($data['to'] ?? null, fn ($query, $to) => $query->whereDate('work_date', '<=', $to))
            ->orderByDesc('work_date')->orderByDesc('id')->limit(1000)->get();

        return response()->json(['data' => [
            'entries' => $entries->map->toRow()->all(),
            'totalSeconds' => (int) $entries->sum('duration_seconds'),
            'billableSeconds' => (int) $entries->where('billable', true)->sum('duration_seconds'),
            'mayViewAll' => Access::allows($user, 'timeEntries.view'),
            'mayAmendAll' => Access::allows($user, 'timeEntries.edit'),
        ]]);
    }

    public function amend(Request $request, TimeEntry $entry): JsonResponse
    {
        $user = $request->user();
        abort_unless($entry->user_id === $user->id || Access::allows($user, 'timeEntries.edit'), 403, 'You may amend only your own time entries.');
        $data = $request->validate([
            'file_no' => ['sometimes', 'string', 'max:60'],
            'description' => ['sometimes', 'string', 'max:2000'],
            'billable' => ['sometimes', 'boolean'],
            'work_date' => ['sometimes', 'date', 'before_or_equal:today'],
            'duration_seconds' => ['sometimes', 'integer', 'min:1', 'max:86400'],
            'reason' => ['required', 'string', 'max:500'],
        ], ['reason.required' => 'Give the reason for the amendment.']);
        $entry = $this->keeper->amend($entry, $user, $data, $data['reason']);

        return response()->json(['data' => $entry->load(['employee', 'user', 'amendments'])->toRow()]);
    }

    public function amendments(Request $request, TimeEntry $entry): JsonResponse
    {
        $user = $request->user();
        abort_unless($entry->user_id === $user->id || Access::allows($user, 'timeEntries.view'), 403);

        return response()->json(['data' => $entry->amendments()->with('user')->get()->map->toRow()->all()]);
    }

    private function own(Request $request, TimeEntry $timer): TimeEntry
    {
        // Somebody else's timer is never theirs to touch, and never shown.
        abort_unless($timer->user_id === $request->user()->id, 404);

        return $timer;
    }

    private function payload(Request $request): array
    {
        $timers = $this->keeper->timers($request->user())->load(['employee', 'user']);
        $current = $timers->firstWhere('status', TimeEntry::RUNNING) ?? $timers->firstWhere('focused', true);
        $today = TimeEntry::query()->with(['employee', 'user'])->where('user_id', $request->user()->id)->whereDate('work_date', today())
            ->whereIn('status', [TimeEntry::SAVED, TimeEntry::RUNNING, TimeEntry::PAUSED])->get();

        return [
            'timers' => $timers->map->toRow()->values()->all(),
            'currentId' => $current?->id,
            'todaySeconds' => (int) $today->sum(fn (TimeEntry $entry) => $entry->elapsed()),
            'today' => $today->where('status', TimeEntry::SAVED)->sortByDesc('ended_at')->values()->map->toRow()->all(),
            'longRunningSeconds' => (int) round(config('timekeeper.long_running_hours') * 3600),
            'serverTime' => now()->toIso8601String(),
        ];
    }

    private function state(Request $request, int $status = 200): JsonResponse
    {
        return response()->json(['data' => $this->payload($request)], $status);
    }
}
