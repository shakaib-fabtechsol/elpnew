<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AuditLog;
use App\Models\Notice;
use App\Models\Task;
use App\Models\User;
use App\Services\Permissions\Access;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The firm's central tasks and follow-ups (Global Header 2.5, section 3):
 * the one list Today, the header's popup and the Tasks & Follow-ups page
 * read and change, so a task updated anywhere is updated everywhere.
 *
 *   GET    /tasks            the person's own (assigned to or created by them);
 *                            everyone's with tasks.view and ?all=1
 *   GET    /tasks/summary    the popup: due today, overdue, upcoming
 *   POST   /tasks            add one (to someone else only with tasks.create)
 *   PATCH  /tasks/{id}       change it: its assignee, its creator, or tasks.edit
 *   DELETE /tasks/{id}       its creator, or tasks.delete
 */
class TaskController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();
        $everyone = $request->boolean('all') && Access::allows($user, 'tasks.view');
        $tasks = Task::query()->with(['assignee', 'creator'])
            ->when(! $everyone, fn ($query) => $query->where(fn ($own) => $own->where('assignee_id', $user->id)->orWhere('created_by', $user->id)))
            ->orderByRaw("case when status = 'completed' then 1 else 0 end")
            ->orderByRaw('due_on is null')->orderBy('due_on')->orderBy('due_time')
            ->limit(1000)->get();

        return response()->json(['data' => [
            'tasks' => $tasks->map->toRow()->all(),
            'mayViewAll' => Access::allows($user, 'tasks.view'),
            'mayAssign' => Access::allows($user, 'tasks.create'),
        ]]);
    }

    public function summary(Request $request): JsonResponse
    {
        $mine = Task::query()->with(['assignee', 'creator'])->where('assignee_id', $request->user()->id)->notDone()->get();
        $today = today();

        return response()->json(['data' => [
            'overdue' => $mine->filter(fn (Task $task) => $task->due_on && $task->due_on->lt($today))->sortBy('due_on')->values()->map->toRow()->all(),
            'today' => $mine->filter(fn (Task $task) => $task->due_on && $task->due_on->isSameDay($today))->sortBy('due_time')->values()->map->toRow()->all(),
            'upcoming' => $mine->filter(fn (Task $task) => ! $task->due_on || $task->due_on->gt($today))
                ->sortBy(fn (Task $task) => $task->due_on?->toDateString() ?? '9999')->take(10)->values()->map->toRow()->all(),
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $user = $request->user();
        $data = $this->validated($request);
        $assignee = $data['assignee_id'] ?? $user->id;
        abort_if($assignee !== $user->id && ! Access::allows($user, 'tasks.create'), 403, 'You may add tasks only for yourself.');
        $task = Task::query()->create([...$data, 'assignee_id' => $assignee, 'created_by' => $user->id]);
        $this->tellAssignee($task, $user);

        // Saved from a SADEED AI draft the person reviewed: on the audit log as an AI operation (9.12).
        if ($request->boolean('via_ai')) {
            AuditLog::record($request->user(), 'ai.created', $task, ['kind' => 'task']);
        }

        return response()->json(['data' => $task->load(['assignee', 'creator'])->toRow()], 201);
    }

    public function update(Request $request, Task $task): JsonResponse
    {
        $user = $request->user();
        $mine = in_array($user->id, [$task->assignee_id, $task->created_by], true);
        abort_unless($mine || Access::allows($user, 'tasks.edit'), 403, 'This task is not yours to change.');
        $data = $this->validated($request, true);
        if (array_key_exists('assignee_id', $data) && $data['assignee_id'] !== $task->assignee_id) {
            abort_unless(Access::allows($user, 'tasks.create') || $data['assignee_id'] === $user->id, 403, 'You may not assign tasks to others.');
        }
        if (isset($data['status'])) {
            $data['completed_at'] = $data['status'] === 'completed' ? ($task->completed_at ?? now()) : null;
        }
        $before = $task->assignee_id;
        $task->update($data);
        if ($task->assignee_id !== $before) {
            $this->tellAssignee($task, $user);
        }

        return response()->json(['data' => $task->load(['assignee', 'creator'])->toRow()]);
    }

    public function destroy(Request $request, Task $task): JsonResponse
    {
        $user = $request->user();
        abort_unless($task->created_by === $user->id || Access::allows($user, 'tasks.delete'), 403, 'Only the person who added this task may remove it.');
        $task->delete();

        return response()->json(['data' => ['ok' => true]]);
    }

    private function validated(Request $request, bool $partial = false): array
    {
        $some = $partial ? 'sometimes' : 'required';

        return $request->validate([
            'title' => [$some, 'string', 'max:255'],
            'details' => ['sometimes', 'nullable', 'string', 'max:5000'],
            'kind' => ['sometimes', Rule::in(['task', 'follow_up'])],
            'file_no' => ['sometimes', 'nullable', 'string', 'max:60'],
            'due_on' => ['sometimes', 'nullable', 'date'],
            'due_time' => ['sometimes', 'nullable', 'date_format:H:i'],
            'priority' => ['sometimes', Rule::in(Task::PRIORITIES)],
            'status' => ['sometimes', Rule::in(Task::STATUSES)],
            'assignee_id' => ['sometimes', 'nullable', 'integer', 'exists:users,id'],
        ]);
    }

    private function tellAssignee(Task $task, User $by): void
    {
        if ($task->assignee_id && $task->assignee_id !== $by->id) {
            $label = $task->kind === 'follow_up' ? 'follow-up' : 'task';
            Notice::send([$task->assignee], 'task-assigned', 'New '.$label.': '.$task->title, $by->name.' assigned it to you'.($task->due_on ? ', due '.$task->due_on->format('j M Y') : '').'.', '/profile/tasks?task='.$task->id);
        }
    }
}
